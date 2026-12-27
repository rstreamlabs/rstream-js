// See LICENSE file in the project root for license information.

const assert = require("node:assert/strict");
const test = require("node:test");

const Client = require("../dist/index.js").Client;
const NodeTransport = require("../dist/index.js").NodeTransport;
const http = require("node:http");
const net = require("node:net");
const path = require("node:path");
const protobuf = require("protobufjs");
const tls = require("node:tls");

const cert = `-----BEGIN CERTIFICATE-----
MIIDCTCCAfGgAwIBAgIUIJFC1ft4PkZbVykXpVMOtsDAIg8wDQYJKoZIhvcNAQEL
BQAwFDESMBAGA1UEAwwJbG9jYWxob3N0MB4XDTI2MDUxMzE5MDg1M1oXDTM2MDUx
MDE5MDg1M1owFDESMBAGA1UEAwwJbG9jYWxob3N0MIIBIjANBgkqhkiG9w0BAQEF
AAOCAQ8AMIIBCgKCAQEA2XI9Or5Jm9uYh0r2ti0l03wYKa1WMXdMTTpSjc6C2ctW
+oLuqCqrcsQ1S5F6PNhml/RC1KkctYveDqCxtvp2LWkmj1OCkWHehagS/2T6N4lv
+pduNYlMukRuR0FH+2yz0HNV7WMedwbEC491S+AGTRpGH4y0Fi9EekzGsEJ/DotS
J4us5r5+QsbKPCdaTKRohpNQstgo3Unvdo0XjGqMVkCYlpfypfeMlUnLUeRSEpuf
MJkjZvTFveFy1VwPVyqVtPsUt2ajHXz2/PSNxeZz/Rwy7Z/CvK0WdZRFPW55Ov+L
esM09FffW1LHWjv3mEoNom8D9Vd+Qvw1/SDqbBFflQIDAQABo1MwUTAdBgNVHQ4E
FgQUqDeXVTlAyec2kLHpf94igLrhw/owHwYDVR0jBBgwFoAUqDeXVTlAyec2kLHp
f94igLrhw/owDwYDVR0TAQH/BAUwAwEB/zANBgkqhkiG9w0BAQsFAAOCAQEAlpWZ
HsOyXrJjIewuP3bFWNX65OWC5wN6/lu/T0G7Mzmfs/mqPrvGbx9YfW+CH4ugImUT
Odkwqqb1TbNf3djF+vSkAVIf31xYejossKK5Qd8MZzs2nhiJDEbAXJPjtABdO2tm
xJqoVVUOH1zzeIqf77udGDU3CdanCcA73D4Y9YyPiXwfG9wospzbrPHdT0wJ0b5s
r0K4FdU1ngIaiKrWzOUrxR+OD9TypD+y8FAQT6qxETx9xMTfTHCbIfaLi5/V8CZw
pbrC4kW91Y3BNiUSF3jnR5c18jazboGVyZuEqcaZTCGy96CNhH5oxA9AY+eQnla9
WrmtxN/SvjzUKFneFg==
-----END CERTIFICATE-----`;

const privateKeyHeader = ["-----BEGIN", "PRIVATE KEY-----"].join(" ");
const privateKeyFooter = ["-----END", "PRIVATE KEY-----"].join(" ");
const privateKeyBody = `MIIEvgIBADANBgkqhkiG9w0BAQEFAASCBKgwggSkAgEAAoIBAQDZcj06vkmb25iH
Sva2LSXTfBgprVYxd0xNOlKNzoLZy1b6gu6oKqtyxDVLkXo82GaX9ELUqRy1i94O
oLG2+nYtaSaPU4KRYd6FqBL/ZPo3iW/6l241iUy6RG5HQUf7bLPQc1XtYx53BsQL
j3VL4AZNGkYfjLQWL0R6TMawQn8Oi1Ini6zmvn5Cxso8J1pMpGiGk1Cy2CjdSe92
jReMaoxWQJiWl/Kl94yVSctR5FISm58wmSNm9MW94XLVXA9XKpW0+xS3ZqMdfPb8
9I3F5nP9HDLtn8K8rRZ1lEU9bnk6/4t6wzT0V99bUsdaO/eYSg2ibwP1V35C/DX9
IOpsEV+VAgMBAAECggEAD0kfksSTqhgqxb/4TeAom5BKpotf1sRbIcaqzPsqaaMI
rz2LB1lQihXO5UwJusM/mwj5tbdZpE17w616MLG0owaURlkJgazOlri09S0lBchs
jcIdZjgLo8BxvCKTq9H9ZfbloHVqS9W27FUeWsIZz0u8iDU8555VAv/oq7VQ9zWk
z+DjM/HzVGi0m0CiGpk+oS7SAuGypChKBalBmBb7EAgXz1FRbD0URxl0ZRzRXmao
eDZkcWqbLlcm1n8TqHJmoXHcyd9NxVF5OadK0dfrGjhiy++FYs+xXSrW6Z7GURe9
QxEs5rnf4DENyHrQesonIELnIMeIECVLFLi82QIxlQKBgQD3suBAoDYrrdsgYkFO
aWMVk1utdGxKYSZAQ+obzAqqSlZz1iv+VJQrIhNixJfd7AVyzbAGsYp9IwqznK96
W6zTc3fxPJNOZBVwjAgPOe4B01nxtJ1E2JxYjeyqUeUiklr7MdrbM9QyEUKAQO5s
D1znkaRuG10kva6P1Q2Z4cMh2wKBgQDgu9AX0nF4EePiFoJzEFtRJezxqpJ1owpk
IPNgJJYqAYPL/MLSKyE5/LOhXbiPwXO6iRfdGCf1T9wSUIR0HOJU9oYujW9+68pn
wr8DgzSSt9FsffOU7tdUquhyuBkmp9yck3R+bp7Crd3vU/L4274WbZZw+OR2/U8/
d33clbHXTwKBgDrMTmlo3pMNyRdt23zGjYvAmCGbol0hpJfax0bj76Au10jWDUlp
QGbgxuNKMZavgTeYVfGw0WQVHmQ2jH0qJ+Nl5JHyRDF2lpRJ2Vvr73ClgBNdQXvn
Q23N+uEPYaoMPealFgO00Ok1qaiSQUaLew1JSFQO0NR45mgkNf9SVSTDAoGBAKyG
gpJHNGUBFvkSXsMG45PAkc5VLGqy599GjJBahg1pbEzFlqrSAYgKv7w5vt5dnQKv
DGrniIWC8Wf9+DFLm1WujARhAB9n1NMjZpDDwTCBfXzUlJLZaOXO7vRi8KwEYhCy
AtStB6Rc5ew9fmIeECgXqU7BRGM0xAntKeqV4RlxAoGBAKqI1QCTV73Dgb6DVqOA
dbwATvgwoQ/ejViqUJoNpTSYTHARISsCjbZD/vfea2hLPkK/f0DCc0m010bIS2zG
YoXi+4eRrL/hRGPZ1tRF8Et+9EiKou4Yp9Jn36RhtQrh+NnU45n+S9tmGfbF3NNW
RELCaXzw0H+tfCroDl3/V70/
`;
const key = `${privateKeyHeader}
${privateKeyBody}${privateKeyFooter}`;

