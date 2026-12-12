// See LICENSE file in the project root for license information.

const test = require("node:test");
const assert = require("node:assert/strict");
const { setImmediate } = require("node:timers/promises");
const { RstreamTunnelsClient, watchInventory } = require("../dist/index.js");

const initial = (clients, tunnels) => ({ type: "state.initial", object: { snapshot_at: new Date().toISOString(), clients, tunnels } });
const frame = (event) => Buffer.from("data: " + JSON.stringify(event) + "\r\n\r\n");

function fixture(t) {
  const calls = [];
  const ready = [];
  const client = new RstreamTunnelsClient({
    engine: "example.test:1234",
    credentials: { token: "device-only" },
    fetch: async (target, options) => {
      const connection = { url: new URL(target), options };
      const stream = new ReadableStream({ start(controller) {
        connection.send = (event) => controller.enqueue(frame(event));
        connection.raw = bytes => controller.enqueue(bytes);
        connection.disconnect = () => controller.close();
        options.signal.addEventListener("abort", () => { try { controller.close(); } catch {} });
      } });
      calls.push(connection);
      ready.shift()?.(connection);
      return new Response(stream, { headers: { "content-type": "text/event-stream" } });
    },
  });
  t.after(() => client.close());
  return { client, calls, opened: index => calls[index] ?? new Promise(resolve => ready.push(resolve)) };
}

test("filtered snapshots converge after loss and preserve anonymous rows and mutation isolation", { timeout: 5000 }, async t => {
  const fixtureState = fixture(t);
  const filters = { tunnels: { status: "online" } };
  const iterator = fixtureState.client.watchInventory({ filters });
  const first = iterator.next();
  filters.tunnels.status = "offline";
  const socket = await fixtureState.opened(0);
  assert.deepEqual(JSON.parse(socket.url.searchParams.get("params")), { tunnels: { status: "online" } });
  assert.equal(socket.url.searchParams.has("rstream.token"), false);
  assert.equal(socket.options.headers.get("authorization"), "Bearer device-only");
  const packet = frame(initial([{ id: "ignored" }], [{}, { labels: { env: "dev" } }]));
  socket.raw(packet.subarray(0, -1));
  socket.raw(packet.subarray(-1));
  const snapshot = (await first).value;
  assert.deepEqual(snapshot.clients, []);
  assert.equal(snapshot.tunnels.length, 2);
  snapshot.tunnels[1].labels.env = "changed";
  const stale = iterator.next();
  socket.raw(Buffer.from("data: " + JSON.stringify(initial([], []))));
  socket.disconnect();
  assert.deepEqual((await stale).value, { clients: [], tunnels: [{}, { labels: { env: "dev" } }], stale: true });
  const fresh = iterator.next();
  const next = await fixtureState.opened(1);
  next.send(initial([], [{ id: "one" }]));
  assert.deepEqual((await fresh).value, { clients: [], tunnels: [{ id: "one" }], stale: false });
  next.send({ type: "tunnel.created", object: { id: "one" } });
  next.send({ type: "tunnel.updated", object: { id: "two" } });
  next.send({ type: "tunnel.deleted", object: { id: "one" } });
  await setImmediate();
  assert.deepEqual((await iterator.next()).value.tunnels, [{ id: "two" }]);
  const pending = iterator.next();
  await iterator.return();
  assert.deepEqual(await pending, { done: true, value: undefined });
  assert.ok(next.options.signal.aborted);
});

test("permissions and malformed inventory terminate without replay or retry", { timeout: 3000 }, async t => {
  for (const status of [401, 403, 404]) {
    const calls = [];
    const client = new RstreamTunnelsClient({ engine: "example.test", credentials: {token:"device"}, fetch: async url => { calls.push(url); return new Response("", {status}); } });
    await assert.rejects(client.watchInventory().next(), { status });
    assert.equal(calls.length, 1);
    await client.close();
  }
  for (const event of [{ type: "client.created", object: { id: "new" } }, { type: "state.initial", object: {} }]) {
    const f = fixture(t);
    const it = f.client.watchInventory({ filters: { clients: {} } });
    const read = it.next();
    (await f.opened(0)).send(event);
    await assert.rejects(read);
    assert.ok(f.calls[0].options.signal.aborted);
    await it.return();
  }
});

test("client and caller can cancel an outstanding read; cancelled auth cannot open a late browser connection", {timeout: 3000}, async t => {
  for (const byClient of [false, true]) {
    const f = fixture(t);
    const controller = new AbortController();
    const it = f.client.watchInventory({ signal: controller.signal });
    const read = it.next();
    const stream = await f.opened(0);
    if (byClient) await f.client.close(); else controller.abort();
    assert.equal((await read).done, true);
    assert.ok(stream.options.signal.aborted);
  }
  let provide;
  const it = watchInventory({auth: () => new Promise(resolve => { provide = resolve; }), engine: "example.test"});
  const pending = it.next();
  await it.return();
  provide("expired");
  assert.equal((await pending).done, true);
});
