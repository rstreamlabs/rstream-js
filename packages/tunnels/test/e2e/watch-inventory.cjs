// See LICENSE file in the project root for license information.

const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { randomUUID } = require("node:crypto");
const { once } = require("node:events");
const { RstreamTunnelsClient } = require("../../dist/index.js");

test("online inventory tracks a private tunnel through its lifecycle", {
  skip: process.env.RSTREAM_INVENTORY_E2E !== "1", timeout: 30000,
}, async t => {
  assert.ok(process.env.RSTREAM_ENGINE);
  assert.ok(process.env.RSTREAM_CONFIG);
  const client = new RstreamTunnelsClient();
  t.after(() => client.close());
  const name = "inventory-js-" + randomUUID();
  const filters = { name, status: "online" };
  const signal = AbortSignal.timeout(20000);
  const watch = client.watchInventory({ filters: { tunnels: filters }, signal });
  t.after(() => watch.return());
  assert.deepEqual((await watch.next()).value.tunnels, []);
  const agent = spawn(process.env.RSTREAM_CLI ?? "rstream", ["--config", process.env.RSTREAM_CONFIG, "forward", "127.0.0.1:8080", "--http", "--no-publish", "--name", name], { stdio: "ignore" });
  const closed = once(agent, "close");
  t.after(async () => { if (agent.exitCode === null && agent.signalCode === null) agent.kill(); await closed; });
  const created = await Promise.race([watch.next(), closed.then(() => { throw new Error("Agent exited before publishing its tunnel."); })]);
  assert.equal(created.value.stale, false);
  assert.equal(created.value.tunnels.length, 1);
  assert.deepEqual(created.value.tunnels, await client.tunnels.list({ filters }));
  assert.ok((await client.clients.list({ filters: { status: "online" } })).some(row => row.id === created.value.tunnels[0].client_id));
  agent.kill();
  for await (const snapshot of watch) {
    if (!snapshot.stale && !snapshot.tunnels.length) {
      assert.deepEqual(await client.tunnels.list({ filters }), []);
      return;
    }
  }
  assert.fail("Missing tunnel removal");
});