const root = new protobuf.Root();
root.resolvePath = (_origin, target) =>
  target.startsWith("google/protobuf/")
    ? path.join(__dirname, "../../../node_modules/protobufjs", target)
    : path.join(__dirname, "../protobuf", target);
root.loadSync("rstream.proto");
const Message = root.lookupType("rstream.io_rstrm.protobuf.Message");

function deferred() {
  const result = {};
  result.promise = new Promise((resolve, reject) => {
    result.resolve = resolve;
    result.reject = reject;
  });
  return result;
}

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function closed(socket) {
  if (socket.destroyed) return Promise.resolve();
  return new Promise((resolve) => socket.once("close", resolve));
}

async function withTimeout(promise, milliseconds, message) {
  return await Promise.race([
    promise,
    delay(milliseconds).then(() => {
      throw new Error(message);
    }),
  ]);
}

async function writeFrame(socket, payload) {
  const body = Message.encode(Message.create(payload)).finish();
  const header = Buffer.allocUnsafe(4);
  header.writeUInt32BE(body.length, 0);
  await new Promise((resolve, reject) => {
    socket.write(Buffer.concat([header, body]), (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
}

function frameReader(socket) {
  const values = [];
  const waiters = [];
  let buffer = Buffer.alloc(0);
  const fail = (error) => {
    while (waiters.length > 0) waiters.shift().reject(error);
  };
  socket.on("data", (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length >= 4) {
      const length = buffer.readUInt32BE(0);
      if (buffer.length < length + 4) return;
      const payload = buffer.subarray(4, length + 4);
      buffer = buffer.subarray(length + 4);
      const message = Message.decode(payload);
      const waiter = waiters.shift();
      if (waiter) waiter.resolve(message);
      else values.push(message);
    }
  });
  socket.on("error", fail);
  socket.on("close", () => fail(new Error("socket closed")));
  return {
    read() {
      const value = values.shift();
      if (value) return Promise.resolve(value);
      return new Promise((resolve, reject) =>
        waiters.push({ reject, resolve }),
      );
    },
  };
}

class RuntimeProtocolHarness {
  constructor(options = {}) {
    this.options = options;
    this.connections = [];
    this.proxyConnections = new Map();
    this.proxyRequests = [];
    this.proxyResponses = new Map();
    this.streamConnections = [];
    this.openControlMessages = [];
    this.closeTunnelMessages = [];
    this.openTunnelMessages = [];
    this.heartbeats = [];
    this.firstHeartbeat = deferred();
    this.heartbeatWaiters = [];
    this.controlAuthorized = undefined;
    this.controlAuthorizationError = undefined;
    this.controlPeerCertificate = undefined;
    this.server = tls.createServer(
      {
        ALPNProtocols: ["rstrm/1"],
        ca: options.requireClientCertificate === true ? cert : undefined,
        cert,
        key,
        rejectUnauthorized: options.requireClientCertificate === true,
        requestCert: options.requireClientCertificate === true,
      },
      (socket) => void this.handleConnection(socket),
    );
  }

  async start() {
    await new Promise((resolve) => this.server.listen(0, "127.0.0.1", resolve));
    const address = this.server.address();
    assert.equal(typeof address, "object");
    this.engine = `127.0.0.1:${address.port}`;
    return this;
  }

  async close() {
    for (const connection of this.connections) connection.destroy();
    await new Promise((resolve) => this.server.close(resolve));
  }

  waitForHeartbeatCount(count) {
    if (this.heartbeats.length >= count)
      return Promise.resolve(this.heartbeats[count - 1]);
    const waiter = deferred();
    this.heartbeatWaiters.push({ count, waiter });
    return waiter.promise;
  }

  async handleConnection(socket) {
    this.connections.push(socket);
    const reader = frameReader(socket);
    const first = await reader.read();
    if (this.options.onHandshake) {
      this.options.onHandshake(first, socket);
      return;
    }
    if (first.openControlChannelReq) {
      this.control = socket;
      this.controlReader = reader;
      this.controlAuthorized = socket.authorized;
      this.controlAuthorizationError = socket.authorizationError;
      this.controlPeerCertificate = socket.getPeerCertificate();
      this.openControlMessages.push(first.openControlChannelReq);
      await writeFrame(socket, {
        openControlChannelRsp: {
          ok: {
            clientId: "client-1",
            liveness: this.options.liveness,
            serverDetails: { agent: { value: "runtime-test-engine" }, guestMethods: this.options.guestMethods },
          },
        },
      });
      void this.controlLoop().catch(() => undefined);
      return;
    }
    if (first.proxyReq) {
      this.proxyRequests.push(first.proxyReq);
      const streamId = first.proxyReq.streamId;
      const pending = this.proxyConnections.get(streamId);
      if (first.proxyReq.zeroRtt?.value === false)
        await writeFrame(socket, { proxyRsp: {} });
      pending?.resolve(socket);
      return;
    }
    if (first.streamReq) {
      this.streamConnections.push({ message: first.streamReq, socket });
      if (first.streamReq.zeroRtt?.value === false) {
        await writeFrame(socket, { streamRsp: { streamId: "stream-1" } });
      }
      return;
    }
    socket.destroy();
  }

  async controlLoop() {
    for (;;) {
      const message = await this.controlReader.read();
      if (message.openTunnelReq) {
        await this.handleOpenTunnelReq(message.openTunnelReq);
      } else if (message.closeTunnelReq) {
        this.closeTunnelMessages.push(message.closeTunnelReq);
        await writeFrame(this.control, {
          closeTunnelRsp: { tunnelId: message.closeTunnelReq.tunnelId },
        });
      } else if (message.closeControlChannelReq) {
        await writeFrame(this.control, { closeControlChannelRsp: {} });
        this.control.end();
        return;
      } else if (message.proxyConnRsp) {
        const pending = this.proxyResponses.get(message.proxyConnRsp.streamId);
        pending?.resolve(message.proxyConnRsp);
      } else if (message.heartbeat) {
        this.heartbeats.push(message.heartbeat);
        this.firstHeartbeat.resolve(message.heartbeat);
        for (const pending of this.heartbeatWaiters) {
          if (this.heartbeats.length >= pending.count)
            pending.waiter.resolve(this.heartbeats[pending.count - 1]);
        }
        this.heartbeatWaiters = this.heartbeatWaiters.filter(
          (pending) => this.heartbeats.length < pending.count,
        );
        if (this.options.acknowledgeHeartbeat === true) {
          if (
            this.heartbeats.length %
              (this.options.heartbeatAcknowledgementEvery ?? 1) !==
            0
          )
            continue;
          if (this.heartbeats.length === 1)
            await delay(this.options.heartbeatAcknowledgementDelayMs ?? 0);
          await writeFrame(this.control, {
            heartbeat: {
              acknowledgement:
                Number(message.heartbeat.sequence) +
                (this.options.heartbeatAcknowledgementOffset ?? 0),
            },
          });
          if (this.options.duplicateHeartbeatAcknowledgement === true) {
            await writeFrame(this.control, {
              heartbeat: {
                acknowledgement:
                  Number(message.heartbeat.sequence) +
                  (this.options.heartbeatAcknowledgementOffset ?? 0),
              },
            });
          }
        }
      }
    }
  }

  async handleOpenTunnelReq(request) {
    this.openTunnelMessages.push(request);
    if (this.options.openTunnelError) {
      await writeFrame(this.control, {
        openTunnelRsp: {
          error: {
            code: 2000,
            message: { value: this.options.openTunnelError },
          },
          requestId: request.requestId,
        },
      });
      return;
    }
    const props = request.tunnelProperties ?? {};
    await writeFrame(this.control, {
      openTunnelRsp: {
        requestId: request.requestId,
        tunnelProperties: {
          ...props,
          ...(request.guest && !this.options.dropGuestMethod
            ? { guestAuth: { value: this.options.confirmedGuestMethod ?? "email" } }
            : {}),
          hostname: props.hostname ?? { value: "app.t.example.test" },
          id: { value: "tun-1" },
          port: props.port ?? { value: 443 },
          type: { value: "bytestream" },
        },
      },
    });
  }

  async openIncoming(tunnelId = "tun-1", ingress = this) {
    const streamId = `stream-${Math.random().toString(16).slice(2)}`;
    const proxy = deferred();
    const response = deferred();
    ingress.proxyConnections.set(streamId, proxy);
    this.proxyResponses.set(streamId, response);
    await writeFrame(this.control, {
      proxyConnReq: {
        proxyEndpoint: ingress === this ? undefined : { value: ingress.engine },
        secret: { value: "proxy-secret" },
        streamId,
        tunnelId,
      },
    });
    const socket = await proxy.promise;
    const proxyRsp = await response.promise;
    assert.equal(proxyRsp.streamId, streamId);
    ingress.proxyConnections.delete(streamId);
    this.proxyResponses.delete(streamId);
    return socket;
  }
}

async function startHTTPConnectProxy(t, assertRequest) {
  let connections = 0;
  const server = net.createServer((client) => {
    connections += 1;
    let buffer = Buffer.alloc(0);
    client.on("data", function onData(chunk) {
      buffer = Buffer.concat([buffer, chunk]);
      const headerEnd = buffer.indexOf("\r\n\r\n");
      if (headerEnd === -1) return;
      client.off("data", onData);
      const header = buffer.slice(0, headerEnd).toString("utf8");
      const rest = buffer.slice(headerEnd + 4);
      const lines = header.split("\r\n");
      const [method, authority] = lines[0].split(" ");
      const headers = Object.fromEntries(
        lines.slice(1).map((line) => {
          const index = line.indexOf(":");
          return [
            line.slice(0, index).toLowerCase(),
            line.slice(index + 1).trim(),
          ];
        }),
      );
      assertRequest({ authority, headers, method });
      const [host, port] = authority.split(":");
      const upstream = net.connect({ host, port: Number(port) }, () => {
        client.write("HTTP/1.1 200 Connection Established\r\n\r\n");
        if (rest.length > 0) upstream.write(rest);
        client.pipe(upstream);
        upstream.pipe(client);
      });
      upstream.on("error", (error) => client.destroy(error));
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const address = server.address();
  assert.equal(typeof address, "object");
  return {
    address: `127.0.0.1:${address.port}`,
    connections: () => connections,
  };
}

async function startTLSBlackhole(t) {
  const accepted = deferred();
  const connections = new Set();
  const server = net.createServer((socket) => {
    connections.add(socket);
    socket.on("error", () => undefined);
    socket.on("close", () => connections.delete(socket));
    accepted.resolve();
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    for (const connection of connections) connection.destroy();
    server.close();
  });
  const address = server.address();
  assert.equal(typeof address, "object");
  return {
    accepted: accepted.promise,
    address: `127.0.0.1:${address.port}`,
  };
}

for (const operation of ["connect", "dial"]) {
  test(`aborts the ${operation} handshake after TLS`, { timeout: 3000 }, async (t) => {
    const handshake = deferred();
    const harness = await new RuntimeProtocolHarness({
      onHandshake: (request, socket) => handshake.resolve({ request, socket }),
    }).start();
    t.after(() => harness.close());
    const client = new Client({
      engine: harness.engine,
      noToken: true,
      readConfigFile: false,
      tls: { ca: cert, servername: "localhost" },
    });
    t.after(() => client.close());
    const controller = new AbortController();
    const options = { signal: controller.signal };
    const pending =
      operation === "connect"
        ? client.connect(options)
        : client.dial("target", { ...options, zeroRtt: false });
    const abort = assert.rejects(pending, { name: "AbortError" });
    const { request, socket } = await handshake.promise;
    assert.ok(operation === "connect" ? request.openControlChannelReq : request.streamReq);
    const socketClosed = closed(socket);
    controller.abort();
    await abort;
    await socketClosed;
  });
}

test("creates and closes a published bytestream HTTP tunnel", async (t) => {
  const engine = await new RuntimeProtocolHarness().start();
  t.after(() => engine.close());
  const client = new Client({
    engine: engine.engine,
    tls: { rejectUnauthorized: false },
    token: "token-1",
  });
  const ctrl = await client.connect();
  assert.equal(ctrl.serverDetails().agent, "runtime-test-engine");
  const tunnel = await ctrl.createTunnel({
    auth: { rstream: true, token: true },
    httpVersion: "http/1.1",
    name: "web",
    protocol: "http",
    publish: true,
  });
  assert.equal(tunnel.id, "tun-1");
  assert.equal(await tunnel.forwardingAddress(), "https://app.t.example.test");
  assert.equal(
    engine.openControlMessages[0].clientDetails.token.value,
    "token-1",
  );
  await tunnel.close();
  assert.equal(tunnel.closed, true);
  await ctrl.close();
});

test("coalesces concurrent closes of the same tunnel", async (t) => {
  const engine = await new RuntimeProtocolHarness().start();
  t.after(() => engine.close());
  const ctrl = await new Client({
    engine: engine.engine,
    noToken: true,
    tls: { rejectUnauthorized: false },
  }).connect();
  const tunnel = await ctrl.createBytestreamTunnel({
    protocol: "tcp",
    publish: true,
  });

  await withTimeout(
    Promise.all([tunnel.close(), tunnel.close()]),
    500,
    "concurrent tunnel close remained pending",
  );

  assert.equal(engine.closeTunnelMessages.length, 1);
  await ctrl.close();
});

test("negotiates liveness and tolerates a delayed heartbeat acknowledgement", async (t) => {
  const engine = await new RuntimeProtocolHarness({
    acknowledgeHeartbeat: true,
    heartbeatAcknowledgementDelayMs: 800,
    liveness: { heartbeatIntervalMs: 1000, heartbeatTimeoutMs: 1000 },
  }).start();
  t.after(() => engine.close());
  const ctrl = await new Client({
    engine: engine.engine,
    heartbeatIntervalMs: 1000,
    noToken: true,
    tls: { rejectUnauthorized: false },
  }).connect();
  assert.equal(
    Number(engine.openControlMessages[0].liveness.heartbeatIntervalMs),
    1000,
  );
  const heartbeat = await withTimeout(
    engine.firstHeartbeat.promise,
    500,
    "timed out waiting for negotiated heartbeat",
  );
  assert.equal(Number(heartbeat.sequence), 1);
  assert.equal(Number(heartbeat.acknowledgement), 0);
  await delay(1100);
  await ctrl.close();
});

test("tolerates intermittent heartbeat loss within the negotiated grace", async (t) => {
  const engine = await new RuntimeProtocolHarness({
    acknowledgeHeartbeat: true,
    heartbeatAcknowledgementEvery: 2,
    liveness: { heartbeatIntervalMs: 1000, heartbeatTimeoutMs: 2500 },
  }).start();
  t.after(() => engine.close());
  const ctrl = await new Client({
    engine: engine.engine,
    heartbeatIntervalMs: 1000,
    noToken: true,
    tls: { rejectUnauthorized: false },
  }).connect();
  let closed = false;
  void ctrl.done().then(() => {
    closed = true;
  });

  const heartbeat = await withTimeout(
    engine.waitForHeartbeatCount(4),
    5000,
    "timed out waiting for heartbeat recovery after intermittent loss",
  );

  assert.equal(closed, false);
  assert.equal(Number(heartbeat.sequence), 4);
  await ctrl.close();
});

test("keeps liveness responsive while a proxy TLS handshake is stalled", async (t) => {
  const blackhole = await startTLSBlackhole(t);
  const engine = await new RuntimeProtocolHarness({
    acknowledgeHeartbeat: true,
    liveness: { heartbeatIntervalMs: 1000, heartbeatTimeoutMs: 1500 },
  }).start();
  t.after(() => engine.close());
  const ctrl = await new Client({
    engine: engine.engine,
    heartbeatIntervalMs: 1000,
    noToken: true,
    tls: { rejectUnauthorized: false },
  }).connect();
  const tunnel = await ctrl.createBytestreamTunnel({
    name: "blocked-proxy",
    protocol: "tcp",
    publish: true,
  });
  await writeFrame(engine.control, {
    proxyConnReq: {
      proxyEndpoint: { value: blackhole.address },
      secret: { value: "proxy-secret" },
      streamId: "blocked-stream",
      tunnelId: tunnel.id,
    },
  });
  await withTimeout(
    blackhole.accepted,
    500,
    "proxy TLS blackhole did not accept the connection",
  );
  let closed = false;
  void ctrl.done().then(() => {
    closed = true;
  });
  await delay(1900);
  assert.equal(closed, false);
  await ctrl.close();
});

test("closes an unaccepted proxy socket with its control channel", async (t) => {
  const engine = await new RuntimeProtocolHarness().start();
  t.after(() => engine.close());
  const ctrl = await new Client({
    engine: engine.engine,
    noToken: true,
    tls: { rejectUnauthorized: false },
  }).connect();
  await ctrl.createBytestreamTunnel({ protocol: "tcp", publish: true });
  const incoming = await engine.openIncoming();
  await ctrl.close();
  await withTimeout(
    closed(incoming),
    500,
    "unaccepted proxy socket remained open after control channel close",
  );
});

test("preserves an accepted proxy stream after a liveness timeout", async (t) => {
  const engine = await new RuntimeProtocolHarness({
    acknowledgeHeartbeat: false,
    liveness: { heartbeatIntervalMs: 1000, heartbeatTimeoutMs: 1000 },
  }).start();
  t.after(() => engine.close());
  const ctrl = await new Client({
    engine: engine.engine,
    heartbeatIntervalMs: 1000,
    noToken: true,
    tls: { rejectUnauthorized: false },
  }).connect();
  const tunnel = await ctrl.createBytestreamTunnel({ name: "draining" });
  const incoming = await engine.openIncoming();
  const accepted = await tunnel.accept();
  incoming.write("before");
  assert.equal(await readBytes(accepted, 6), "before");
  accepted.write("ready");
  assert.equal(await readBytes(incoming, 5), "ready");
  await withTimeout(
    ctrl.done(),
    1500,
    "control channel remained open without heartbeat acknowledgements",
  );
  assert.equal(tunnel.closed, true);
  assert.equal(incoming.destroyed, false);
  assert.equal(accepted.destroyed, false);
  await assert.rejects(() => tunnel.accept(), /liveness timeout expired/);
  incoming.write("after-control");
  assert.equal(await readBytes(accepted, 13), "after-control");
  accepted.write("still-open");
  assert.equal(await readBytes(incoming, 10), "still-open");
  incoming.destroy();
  accepted.destroy();
});

test("separates accepted and queued streams on unexpected control loss", async (t) => {
  const engine = await new RuntimeProtocolHarness().start();
  t.after(() => engine.close());
  const ctrl = await new Client({
    engine: engine.engine,
    noToken: true,
    tls: { rejectUnauthorized: false },
  }).connect();
  const tunnel = await ctrl.createBytestreamTunnel({ name: "drain-boundary" });
  const establishedPeer = await engine.openIncoming();
  const established = await tunnel.accept();
  const queuedPeer = await engine.openIncoming();
  engine.control.destroy();
  await withTimeout(ctrl.done(), 500, "control loss was not observed");
  await withTimeout(
    closed(queuedPeer),
    500,
    "queued proxy stream remained open after control loss",
  );
  await assert.rejects(() => tunnel.accept(), /Socket closed/);
  establishedPeer.write("survives");
  assert.equal(await readBytes(established, 8), "survives");
  established.write("bidirectional");
  assert.equal(await readBytes(establishedPeer, 13), "bidirectional");
  establishedPeer.destroy();
  established.destroy();
});

test("expires a negotiated control channel when acknowledgements stop", async (t) => {
  const engine = await new RuntimeProtocolHarness({
    acknowledgeHeartbeat: false,
    liveness: { heartbeatIntervalMs: 1000, heartbeatTimeoutMs: 1000 },
  }).start();
  t.after(() => engine.close());
  const ctrl = await new Client({
    engine: engine.engine,
    heartbeatIntervalMs: 1000,
    noToken: true,
    tls: { rejectUnauthorized: false },
  }).connect();
  await withTimeout(
    ctrl.done(),
    1500,
    "control channel remained open without heartbeat acknowledgements",
  );
  await assert.rejects(
    () => ctrl.createBytestreamTunnel({ name: "closed" }),
    /Control channel is closed/,
  );
});

test("rejects an invalid heartbeat acknowledgement", async (t) => {
  const engine = await new RuntimeProtocolHarness({
    acknowledgeHeartbeat: true,
    heartbeatAcknowledgementOffset: 1,
    liveness: { heartbeatIntervalMs: 1000, heartbeatTimeoutMs: 60000 },
  }).start();
  t.after(() => engine.close());
  const ctrl = await new Client({
    engine: engine.engine,
    heartbeatIntervalMs: 1000,
    noToken: true,
    tls: { rejectUnauthorized: false },
  }).connect();
  await withTimeout(
    ctrl.done(),
    500,
    "control channel accepted a future heartbeat acknowledgement",
  );
});

test("rejects a replayed heartbeat acknowledgement", async (t) => {
  const engine = await new RuntimeProtocolHarness({
    acknowledgeHeartbeat: true,
    duplicateHeartbeatAcknowledgement: true,
    liveness: { heartbeatIntervalMs: 1000, heartbeatTimeoutMs: 60000 },
  }).start();
  t.after(() => engine.close());
  const ctrl = await new Client({
    engine: engine.engine,
    heartbeatIntervalMs: 1000,
    noToken: true,
    tls: { rejectUnauthorized: false },
  }).connect();
  await withTimeout(
    ctrl.done(),
    500,
    "control channel accepted a replayed heartbeat acknowledgement",
  );
});

test("rejects invalid heartbeat configuration before dialing", async () => {
  for (const heartbeatIntervalMs of [999, 300001, 1000.5]) {
    const client = new Client({
      engine: "127.0.0.1:1",
      heartbeatIntervalMs,
      noToken: true,
      tls: { rejectUnauthorized: false },
    });
    await assert.rejects(
      () => client.connect(),
      (error) => {
        assert.equal(error.code, "ERR_RSTREAM_INVALID_CONFIG");
        return true;
      },
    );
  }
});

test("rejects invalid server liveness policies", async (t) => {
  for (const liveness of [
    { heartbeatIntervalMs: 2000, heartbeatTimeoutMs: 60000 },
    { heartbeatIntervalMs: 1000, heartbeatTimeoutMs: 999 },
    { heartbeatIntervalMs: 1000, heartbeatTimeoutMs: 900001 },
  ]) {
    const engine = await new RuntimeProtocolHarness({ liveness }).start();
    t.after(() => engine.close());
    const client = new Client({
      engine: engine.engine,
      heartbeatIntervalMs: 1000,
      noToken: true,
      tls: { rejectUnauthorized: false },
    });
    await assert.rejects(
      () => client.connect(),
      (error) => {
        assert.equal(error.code, "ERR_RSTREAM_PROTOCOL");
        return true;
      },
    );
  }
});

test("creates a managed WebTTY tunnel", async (t) => {
  const engine = await new RuntimeProtocolHarness().start();
  t.after(() => engine.close());
  const ctrl = await new Client({
    engine: engine.engine,
    tls: { rejectUnauthorized: false },
    token: "token-1",
  }).connect();
  const tunnel = await ctrl.createTunnel({
    name: "terminal",
    protocol: "webtty",
    publish: true,
  });
  assert.equal(tunnel.id, "tun-1");
  assert.equal(
    await tunnel.forwardingAddress(),
    "https://app.t.example.test (webtty)",
  );
  assert.equal(tunnel.properties().protocol, "webtty");
  await tunnel.close();
  await ctrl.close();
});

test("creates a published TCP tunnel with a reserved port", async (t) => {
  const engine = await new RuntimeProtocolHarness().start();
  t.after(() => engine.close());
  const ctrl = await new Client({
    engine: engine.engine,
    tls: { rejectUnauthorized: false },
    token: "token-1",
  }).connect();
  const tunnel = await ctrl.createTunnel({
    name: "ssh",
    port: 10042,
    protocol: "tcp",
  });
  const request = engine.openTunnelMessages[0].tunnelProperties;
  assert.equal(request.type.value, "bytestream");
  assert.equal(request.publish.value, true);
  assert.equal(request.protocol.value, "tcp");
  assert.equal(request.port.value, 10042);
  assert.equal(
    await tunnel.forwardingAddress(),
    "app.t.example.test:10042 (tcp)",
  );
  await ctrl.close();
});

test("rejects incompatible published TCP options before opening a tunnel", async (t) => {
  const engine = await new RuntimeProtocolHarness().start();
  t.after(() => engine.close());
  const ctrl = await new Client({
    engine: engine.engine,
    tls: { rejectUnauthorized: false },
    token: "token-1",
  }).connect();
  await assert.rejects(
    () => ctrl.createTunnel({ hostname: "ssh.example.test", protocol: "tcp" }),
    (error) => {
      assert.equal(error.code, "ERR_RSTREAM_INVALID_TUNNEL");
      assert.match(error.message, /do not accept/);
      return true;
    },
  );
  assert.equal(engine.openTunnelMessages.length, 0);
  await ctrl.close();
});

test("rejects unsupported tunnel surfaces before opening protocol state", async (t) => {
  const engine = await new RuntimeProtocolHarness().start();
  t.after(() => engine.close());
  const ctrl = await new Client({
    engine: engine.engine,
    tls: { rejectUnauthorized: false },
    noToken: true,
  }).connect();
  await assert.rejects(
    () => ctrl.createTunnel({ name: "datagram", type: "datagram" }),
    (error) => {
      assert.match(error.message, /Only bytestream tunnels are supported/);
      assert.doesNotMatch(error.message, /yet/);
      return true;
    },
  );
  await assert.rejects(
    () => ctrl.createTunnel({ httpVersion: "h3", name: "http3" }),
    (error) => {
      assert.match(error.message, /does not support/);
      assert.doesNotMatch(error.message, /yet/);
      return true;
    },
  );
  await ctrl.close();
  assert.equal(engine.openControlMessages.length, 1);
});

test("connects the control channel through an HTTP CONNECT proxy", async (t) => {
  const engine = await new RuntimeProtocolHarness().start();
  t.after(() => engine.close());
  const proxy = await startHTTPConnectProxy(t, (request) => {
    assert.equal(request.method, "CONNECT");
    assert.equal(request.authority, engine.engine);
    assert.equal(request.headers["x-trace"], "runtime");
  });
  const client = new Client({
    engine: engine.engine,
    tls: { rejectUnauthorized: false },
    token: "token-proxy",
    transport: new NodeTransport({
      proxy: {
        headers: { "X-Trace": "runtime" },
        url: `http://${proxy.address}`,
      },
    }),
  });
  const ctrl = await client.connect();
  assert.equal(ctrl.serverDetails().agent, "runtime-test-engine");
  assert.equal(
    engine.openControlMessages[0].clientDetails.token.value,
    "token-proxy",
  );
  await ctrl.close();
  assert.equal(proxy.connections(), 1);
});

test("closes HTTP CONNECT proxy sockets when CONNECT fails", async (t) => {
  const closed = deferred();
  const server = net.createServer((client) => {
    let buffer = Buffer.alloc(0);
    client.on("close", () => closed.resolve());
    client.on("data", function onData(chunk) {
      buffer = Buffer.concat([buffer, chunk]);
      if (buffer.indexOf("\r\n\r\n") === -1) return;
      client.off("data", onData);
      client.write("HTTP/1.1 403 Forbidden\r\n\r\n");
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const address = server.address();
  assert.equal(typeof address, "object");
  const transport = new NodeTransport({
    proxy: { url: `http://127.0.0.1:${address.port}` },
  });
  await assert.rejects(
    () =>
      transport.dial({
        address: "engine.example:443",
        tls: { rejectUnauthorized: false },
      }),
    /HTTP proxy CONNECT failed/,
  );
  await closed.promise;
});

test("connects the control channel with mTLS client authentication", async (t) => {
  const engine = await new RuntimeProtocolHarness({
    requireClientCertificate: true,
  }).start();
  t.after(() => engine.close());
  const client = new Client({
    engine: engine.engine,
    requireToken: true,
    tls: {
      cert,
      key,
      rejectUnauthorized: false,
    },
  });
  const ctrl = await client.connect();
  await ctrl.close();
  assert.equal(
    engine.controlAuthorized,
    true,
    engine.controlAuthorizationError,
  );
  assert.equal(engine.controlPeerCertificate.subject.CN, "localhost");
  assert.equal(engine.openControlMessages.length, 1);
  assert.equal(engine.openControlMessages[0].clientDetails.token, null);
});

test("accepts inbound bytestream connections and relays bytes", async (t) => {
  const engine = await new RuntimeProtocolHarness().start();
  t.after(() => engine.close());
  const ctrl = await new Client({
    engine: engine.engine,
    tls: { rejectUnauthorized: false },
    noToken: true,
  }).connect();
  const tunnel = await ctrl.createBytestreamTunnel({ name: "echo" });
  const incoming = await engine.openIncoming();
  const accepted = await tunnel.accept();
  accepted.write("pong");
  assert.equal(await readBytes(incoming, 4), "pong");
  incoming.write("ping");
  assert.equal(await readBytes(accepted, 4), "ping");
  accepted.destroy();
  incoming.destroy();
  await ctrl.close();
});

test("connects inbound bytestreams directly to the ingress engine", async (t) => {
  const owner = await new RuntimeProtocolHarness().start();
  const ingress = await new RuntimeProtocolHarness().start();
  t.after(() => owner.close());
  t.after(() => ingress.close());
  const ctrl = await new Client({
    engine: owner.engine,
    tls: { rejectUnauthorized: false, servername: "owner.example.com" },
    token: "owner-pat",
  }).connect();
  const tunnel = await ctrl.createBytestreamTunnel({ name: "direct" });
  const incoming = await owner.openIncoming("tun-1", ingress);
  const accepted = await tunnel.accept();
  accepted.write("direct");
  assert.equal(await readBytes(incoming, 6), "direct");
  assert.equal(owner.proxyRequests.length, 0);
  assert.equal(ingress.proxyRequests.length, 1);
  assert.equal(owner.connections[0].servername, "owner.example.com");
  assert.equal(ingress.connections[0].servername, false);
  assert.equal(
    ingress.proxyRequests[0].clientDetails.token.value,
    "proxy-secret",
  );
  incoming.destroy();
  accepted.destroy();
  await ctrl.close();
});

test("rejects an ingress redirect without a stream credential", async (t) => {
  const owner = await new RuntimeProtocolHarness().start();
  const ingress = await new RuntimeProtocolHarness().start();
  t.after(() => owner.close());
  t.after(() => ingress.close());
  const ctrl = await new Client({
    engine: owner.engine,
    tls: { rejectUnauthorized: false },
    noToken: true,
  }).connect();
  await ctrl.createBytestreamTunnel({ name: "direct-without-secret" });
  const missingSecretStreamId = `stream-${Math.random().toString(16).slice(2)}`;
  const missingSecretResponse = deferred();
  owner.proxyResponses.set(missingSecretStreamId, missingSecretResponse);
  await writeFrame(owner.control, {
    proxyConnReq: {
      proxyEndpoint: { value: ingress.engine },
      streamId: missingSecretStreamId,
      tunnelId: "tun-1",
    },
  });
  const missingSecretRsp = await missingSecretResponse.promise;
  assert.equal(missingSecretRsp.streamId, missingSecretStreamId);
  assert.equal(missingSecretRsp.error.code, 4000);
  const emptyEndpointStreamId = `stream-${Math.random().toString(16).slice(2)}`;
  const emptyEndpointResponse = deferred();
  owner.proxyResponses.set(emptyEndpointStreamId, emptyEndpointResponse);
  await writeFrame(owner.control, {
    proxyConnReq: {
      proxyEndpoint: { value: "" },
      secret: { value: "proxy-secret" },
      streamId: emptyEndpointStreamId,
      tunnelId: "tun-1",
    },
  });
  const emptyEndpointRsp = await emptyEndpointResponse.promise;
  assert.equal(emptyEndpointRsp.streamId, emptyEndpointStreamId);
  assert.equal(emptyEndpointRsp.error.code, 4000);
  const emptySecretStreamId = `stream-${Math.random().toString(16).slice(2)}`;
  const emptySecretResponse = deferred();
  owner.proxyResponses.set(emptySecretStreamId, emptySecretResponse);
  await writeFrame(owner.control, {
    proxyConnReq: {
      proxyEndpoint: { value: ingress.engine },
      secret: { value: "" },
      streamId: emptySecretStreamId,
      tunnelId: "tun-1",
    },
  });
  const emptySecretRsp = await emptySecretResponse.promise;
  assert.equal(emptySecretRsp.streamId, emptySecretStreamId);
  assert.equal(emptySecretRsp.error.code, 4000);
  assert.equal(ingress.connections.length, 0);
  owner.proxyResponses.delete(missingSecretStreamId);
  owner.proxyResponses.delete(emptyEndpointStreamId);
  owner.proxyResponses.delete(emptySecretStreamId);
  await ctrl.close();
});

test("queues multiple inbound streams in arrival order", async (t) => {
  const engine = await new RuntimeProtocolHarness().start();
  t.after(() => engine.close());
  const ctrl = await new Client({
    engine: engine.engine,
    tls: { rejectUnauthorized: false },
    noToken: true,
  }).connect();
  const tunnel = await ctrl.createBytestreamTunnel({ name: "queue" });
  const firstIncoming = await engine.openIncoming();
  const secondIncoming = await engine.openIncoming();
  const firstAccepted = await tunnel.accept();
  const secondAccepted = await tunnel.accept();
  firstIncoming.write("one");
  secondIncoming.write("two");
  assert.equal(await readBytes(firstAccepted, 3), "one");
  assert.equal(await readBytes(secondAccepted, 3), "two");
  firstIncoming.destroy();
  secondIncoming.destroy();
  firstAccepted.destroy();
  secondAccepted.destroy();
  await ctrl.close();
});

test("supports proxy connections when zero RTT is disabled", async (t) => {
  const engine = await new RuntimeProtocolHarness().start();
  t.after(() => engine.close());
  const ctrl = await new Client({
    engine: engine.engine,
    tls: { rejectUnauthorized: false },
    noToken: true,
    zeroRtt: false,
  }).connect();
  const tunnel = await ctrl.createBytestreamTunnel({ name: "proxy-no-0rtt" });
  const incoming = await engine.openIncoming();
  const accepted = await tunnel.accept();
  incoming.write("ack");
  assert.equal(await readBytes(accepted, 3), "ack");
  incoming.destroy();
  accepted.destroy();
  await ctrl.close();
});

test("rejects pending accept when a tunnel is closed", async (t) => {
  const engine = await new RuntimeProtocolHarness().start();
  t.after(() => engine.close());
  const ctrl = await new Client({
    engine: engine.engine,
    tls: { rejectUnauthorized: false },
    noToken: true,
  }).connect();
  const tunnel = await ctrl.createBytestreamTunnel({ name: "close-accept" });
  const pending = tunnel.accept();
  await tunnel.close();
  await assert.rejects(pending, /Tunnel closed/);
  await ctrl.close();
});

test("dials private bytestream tunnels", async (t) => {
  const engine = await new RuntimeProtocolHarness().start();
  t.after(() => engine.close());
  const client = new Client({
    engine: engine.engine,
    tls: { rejectUnauthorized: false },
    noToken: true,
    zeroRtt: false,
  });
  const conn = await client.dial("private-api");
  const stream = engine.streamConnections[0];
  assert.equal(stream.message.tunnelIdName, "private-api");
  conn.write("hello");
  assert.equal(await readBytes(stream.socket, 5), "hello");
  stream.socket.write("world");
  assert.equal(await readBytes(conn, 5), "world");
  conn.destroy();
  stream.socket.destroy();
});

test("dials private bytestream tunnels with per-call token override", async (t) => {
  const engine = await new RuntimeProtocolHarness().start();
  t.after(() => engine.close());
  const client = new Client({
    engine: engine.engine,
    tls: { rejectUnauthorized: false },
    token: "client-token",
    zeroRtt: false,
  });
  const conn = await client.dial("private-api", { token: "dial-token" });
  const stream = engine.streamConnections[0];
  assert.equal(stream.message.clientDetails.token.value, "dial-token");
  conn.destroy();
  stream.socket.destroy();
});

test("creates private HTTP bytestream tunnels with protocol options", async (t) => {
  const engine = await new RuntimeProtocolHarness().start();
  t.after(() => engine.close());
  const ctrl = await new Client({
    engine: engine.engine,
    tls: { rejectUnauthorized: false },
    noToken: true,
  }).connect();
  const tunnel = await ctrl.createBytestreamTunnel({
    httpVersion: "h2c",
    name: "private-http",
    protocol: "http",
    publish: false,
    upstreamTls: true,
  });
  const request = engine.openTunnelMessages[0].tunnelProperties;
  assert.equal(request.name.value, "private-http");
  assert.equal(request.protocol.value, "http");
  assert.equal(request.publish.value, false);
  assert.equal(request.httpVersion.value, "h2c");
  assert.equal(request.upstreamTls.value, true);
  assert.equal(tunnel.properties().publish, false);
  assert.equal(tunnel.properties().protocol, "http");
  assert.equal(tunnel.properties().httpVersion, "h2c");
  assert.equal(tunnel.properties().upstreamTls, true);
  await ctrl.close();
});

test("serves HTTP and WebSocket upgrades over a bytestream tunnel", async (t) => {
  const engine = await new RuntimeProtocolHarness().start();
  t.after(() => engine.close());
  const ctrl = await new Client({
    engine: engine.engine,
    tls: { rejectUnauthorized: false },
    noToken: true,
  }).connect();
  const tunnel = await ctrl.createBytestreamTunnel({
    httpVersion: "http/1.1",
    protocol: "http",
  });
  const server = http.createServer((_req, res) => {
    res.writeHead(200, { "content-type": "text/plain" });
    res.end("ok");
  });
  server.on("upgrade", (_req, socket) => {
    socket.write(
      "HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n",
    );
    socket.write("upgraded");
  });
  const controller = new AbortController();
  const serving = tunnel.serve(server, { signal: controller.signal });
  const httpClient = await engine.openIncoming();
  httpClient.write("GET / HTTP/1.1\r\nHost: app\r\nConnection: close\r\n\r\n");
  assert.match(await readUntil(httpClient, "ok"), /HTTP\/1\.1 200 OK/);
  const wsClient = await engine.openIncoming();
  wsClient.write(
    "GET /ws HTTP/1.1\r\nHost: app\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Key: x\r\nSec-WebSocket-Version: 13\r\n\r\n",
  );
  assert.match(
    await readUntil(wsClient, "upgraded"),
    /101 Switching Protocols/,
  );
  controller.abort();
  await serving;
  await ctrl.close();
});

test("surfaces engine errors from create tunnel", async (t) => {
  const engine = await new RuntimeProtocolHarness({
    openTunnelError: "denied",
  }).start();
  t.after(() => engine.close());
  const ctrl = await new Client({
    engine: engine.engine,
    tls: { rejectUnauthorized: false },
    noToken: true,
  }).connect();
  await assert.rejects(() => ctrl.createTunnel({ name: "bad" }), /denied/);
  await ctrl.close();
});

function readBytes(socket, size) {
  return new Promise((resolve, reject) => {
    let buffer = Buffer.alloc(0);
    const cleanup = () => {
      socket.off("data", onData);
      socket.off("error", reject);
    };
    const onData = (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      if (buffer.length < size) return;
      cleanup();
      const rest = buffer.subarray(size);
      if (rest.length > 0) socket.unshift(rest);
      resolve(buffer.subarray(0, size).toString("utf8"));
    };
    socket.on("data", onData);
    socket.once("error", reject);
  });
}

function readUntil(socket, marker) {
  return new Promise((resolve, reject) => {
    let buffer = "";
    const cleanup = () => {
      socket.off("data", onData);
      socket.off("error", reject);
    };
    const onData = (chunk) => {
      buffer += chunk.toString("utf8");
      if (!buffer.includes(marker)) return;
      cleanup();
      resolve(buffer);
    };
    socket.on("data", onData);
    socket.once("error", reject);
  });
}


test("HTTP client close is final before and after lazy creation", async () => {
  for (const initialized of [false, true]) {
    const client = new Client({ engine: "project.engine.test:443", token: "test-token", readConfigFile: false });
    if (initialized) {
      const first = await client.getEngineAPI();
      assert.equal(await client.getEngineAPI(), first);
    }
    await client.close();
    await client.close();
    await assert.rejects(client.getEngineAPI(), { code: "ERR_RSTREAM_CLIENT_CLOSED" });
  }
});

test("CORS policy survives control-channel creation and rejects incompatible options", async (t) => {
  const engine = await new RuntimeProtocolHarness().start();
  t.after(() => engine.close());
  const ctrl = await new Client({ engine: engine.engine, tls: { rejectUnauthorized: false }, token: "token-1" }).connect();
  t.after(() => ctrl.close());
  const policy = {
    allowedOrigins: ["https://dashboard.example"],
    allowedMethods: ["GET", "PUT"],
    allowedHeaders: ["Authorization"],
    exposedHeaders: ["ETag"],
    allowCredentials: true,
    maxAge: 600,
  };
  const tunnel = await ctrl.createTunnel({ protocol: "http", httpCors: policy });
  assert.deepEqual(tunnel.properties().httpCors, policy);
  assert.deepEqual(engine.openTunnelMessages[0].tunnelProperties.httpCors.allowedOrigins, policy.allowedOrigins);
  await assert.rejects(() => ctrl.createTunnel({ protocol: "tls", httpCors: policy }), /published HTTP/);
  await assert.rejects(() => ctrl.createTunnel({ publish: false, httpCors: policy }), /published HTTP/);
  assert.equal(engine.openTunnelMessages.length, 1);
});

test("guest policy is private to creation and capability checked before opening", async (t) => {
  const engine = await new RuntimeProtocolHarness({
    guestMethods: ["email", "github_org", "password"],
  }).start();
  t.after(() => engine.close());
  const ctrl = await new Client({
    engine: engine.engine,
    tls: { rejectUnauthorized: false },
    token: "token-1",
  }).connect();
  t.after(() => ctrl.close());
  const guest = { emails: ["a@example.org"] };
  const tunnel = await ctrl.createTunnel({ protocol: "http", auth: { guest } });
  assert.deepEqual(engine.openTunnelMessages[0].guest.emails, guest.emails);
  assert.equal(tunnel.properties().guestAuth, "email");
  assert.ok(!JSON.stringify(tunnel.properties()).includes("a@example"));
  for (const bad of [
    { publish: false },
    { mtlsAuth: true },
    { auth: { guest, rstream: true } },
    { auth: { guest: { googleWorkspace: "example.org" } } },
    { auth: { guest: { ...guest, password: "secret" } } },
    { guestAuth: "email" },
  ]) {
    await assert.rejects(
      ctrl.createTunnel({ protocol: "http", auth: { guest }, ...bad }),
    );
  }
  for (const invalid of [
    { githubOrg: "design--team" },
    { ...guest, until: "2099-12-01" },
    { emailDomains: ["*.example.org"] },
    { emails: Array.from({ length: 129 }, (_, i) => `u${i}@example.org`) },
    { password: true },
    { password: " " },
    { password: "example-short" },
    { password: "abcdeABCDEabcdeABCDE" },
    { password: "example-password\r" },
    { password: "example-password\u0000" },
    { password: "example-password\ud800" },
    { password: "example-" + "🚀".repeat(63) },
    { ...guest, until: "2099-12-01T10:00Z" },
  ]) {
    await assert.rejects(
      ctrl.createTunnel({ protocol: "http", auth: { guest: invalid } }),
      { code: "ERR_RSTREAM_INVALID_TUNNEL" },
    );
  }
  assert.equal(engine.openTunnelMessages.length, 1);
});

test("guest creation requires confirmation before forwarding", async (t) => {
  const engine = await new RuntimeProtocolHarness({
    guestMethods: ["email"],
    dropGuestMethod: true,
  }).start();
  t.after(() => engine.close());
  const ctrl = await new Client({
    engine: engine.engine,
    tls: { rejectUnauthorized: false },
    token: "token-1",
  }).connect();
  await assert.rejects(
    ctrl.createTunnel({
      protocol: "http",
      auth: { guest: { emails: ["a@example.org"] } },
    }),
    { code: "ERR_RSTREAM_PROTOCOL" },
  );
});

for (const [method, key, value] of [
  ["google_workspace", "googleWorkspace", "example.org"],
  ["github_org", "githubOrg", "atelier"],
  [
    "microsoft_tenant",
    "microsoftTenant",
    "11111111-2222-4333-8444-555555555555",
  ],
  ["password", "password", "only-for-local-testing"],
]) {
  test(`guest ${method} carries private inputs only on open`, async (t) => {
    const engine = await new RuntimeProtocolHarness({
      guestMethods: [method],
      confirmedGuestMethod: method,
    }).start();
    t.after(() => engine.close());
    const ctrl = await new Client({
      engine: engine.engine,
      tls: { rejectUnauthorized: false },
      token: "token-1",
    }).connect();
    t.after(() => ctrl.close());
    const until = new Date(Date.now() + 3600000).toISOString();
    const tunnel = await ctrl.createTunnel({
      protocol: "http",
      publish: true,
      auth: { guest: { [key]: value, until } },
    });
    const message = engine.openTunnelMessages[0];
    assert.equal(message.guest[key], value);
    assert.equal(message.guest.until, until);
    assert.equal(tunnel.properties().guestAuth, method);
    assert.ok(!JSON.stringify(message.tunnelProperties).includes(value));
    assert.ok(!JSON.stringify(tunnel.properties()).includes(value));
  });
}
