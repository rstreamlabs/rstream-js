// See LICENSE file in the project root for license information.

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const protobuf = require("protobufjs");
const test = require("node:test");
const webtty = require("../dist/index.js");
const webttyNode = require("../dist/node.js");

const createWebTTYE2EClientPayloadCrypto =
  webtty.createWebTTYE2EClientPayloadCrypto;
const createWebTTYE2EClientPayloadCryptoFromLocalTrust =
  webttyNode.createWebTTYE2EClientPayloadCryptoFromLocalTrust;
const createWebTTYE2EKeyContext = webtty.createWebTTYE2EKeyContext;
const createWebTTYE2EReplayPayloadCryptoFromKeyGrant =
  webtty.createWebTTYE2EReplayPayloadCryptoFromKeyGrant;
const createWebTTYE2EServerPayloadCrypto =
  webtty.createWebTTYE2EServerPayloadCrypto;
const decodeWebTTYE2EKeyMaterial = webtty.decodeWebTTYE2EKeyMaterial;
const decryptWebTTYRecordedEvent = webtty.decryptWebTTYRecordedEvent;
const decryptWebTTYRecordedTextLog = webtty.decryptWebTTYRecordedTextLog;
const encodeWebTTYE2EKeyMaterial = webtty.encodeWebTTYE2EKeyMaterial;
const executeWebTTYCommand = webtty.executeWebTTYCommand;
const generateWebTTYE2EIdentity = webtty.generateWebTTYE2EIdentity;
const generateWebTTYSigningIdentity = webtty.generateWebTTYSigningIdentity;
const hashWebTTYAttachGrant = webtty.hashWebTTYAttachGrant;
const hashWebTTYClientCredential = webtty.hashWebTTYClientCredential;
const hashWebTTYClientProofTranscript = webtty.hashWebTTYClientProofTranscript;
const hashWebTTYConfig = webtty.hashWebTTYConfig;
const hashWebTTYServerProofTranscript = webtty.hashWebTTYServerProofTranscript;
const hashWebTTYSessionKeyGrant = webtty.hashWebTTYSessionKeyGrant;
const loadWebTTYKnownServerKeysFile = webttyNode.loadWebTTYKnownServerKeysFile;
const openWebTTYCommand = webtty.openWebTTYCommand;
const parseWebDAVMultiStatus = webtty.parseWebDAVMultiStatus;
const parseWebTTYKnownServerKey = webttyNode.parseWebTTYKnownServerKey;
const renderWebTTYRecordedTextLog = webtty.renderWebTTYRecordedTextLog;
const resolveWebTTYExecutionURL = webtty.resolveWebTTYExecutionURL;
const resolveWebTTYFileSystemURL = webtty.resolveWebTTYFileSystemURL;
const runWebTTYCommand = webtty.runWebTTYCommand;
const signWebTTYClientProofTranscript = webtty.signWebTTYClientProofTranscript;
const verifyWebTTYClientProofTranscript =
  webtty.verifyWebTTYClientProofTranscript;
const verifyWebTTYServerProofTranscript =
  webtty.verifyWebTTYServerProofTranscript;
const WebTTY = webtty.WebTTY;
const webTTYClientProofTranscriptBytes =
  webtty.webTTYClientProofTranscriptBytes;
const WebTTYFileSystem = webtty.WebTTYFileSystem;
const webTTYRecordedEventEncryptedPayload =
  webtty.webTTYRecordedEventEncryptedPayload;
const WebTTYRemoteExecutor = webtty.WebTTYRemoteExecutor;
const webTTYServerProofTranscriptBytes =
  webtty.webTTYServerProofTranscriptBytes;

const root = protobuf.loadSync(
  path.join(__dirname, "../protobuf/webtty.proto"),
);
const Message = root.lookupType("rstream.webtty.protobuf.Message");

function managedExecutionConfig() {
  return {
    executionSeconds: 60,
    capabilities: {
      managed_protocol: true,
      detached_execution: true,
      explicit_termination: true,
      execution_transports: ["websocket", "webtransport"],
      max_execution_seconds: 300,
    },
  };
}

test("managed execution rejects unsupported choices before opening a connection", () => {
  withFakeWebSocket(() => {
    for (const [name, change, expected] of [
      ["legacy engine", (c) => { c.managed.capabilities.managed_protocol = false; }, /managed WebTTY/],
      ["no detached mode", (c) => { c.managed.capabilities.detached_execution = false; }, /detached WebTTY/],
      ["missing limit", (c) => { delete c.managed.capabilities.max_execution_seconds; }, /Engine limit/],
      ["above limit", (c) => { c.managed.executionSeconds = 301; }, /Engine limit/],
      ["fractional duration", (c) => { c.managed.executionSeconds = 1.5; }, /positive integer/],
      ["negative duration", (c) => { c.managed.executionSeconds = -1; }, /positive integer/],
      ["missing transport", (c) => { c.managed.capabilities.execution_transports = []; }, /over websocket/],
      ["duplicate query", (c) => { c.url += "?execution_seconds=60"; }, /only through managed/],
      ["interactive query", (c) => { c.url += "?session_mode=interactive"; }, /conflicts/],
    ]) {
      const client = { url: "wss://terminal.example.test/session", managed: managedExecutionConfig() };
      change(client);
      assert.throws(() => openWebTTYCommand(client), expected, name);
    }
    for (const options of [{ interactive: true }, { allocateTty: true }]) {
      assert.throws(() => openWebTTYCommand({ url: "wss://terminal.example.test", managed: managedExecutionConfig() }, options), /non-interactive command without a TTY/);
    }
    assert.equal(FakeWebSocket.instances.length, 0);
  });
});

test("managed execution confirms its ID and budget over both transports", async () => {
  for (const transport of ["websocket", "webtransport"]) {
    const withTransport = transport === "websocket" ? withAsyncFakeWebSocket : withAsyncFakeWebTransport;
    await withTransport(async () => {
      const client = { url: "https://terminal.example.test/session?purpose=generic-test", transport, managed: managedExecutionConfig(), sendHeartbeat: false };
      const command = openWebTTYCommand(client, { cmdArgs: ["job"] });
      const peer = transport === "websocket" ? await firstFakeWebSocket() : await firstFakeWebTransport();
      const send = transport === "websocket"
        ? (message) => peer.dispatch("message", { data: encode(message) })
        : (message) => peer.stream.dispatch(encode(message));
      if (transport === "websocket") peer.dispatch("open");
      const opened = transport === "websocket" ? decode(await peer.waitForSent(0)) : decodeFrame(await peer.stream.waitForSent(0));
      assert.ok(opened.open);
      const query = new URL(peer.url).searchParams;
      assert.equal(query.get("execution_seconds"), "60");
      assert.equal(query.get("session_mode"), "non-interactive");
      assert.equal(query.get("purpose"), "generic-test");
      assert.equal(new URL(client.url).searchParams.has("execution_seconds"), false);
      assert.equal(command.managedSessionId, undefined);
      send({ ack: { managedSessionId: "execution-1", capabilities: [1] } });
      await command.ready();
      assert.equal(command.managedSessionId, "execution-1");
      send({ close: { returnCode: 23 } });
      assert.deepEqual(await command.wait(), { exitCode: 23, success: false });
      assert.equal(command.managedSessionId, "execution-1");
    });
  }
});

test("managed execution disconnect keeps its ID and leaves completion unknown", async () => {
  await withAsyncFakeWebSocket(async () => {
    const command = openWebTTYCommand({ url: "wss://terminal.example.test", managed: managedExecutionConfig(), sendHeartbeat: false });
    const ws = await firstFakeWebSocket();
    ws.dispatch("open");
    ws.dispatch("message", { data: encode({ ack: { managedSessionId: "execution-1", capabilities: [1] } }) });
    await command.ready();
    command.disconnect();
    await assert.rejects(command.wait(), /disconnected by client/);
    assert.equal(command.managedSessionId, "execution-1");
    assert.equal(command.exitCode, null);
    assert.equal(ws.sent.length, 1);
    assert.ok(decode(ws.sent[0]).open);
  });
});

test("managed execution rejects an Ack without the confirmed identity", async () => {
  await withAsyncFakeWebSocket(async () => {
    const command = openWebTTYCommand({ url: "wss://terminal.example.test", managed: managedExecutionConfig(), sendHeartbeat: false });
    const ws = acknowledge(await firstFakeWebSocket());
    await assert.rejects(command.ready(), /did not confirm the detached WebTTY session identity/);
    await assert.rejects(command.wait(), /did not confirm/);
    assert.equal(command.exitCode, null);
    assert.equal(command.managedSessionId, undefined);
    assert.equal(ws.closeCalls, 1);
  });
});

test("ordinary commands remain usable through legacy Engines without explicit stop", async () => {
  for (const executionSeconds of [undefined, 0]) {
    await withAsyncFakeWebSocket(async () => {
      const command = openWebTTYCommand({ url: "wss://terminal.example.test", managed: { executionSeconds, capabilities: { managed_protocol: false } }, sendHeartbeat: false });
      const ws = await firstFakeWebSocket();
      ws.dispatch("open");
      ws.dispatch("message", { data: encode({ ack: { capabilities: [1] } }) });
      await command.ready();
      await assert.rejects(command.terminate(), /does not support explicit termination/);
      assert.equal(new URL(ws.url).searchParams.has("execution_seconds"), false);
      assert.equal(ws.sent.length, 1);
      assert.ok(decode(ws.sent[0]).open);
      assert.equal(ws.closeCalls, 0);
      ws.dispatch("message", { data: encode({ close: { returnCode: 29 } }) });
      assert.deepEqual(await command.wait(), { exitCode: 29, success: false });
    });
  }
});

test("managed termination checks an immutable Engine capability snapshot", async () => {
  await withAsyncFakeWebSocket(async () => {
    const managed = { ...managedExecutionConfig(), executionSeconds: 0 };
    managed.capabilities.explicit_termination = false;
    const command = openWebTTYCommand({ url: "wss://terminal.example.test", managed, sendHeartbeat: false });
    managed.capabilities.explicit_termination = true;
    const ws = await firstFakeWebSocket();
    ws.dispatch("open");
    ws.dispatch("message", { data: encode({ ack: { capabilities: [1] } }) });
    await command.ready();
    await assert.rejects(command.terminate(), /does not support explicit termination/);
    assert.equal(ws.closeCalls, 0);
    assert.equal(ws.sent.length, 1);
    ws.dispatch("message", { data: encode({ close: { returnCode: 29 } }) });
    assert.deepEqual(await command.wait(), { exitCode: 29, success: false });
  });
});

test("local WebTTY trust honors the isolated data directory", async () => {
  const directory = path.join(os.tmpdir(), "webtty-state-test");
  assert.equal(await webttyNode.defaultWebTTYKnownServersPath({ RSTREAM_DATA_DIR: directory }), path.join(directory, "webtty", "known_servers.json"));
  await assert.rejects(() => webttyNode.defaultWebTTYKnownServersPath({ RSTREAM_DATA_DIR: "relative-state" }), /absolute path/);
});

test("local WebTTY trust reads the actual Node environment by default", async () => {
  const previous = process.env.RSTREAM_DATA_DIR;
  const directory = path.join(os.tmpdir(), "webtty-process-state-test");
  process.env.RSTREAM_DATA_DIR = directory;
  try {
    assert.equal(await webttyNode.defaultWebTTYKnownServersPath(), path.join(directory, "webtty", "known_servers.json"));
  } finally {
    if (previous === undefined) delete process.env.RSTREAM_DATA_DIR;
    else process.env.RSTREAM_DATA_DIR = previous;
  }
});

test("WebSocket bounds queued encrypted messages and drops them on disconnect", async () => {
  await withAsyncFakeWebSocket(async () => {
    const pending = Promise.withResolvers();
    const errors = [];
    const output = [];
    const client = new WebTTY(
      { url: "wss://terminal.example.test", sendHeartbeat: false, maxMessageSize: 256 },
      { payloadCrypto: { decryptStdout: () => pending.promise } },
      { onError: (error) => errors.push(error), onStdout: (chunk) => output.push(chunk) },
    );
    const ws = connect(client);
    for (const _index of Array.from({ length: 16 }).keys()) {
      ws.dispatch("message", { data: encode({ data: { type: 1, encryptedData: { ciphertext: new Uint8Array(128), plaintextLength: 128 } } }) });
    }
    try {
      assert.equal(errors.length, 1);
      assert.match(errors[0], /receive buffer limit/);
      assert.equal(ws.closeCalls, 1);
    } finally { pending.resolve(new Uint8Array([1])); }
    await flushAsyncHandlers();
    assert.deepEqual(output, []);
  });
});

test("WebSocket closes when the browser send buffer exceeds its limit", () => {
  withFakeWebSocket(() => {
    const errors = [];
    const client = new WebTTY(
      { url: "wss://terminal.example.test", sendHeartbeat: false, maxMessageSize: 256 },
      undefined,
      { onError: (error) => errors.push(error) },
    );
    const ws = connect(client);
    ws.bufferedAmount = 1024;
    client.writeStdin(new Uint8Array([1]));
    assert.equal(ws.closeCalls, 1);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /WebSocket write buffer limit/);
  });
});

class FakeWebSocket {
  static instances = [];
  constructor(url) {
    this.binaryType = "";
    this.closeCalls = 0;
    this.closed = new Promise((resolve) => {
      this.resolveClosed = resolve;
    });
    this.listeners = new Map();
    this.sent = [];
    this.sentWaiters = new Map();
    this.url = url;
    FakeWebSocket.instances.push(this);
  }
  addEventListener(type, callback) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), callback]);
  }
  removeEventListener(type, callback) {
    this.listeners.set(
      type,
      (this.listeners.get(type) ?? []).filter((entry) => entry !== callback),
    );
  }
  send(payload) {
    const frame = Buffer.from(payload);
    const index = this.sent.push(frame) - 1;
    this.sentWaiters.get(index)?.(frame);
    this.sentWaiters.delete(index);
  }
  close() {
    this.closeCalls += 1;
    this.resolveClosed();
  }
  dispatch(type, event = {}) {
    for (const callback of this.listeners.get(type) ?? []) {
      callback(event);
    }
  }
  async waitForClose() {
    await withTimeout(this.closed, "WebSocket was not closed.");
  }
  async waitForSent(index) {
    if (this.sent[index]) return this.sent[index];
    return withTimeout(
      new Promise((resolve) => this.sentWaiters.set(index, resolve)),
      "WebSocket frame was not written.",
    );
  }
}

class FakeWebTransportStream {
  constructor() {
    this.sent = [];
    this.sentWaiters = new Map();
    this.readable = new ReadableStream({
      start: (controller) => {
        this.controller = controller;
      },
    });
    this.writable = new WritableStream({
      write: (chunk) => {
        const frame = Buffer.from(chunk);
        const index = this.sent.push(frame) - 1;
        this.sentWaiters.get(index)?.(frame);
        this.sentWaiters.delete(index);
      },
    });
  }
  dispatch(payload) {
    const frame = Buffer.alloc(4 + payload.byteLength);
    frame.writeUInt32BE(payload.byteLength, 0);
    Buffer.from(payload).copy(frame, 4);
    this.controller.enqueue(new Uint8Array(frame));
  }
  async waitForSent(index) {
    if (this.sent[index]) return this.sent[index];
    return withTimeout(
      new Promise((resolve) => this.sentWaiters.set(index, resolve)),
      "WebTransport frame was not written.",
    );
  }
}

class FakeWebTransport {
  static instances = [];
  constructor(url, options) {
    this.closeCalls = 0;
    this.options = options;
    this.ready = Promise.resolve();
    this.stream = new FakeWebTransportStream();
    this.url = url;
    this.closed = new Promise((resolve) => {
      this.resolveClosed = resolve;
    });
    FakeWebTransport.instances.push(this);
  }
  async createBidirectionalStream() {
    return this.stream;
  }
  close() {
    this.closeCalls += 1;
    this.resolveClosed();
  }
}

function encode(payload) {
  return Message.encode(Message.create(payload)).finish();
}

function decode(payload) {
  return Message.decode(payload);
}

function decodeFrame(payload) {
  const frame = Buffer.from(payload);
  const size = frame.readUInt32BE(0);
  assert.equal(size, frame.byteLength - 4);
  return decode(frame.subarray(4));
}

function withFakeWebSocket(callback) {
  const original = global.WebSocket;
  FakeWebSocket.instances = [];
  global.WebSocket = FakeWebSocket;
  try {
    callback();
  } finally {
    global.WebSocket = original;
  }
}

async function withAsyncFakeWebSocket(callback) {
  const original = global.WebSocket;
  FakeWebSocket.instances = [];
  global.WebSocket = FakeWebSocket;
  try {
    await callback();
  } finally {
    global.WebSocket = original;
  }
}

async function withAsyncFakeWebTransport(callback) {
  const original = global.WebTransport;
  FakeWebTransport.instances = [];
  global.WebTransport = FakeWebTransport;
  try {
    await callback();
  } finally {
    global.WebTransport = original;
  }
}

function acknowledge(ws) {
  ws.dispatch("open");
  ws.dispatch("message", { data: encode({ ack: {} }) });
  return ws;
}

async function firstFakeWebSocket(attempts = 10) {
  if (FakeWebSocket.instances[0]) return FakeWebSocket.instances[0];
  if (attempts === 0) throw new Error("WebSocket was not created.");
  await Promise.resolve();
  return firstFakeWebSocket(attempts - 1);
}

async function fakeWebSocketSent(ws, index) {
  return ws.waitForSent(index);
}

async function firstFakeWebTransport(attempts = 10) {
  if (FakeWebTransport.instances[0]) return FakeWebTransport.instances[0];
  if (attempts === 0) throw new Error("WebTransport was not created.");
  await Promise.resolve();
  return firstFakeWebTransport(attempts - 1);
}

async function webTransportFrame(stream, index) {
  return stream.waitForSent(index);
}

function connect(client) {
  client.connect();
  return acknowledge(FakeWebSocket.instances[0]);
}

async function flushAsyncHandlers() {
  await new Promise((resolve) => setImmediate(resolve));
}

async function withTimeout(promise, message, timeout = 5000) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), timeout);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function collectAsync(iterator, entries = []) {
  const result = await iterator.next();
  return result.done
    ? entries
    : collectAsync(iterator, [...entries, result.value]);
}

async function readStreamText(stream) {
  const reader = stream.getReader();
  const chunks = await readStreamChunks(reader);
  reader.releaseLock();
  return Buffer.concat(chunks).toString();
}

async function readStreamChunks(reader, chunks = []) {
  const result = await reader.read();
  return result.done
    ? chunks
    : readStreamChunks(reader, [...chunks, result.value]);
}

function textStream(value) {
  return new ReadableStream({
    start: (controller) => {
      controller.enqueue(new TextEncoder().encode(value));
      controller.close();
    },
  });
}

function b64(value) {
  return new Uint8Array(Buffer.from(value, "base64"));
}

function b64url(value) {
  return Buffer.from(value).toString("base64url");
}

test("WebTTY protobuf runtime exposes Reader.tag", () => {
  const minimal = require("protobufjs/minimal.js");
  assert.equal(typeof minimal.Reader.prototype.tag, "function");
});

test("WebTTY auth proof transcript hashes match Go vectors", async () => {
  const encoder = new TextEncoder();
  const commandConfigHash = await hashWebTTYConfig({
    cmdArgs: ["sh", "-lc", "whoami"],
    options: {
      allocateTty: false,
      interactive: false,
      sendHeartbeat: true,
    },
  });
  const sessionKeyGrantHash = await hashWebTTYSessionKeyGrant({
    keyEnvelopeSuite: 1,
    payloadKeyId: encoder.encode("payload-key-id"),
    payloadSuite: 1,
  });
  const serverHash = await hashWebTTYServerProofTranscript({
    authRequirement: "client-proof",
    keyEnvelopeSuites: ["hpke-x25519-hkdf-sha256-aes-256-gcm"],
    payloadSuites: ["aes-256-gcm"],
    projectId: "project-1",
    protocolVersion: "webtty-1",
    serverEncryptionKeyId: encoder.encode("server-encryption-key-id"),
    serverId: "server-1",
    serverNonce: encoder.encode("nonce-1"),
    serverSigningKeyId: encoder.encode("server-signing-key-id"),
    sessionId: "session-1",
    signatureSuites: ["ecdsa-p256-sha256"],
    transport: "websocket",
    workspaceId: "workspace-1",
  });
  const clientHash = await hashWebTTYClientProofTranscript({
    authRequirement: "client-proof",
    clientPrincipalId: "user-1",
    clientSigningKeyId: encoder.encode("client-signing-key-id"),
    commandConfigHash,
    expiresAt: "2026-06-12T10:01:00Z",
    issuedAt: "2026-06-12T10:00:00Z",
    keyEnvelopeSuite: "hpke-x25519-hkdf-sha256-aes-256-gcm",
    payloadSuite: "aes-256-gcm",
    projectId: "project-1",
    protocolVersion: "webtty-1",
    serverEncryptionKeyId: encoder.encode("server-encryption-key-id"),
    serverId: "server-1",
    serverNonce: encoder.encode("nonce-1"),
    serverSigningKeyId: encoder.encode("server-signing-key-id"),
    sessionId: "session-1",
    sessionKeyGrantHash,
    transport: "websocket",
    workspaceId: "workspace-1",
  });
  assert.equal(
    b64url(serverHash),
    "uDy-1Y7s7aOa1dCrk9dQ0c3bA6mZWyO7_qZycuOPgT0",
  );
  assert.equal(
    b64url(clientHash),
    "KENVbyGFj-d6U1ePniz0ZngXjadyEZJ0IWK2IOODG8Y",
  );
});

test("WebTTY client proof transcript hashes bind trusted device credentials", async () => {
  const encoder = new TextEncoder();
  const clientHash = await hashWebTTYClientProofTranscript({
    authRequirement: "client-proof",
    clientCredentialHash: encoder
      .encode("client-credential-hash-32-bytes!")
      .slice(0, 32),
    clientPrincipalId: "client-1",
    clientSigningKeyId: encoder.encode("client-signing-key-id"),
    commandConfigHash: encoder
      .encode("command-config-hash-32-bytes")
      .slice(0, 32),
    expiresAt: "2026-06-21T10:05:00Z",
    issuedAt: "2026-06-21T10:00:00Z",
    keyEnvelopeSuite: "hpke-x25519-hkdf-sha256-aes-256-gcm",
    payloadSuite: "aes-256-gcm",
    projectId: "project-1",
    protocolVersion: "webtty-1",
    serverEncryptionKeyId: encoder.encode("server-encryption-key-id"),
    serverId: "server-1",
    serverNonce: encoder.encode("server-nonce"),
    serverSigningKeyId: encoder.encode("server-signing-key-id"),
    sessionId: "session-1",
    sessionKeyGrantHash: encoder
      .encode("session-key-grant-hash-32-bytes")
      .slice(0, 32),
    transport: "websocket",
    workspaceId: "workspace-1",
  });
  assert.equal(
    b64url(clientHash),
    "qdSkULN-2y4xM7pwCKgBv4egOe600vpSOd-JxGpzFeA",
  );
});

test("WebTTY auth proof transcript hashes are bound to endpoint identity", async () => {
  const encoder = new TextEncoder();
  const base = {
    authRequirement: "client-proof",
    keyEnvelopeSuites: ["hpke-x25519-hkdf-sha256-aes-256-gcm"],
    payloadSuites: ["aes-256-gcm"],
    projectId: "project-1",
    protocolVersion: "webtty-1",
    serverEncryptionKeyId: encoder.encode("server-encryption-key-id"),
    serverId: "server-1",
    serverNonce: encoder.encode("nonce-1"),
    serverSigningKeyId: encoder.encode("server-signing-key-id"),
    sessionId: "session-1",
    signatureSuites: ["ecdsa-p256-sha256"],
    transport: "websocket",
    workspaceId: "workspace-1",
  };
  const original = await hashWebTTYServerProofTranscript(base);
  const changed = await hashWebTTYServerProofTranscript({
    ...base,
    serverId: "server-2",
  });
  assert.notEqual(b64url(original), b64url(changed));
});

test("WebTTY auth proof signs and verifies client transcripts", async () => {
  const encoder = new TextEncoder();
  const identity = await generateWebTTYSigningIdentity();
  const transcript = {
    authRequirement: "client-proof",
    clientPrincipalId: "user-1",
    clientSigningKeyId: identity.keyId,
    commandConfigHash: encoder.encode("command-config-hash"),
    expiresAt: "2026-06-12T10:01:00Z",
    issuedAt: "2026-06-12T10:00:00Z",
    keyEnvelopeSuite: "hpke-x25519-hkdf-sha256-aes-256-gcm",
    payloadSuite: "aes-256-gcm",
    projectId: "project-1",
    protocolVersion: "webtty-1",
    serverEncryptionKeyId: encoder.encode("server-encryption-key-id"),
    serverId: "server-1",
    serverNonce: encoder.encode("nonce-1"),
    serverSigningKeyId: encoder.encode("server-signing-key-id"),
    sessionId: "session-1",
    sessionKeyGrantHash: encoder.encode("session-key-grant-hash"),
    transport: "websocket",
    workspaceId: "workspace-1",
  };
  const proof = await signWebTTYClientProofTranscript(
    identity.privateKey,
    transcript,
  );
  assert.equal(proof.transcriptHash.byteLength, 32);
  assert.equal(
    await verifyWebTTYClientProofTranscript(
      identity.publicKey,
      transcript,
      proof.signature,
    ),
    true,
  );
  assert.equal(
    await verifyWebTTYClientProofTranscript(
      identity.publicKey,
      { ...transcript, clientPrincipalId: "other" },
      proof.signature,
    ),
    false,
  );
});

test("WebTTY client proof verification is bound to every security target field", async () => {
  const encoder = new TextEncoder();
  const identity = await generateWebTTYSigningIdentity();
  const clientCredential = encoder.encode("workspace-device-credential");
  const transcript = {
    authRequirement: "client-proof",
    clientCredentialHash: await hashWebTTYClientCredential(clientCredential),
    clientPrincipalId: "user-1",
    clientSigningKeyId: identity.keyId,
    commandConfigHash: encoder.encode("command-config-hash"),
    expiresAt: "2026-06-12T10:01:00Z",
    issuedAt: "2026-06-12T10:00:00Z",
    keyEnvelopeSuite: "hpke-x25519-hkdf-sha256-aes-256-gcm",
    payloadSuite: "aes-256-gcm",
    projectId: "project-1",
    protocolVersion: "webtty-1",
    serverEncryptionKeyId: encoder.encode("server-encryption-key-id"),
    serverId: "server-1",
    serverNonce: encoder.encode("nonce-1"),
    serverSigningKeyId: encoder.encode("server-signing-key-id"),
    sessionId: "session-1",
    sessionKeyGrantHash: encoder.encode("session-key-grant-hash"),
    transport: "websocket",
    workspaceId: "workspace-1",
  };
  const proof = await signWebTTYClientProofTranscript(
    identity.privateKey,
    transcript,
  );
  const mutations = [
    ["authRequirement", { ...transcript, authRequirement: "none" }],
    [
      "clientCredentialHash",
      {
        ...transcript,
        clientCredentialHash: await hashWebTTYClientCredential(
          encoder.encode("other-credential"),
        ),
      },
    ],
    ["clientPrincipalId", { ...transcript, clientPrincipalId: "user-2" }],
    [
      "clientSigningKeyId",
      {
        ...transcript,
        clientSigningKeyId: encoder.encode("other-client-signing-key-id"),
      },
    ],
    [
      "commandConfigHash",
      { ...transcript, commandConfigHash: encoder.encode("other-command") },
    ],
    ["expiresAt", { ...transcript, expiresAt: "2026-06-12T10:02:00Z" }],
    ["issuedAt", { ...transcript, issuedAt: "2026-06-12T10:00:01Z" }],
    ["projectId", { ...transcript, projectId: "project-2" }],
    [
      "serverEncryptionKeyId",
      {
        ...transcript,
        serverEncryptionKeyId: encoder.encode("other-server-encryption-key"),
      },
    ],
    ["serverId", { ...transcript, serverId: "server-2" }],
    ["serverNonce", { ...transcript, serverNonce: encoder.encode("nonce-2") }],
    [
      "serverSigningKeyId",
      {
        ...transcript,
        serverSigningKeyId: encoder.encode("other-server-signing-key"),
      },
    ],
    ["sessionId", { ...transcript, sessionId: "session-2" }],
    [
      "sessionKeyGrantHash",
      {
        ...transcript,
        sessionKeyGrantHash: encoder.encode("other-session-key-grant"),
      },
    ],
    ["transport", { ...transcript, transport: "webtransport" }],
    ["workspaceId", { ...transcript, workspaceId: "workspace-2" }],
  ];
  for (const [field, mutated] of mutations) {
    assert.equal(
      await verifyWebTTYClientProofTranscript(
        identity.publicKey,
        mutated,
        proof.signature,
      ),
      false,
      `client proof accepted mutated ${field}`,
    );
  }
});

test("WebTTY auth proof signs with a non-extractable CryptoKey", async () => {
  const encoder = new TextEncoder();
  const keyPair = await crypto.webcrypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign", "verify"],
  );
  const publicKey = new Uint8Array(
    await crypto.webcrypto.subtle.exportKey("spki", keyPair.publicKey),
  );
  const transcript = {
    authRequirement: "client-proof",
    clientPrincipalId: "user-1",
    clientSigningKeyId: encoder.encode("client-signing-key-id"),
    commandConfigHash: encoder.encode("command-config-hash"),
    expiresAt: "2026-06-12T10:01:00Z",
    issuedAt: "2026-06-12T10:00:00Z",
    keyEnvelopeSuite: "hpke-x25519-hkdf-sha256-aes-256-gcm",
    payloadSuite: "aes-256-gcm",
    projectId: "project-1",
    protocolVersion: "webtty-1",
    serverEncryptionKeyId: encoder.encode("server-encryption-key-id"),
    serverId: "server-1",
    serverNonce: encoder.encode("nonce-1"),
    serverSigningKeyId: encoder.encode("server-signing-key-id"),
    sessionId: "session-1",
    sessionKeyGrantHash: encoder.encode("session-key-grant-hash"),
    transport: "websocket",
    workspaceId: "workspace-1",
  };
  const proof = await signWebTTYClientProofTranscript(
    keyPair.privateKey,
    transcript,
  );
  assert.equal(proof.transcriptHash.byteLength, 32);
  assert.equal(
    await verifyWebTTYClientProofTranscript(
      publicKey,
      transcript,
      proof.signature,
    ),
    true,
  );
});

test("WebTTY auth proof verifies DER signatures over canonical transcripts", async () => {
  const encoder = new TextEncoder();
  const { privateKey, publicKey } = crypto.generateKeyPairSync("ec", {
    namedCurve: "prime256v1",
  });
  const publicKeyDER = publicKey.export({ format: "der", type: "spki" });
  const transcript = {
    authRequirement: "client-proof",
    clientPrincipalId: "user-1",
    clientSigningKeyId: encoder.encode("client-signing-key-id"),
    commandConfigHash: encoder.encode("command-config-hash"),
    expiresAt: "2026-06-12T10:01:00Z",
    issuedAt: "2026-06-12T10:00:00Z",
    keyEnvelopeSuite: "hpke-x25519-hkdf-sha256-aes-256-gcm",
    payloadSuite: "aes-256-gcm",
    projectId: "project-1",
    protocolVersion: "webtty-1",
    serverEncryptionKeyId: encoder.encode("server-encryption-key-id"),
    serverId: "server-1",
    serverNonce: encoder.encode("nonce-1"),
    serverSigningKeyId: encoder.encode("server-signing-key-id"),
    sessionId: "session-1",
    sessionKeyGrantHash: encoder.encode("session-key-grant-hash"),
    transport: "websocket",
    workspaceId: "workspace-1",
  };
  const signature = crypto.sign(
    "sha256",
    Buffer.from(webTTYClientProofTranscriptBytes(transcript)),
    { dsaEncoding: "der", key: privateKey },
  );
  assert.equal(
    await verifyWebTTYClientProofTranscript(
      new Uint8Array(publicKeyDER),
      transcript,
      new Uint8Array(signature),
    ),
    true,
  );
  assert.equal(
    await verifyWebTTYClientProofTranscript(
      new Uint8Array(publicKeyDER),
      { ...transcript, clientPrincipalId: "other" },
      new Uint8Array(signature),
    ),
    false,
  );
});

test("WebTTY auth proof verifies Go-style server proof signatures", async () => {
  const encoder = new TextEncoder();
  const { privateKey, publicKey } = crypto.generateKeyPairSync("ec", {
    namedCurve: "prime256v1",
  });
  const publicKeyDER = publicKey.export({ format: "der", type: "spki" });
  const transcript = {
    authRequirement: "client-proof",
    keyEnvelopeSuites: ["hpke-x25519-hkdf-sha256-aes-256-gcm"],
    payloadSuites: ["aes-256-gcm"],
    projectId: "project-1",
    protocolVersion: "webtty-1",
    serverEncryptionKeyId: encoder.encode("server-encryption-key-id"),
    serverId: "server-1",
    serverNonce: encoder.encode("nonce-1"),
    serverSigningKeyId: encoder.encode("server-signing-key-id"),
    sessionId: "session-1",
    signatureSuites: ["ecdsa-p256-sha256"],
    transport: "websocket",
    workspaceId: "workspace-1",
  };
  const signature = crypto.sign(
    "sha256",
    Buffer.from(webTTYServerProofTranscriptBytes(transcript)),
    { dsaEncoding: "der", key: privateKey },
  );
  assert.equal(
    await verifyWebTTYServerProofTranscript(
      new Uint8Array(publicKeyDER),
      transcript,
      new Uint8Array(signature),
    ),
    true,
  );
  assert.equal(
    await verifyWebTTYServerProofTranscript(
      new Uint8Array(publicKeyDER),
      { ...transcript, serverId: "other" },
      new Uint8Array(signature),
    ),
    false,
  );
});

test("WebTTY server proof verification is bound to every advertised security field", async () => {
  const encoder = new TextEncoder();
  const { privateKey, publicKey } = crypto.generateKeyPairSync("ec", {
    namedCurve: "prime256v1",
  });
  const publicKeyDER = publicKey.export({ format: "der", type: "spki" });
  const transcript = {
    authRequirement: "client-proof",
    keyEnvelopeSuites: ["hpke-x25519-hkdf-sha256-aes-256-gcm"],
    payloadSuites: ["aes-256-gcm"],
    projectId: "project-1",
    protocolVersion: "webtty-1",
    serverEncryptionKeyId: encoder.encode("server-encryption-key-id"),
    serverId: "server-1",
    serverNonce: encoder.encode("nonce-1"),
    serverSigningKeyId: encoder.encode("server-signing-key-id"),
    sessionId: "session-1",
    signatureSuites: ["ecdsa-p256-sha256"],
    transport: "websocket",
    workspaceId: "workspace-1",
  };
  const signature = crypto.sign(
    "sha256",
    Buffer.from(webTTYServerProofTranscriptBytes(transcript)),
    { dsaEncoding: "der", key: privateKey },
  );
  const mutations = [
    ["authRequirement", { ...transcript, authRequirement: "none" }],
    [
      "keyEnvelopeSuites",
      {
        ...transcript,
        keyEnvelopeSuites: ["hpke-x25519-hkdf-sha256-chacha20-poly1305"],
      },
    ],
    ["payloadSuites", { ...transcript, payloadSuites: ["chacha20-poly1305"] }],
    ["projectId", { ...transcript, projectId: "project-2" }],
    [
      "serverEncryptionKeyId",
      {
        ...transcript,
        serverEncryptionKeyId: encoder.encode("other-server-encryption-key"),
      },
    ],
    ["serverId", { ...transcript, serverId: "server-2" }],
    ["serverNonce", { ...transcript, serverNonce: encoder.encode("nonce-2") }],
    [
      "serverSigningKeyId",
      {
        ...transcript,
        serverSigningKeyId: encoder.encode("other-server-signing-key"),
      },
    ],
    ["sessionId", { ...transcript, sessionId: "session-2" }],
    ["signatureSuites", { ...transcript, signatureSuites: [] }],
    ["transport", { ...transcript, transport: "webtransport" }],
    ["workspaceId", { ...transcript, workspaceId: "workspace-2" }],
  ];
  for (const [field, mutated] of mutations) {
    assert.equal(
      await verifyWebTTYServerProofTranscript(
        new Uint8Array(publicKeyDER),
        mutated,
        new Uint8Array(signature),
      ),
      false,
      `server proof accepted mutated ${field}`,
    );
  }
});

function writeKnownServerKeysFile(home, identity) {
  const filePath = path.join(home, ".rstream", "webtty", "known_servers.json");
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(
    filePath,
    `${JSON.stringify(
      {
        version: 1,
        crypto_suite: "webtty-e2e-x25519-hpke-aes-256-gcm-v1",
        known_servers: [
          {
            name: "runtime",
            key_id: encodeWebTTYE2EKeyMaterial(identity.keyId),
            public_key: encodeWebTTYE2EKeyMaterial(identity.publicKey),
          },
        ],
      },
      null,
      2,
    )}\n`,
  );
  return filePath;
}

test("WebTTY opens a protobuf session and sends interactive client messages", () => {
  withFakeWebSocket(() => {
    const connected = [];
    const client = new WebTTY(
      { sendHeartbeat: false, url: "wss://terminal.example.test/session" },
      {
        cmdArgs: ["bash", "-lc", "id"],
        envVars: [{ key: "TERM", value: "xterm-256color" }],
        username: "alice",
        workdir: "/srv/app",
      },
      { onConnect: () => connected.push(true) },
    );
    const ws = connect(client);
    assert.equal(ws.url, "wss://terminal.example.test/session");
    assert.equal(ws.binaryType, "arraybuffer");
    const open = decode(ws.sent[0]);
    assert.deepEqual(open.open.config.cmdArgs, ["bash", "-lc", "id"]);
    assert.deepEqual(
      open.open.config.envVars.map((entry) => entry.toJSON()),
      [{ key: "TERM", value: "xterm-256color" }],
    );
    assert.equal(open.open.config.options.interactive, true);
    assert.equal(open.open.config.options.allocateTty, true);
    assert.equal(open.open.config.options.sendHeartbeat, false);
    assert.equal(open.open.config.username.name, "alice");
    assert.equal(open.open.config.workdir.value, "/srv/app");
    assert.deepEqual(connected, [true]);
    client.writeStdin(new Uint8Array([65, 66]));
    assert.deepEqual(Array.from(decode(ws.sent[1]).data.data), [65, 66]);
    client.closeStdin();
    assert.ok(decode(ws.sent[2]).data.eos);
    client.resize(24, 80, 800, 600);
    assert.deepEqual(decode(ws.sent[3]).parameter.terminalSize.toJSON(), {
      col: 80,
      row: 24,
      xpixel: 800,
      ypixel: 600,
    });
  });
});

test("WebTTY rejects non-binary WebSocket payloads with an explicit error", async () => {
  await withAsyncFakeWebSocket(async () => {
    const errors = [];
    const client = new WebTTY(
      { sendHeartbeat: false, url: "wss://terminal.example.test/session" },
      undefined,
      { onError: (message) => errors.push(message) },
    );
    client.connect();
    const ws = await firstFakeWebSocket();
    ws.dispatch("open");
    ws.dispatch("message", { data: { unexpected: "object" } });
    await ws.waitForClose();
    assert.equal(errors.length, 1);
    assert.match(errors[0], /Unsupported WebTTY message payload type/);
    assert.equal(ws.closeCalls, 1);
  });
});

test("WebTTY opens a WebTransport session with length-prefixed frames", async () => {
  await withAsyncFakeWebTransport(async () => {
    const connected = [];
    const client = new WebTTY(
      {
        sendHeartbeat: false,
        transport: "webtransport",
        url: "https://terminal.example.test/session",
        webTransportOptions: {
          serverCertificateHashes: [
            { algorithm: "sha-256", value: new Uint8Array([1, 2, 3]) },
          ],
        },
      },
      {
        cmdArgs: ["bash", "-lc", "id"],
        interactive: true,
      },
      { onConnect: () => connected.push(true) },
    );
    client.connect();
    const transport = await firstFakeWebTransport();
    assert.equal(transport.url, "https://terminal.example.test/session");
    assert.deepEqual(transport.options, {
      serverCertificateHashes: [
        { algorithm: "sha-256", value: new Uint8Array([1, 2, 3]) },
      ],
    });
    const open = decodeFrame(await webTransportFrame(transport.stream, 0));
    assert.deepEqual(open.open.config.cmdArgs, ["bash", "-lc", "id"]);
    assert.equal(open.open.config.options.interactive, true);
    transport.stream.dispatch(encode({ ack: {} }));
    await flushAsyncHandlers();
    assert.deepEqual(connected, [true]);
    client.writeStdin(new Uint8Array([65, 66]));
    const stdin = decodeFrame(await webTransportFrame(transport.stream, 1));
    assert.deepEqual(Array.from(stdin.data.data), [65, 66]);
  });
});

test("WebTTY keeps WebSocket as the default transport for HTTP URLs", () => {
  withFakeWebSocket(() => {
    const client = new WebTTY({
      sendHeartbeat: false,
      url: "https://terminal.example.test/session",
    });
    const ws = connect(client);
    assert.equal(ws.url, "wss://terminal.example.test/session");
    assert.equal(FakeWebSocket.instances.length, 1);
  });
});

test("WebTTY normalizes HTTP WebSocket URLs and rejects unsupported schemes", () => {
  withFakeWebSocket(() => {
    const httpClient = new WebTTY({
      sendHeartbeat: false,
      url: "http://terminal.example.test/session",
    });
    assert.equal(connect(httpClient).url, "ws://terminal.example.test/session");
    const objectClient = new WebTTY({
      sendHeartbeat: false,
      url: new URL("https://terminal.example.test/object"),
    });
    objectClient.connect();
    assert.equal(
      acknowledge(FakeWebSocket.instances[1]).url,
      "wss://terminal.example.test/object",
    );
    const invalid = new WebTTY({
      sendHeartbeat: false,
      url: "ftp://terminal.example.test/session",
    });
    assert.throws(() => invalid.connect(), /Unsupported WebSocket WebTTY URL/);
  });
});

test("WebTTY advertises custom payload crypto and sends encrypted stdin payloads", () => {
  withFakeWebSocket(() => {
    const client = new WebTTY(
      { sendHeartbeat: false, url: "wss://terminal.example.test/session" },
      {
        payloadCrypto: {
          encryptStdin: (chunk) => ({
            ciphertext: new Uint8Array([...chunk].map((byte) => byte + 1)),
            payloadCrypto: {
              aadContext: new Uint8Array([8]),
              nonce: new Uint8Array([11]),
              payloadKeyId: new Uint8Array([10]),
              payloadSuite: "aes-256-gcm",
            },
            plaintextLength: chunk.byteLength,
          }),
        },
      },
    );
    const ws = connect(client);
    const open = decode(ws.sent[0]);
    assert.deepEqual(open.open.capabilities, [1]);
    assert.equal(open.open.sessionKeyGrant, null);
    client.writeStdin(new Uint8Array([65, 66]));
    const encrypted = decode(ws.sent[1]).data.encryptedData;
    assert.deepEqual(Array.from(encrypted.ciphertext), [66, 67]);
    assert.equal(encrypted.plaintextLength, 2);
    assert.equal(encrypted.payloadCrypto.payloadSuite, 1);
    assert.deepEqual(Array.from(encrypted.payloadCrypto.payloadKeyId), [10]);
    assert.deepEqual(Array.from(encrypted.payloadCrypto.nonce), [11]);
    assert.deepEqual(Array.from(encrypted.payloadCrypto.aadContext), [8]);
  });
});

test("WebTTY E2E payload crypto encrypts and decrypts stream payloads", async () => {
  const identity = await generateWebTTYE2EIdentity();
  const clientCrypto = await createWebTTYE2EClientPayloadCrypto({
    keyContext: new TextEncoder().encode("test/session"),
    recipients: [{ keyId: identity.keyId, publicKey: identity.publicKey }],
  });
  const serverCrypto = await createWebTTYE2EServerPayloadCrypto(
    clientCrypto.sessionKeyGrant,
    identity,
  );
  assert.deepEqual(clientCrypto.cryptoInfo, {
    keyAgreement: "HPKE X25519",
    keyDerivation: "HKDF-SHA256",
    keyEncryption: "AES-256-GCM",
    keyEnvelopeSuite: "hpke-x25519-hkdf-sha256-aes-256-gcm",
    mode: "end-to-end",
    payloadCipher: "AES-256-GCM",
    payloadKeyId: clientCrypto.sessionKeyGrant.payloadKeyId,
    payloadNonceBits: 96,
    payloadSuite: "aes-256-gcm",
    payloadTagBits: 128,
  });
  assert.deepEqual(serverCrypto.cryptoInfo, clientCrypto.cryptoInfo);
  const plaintext = new TextEncoder().encode("typed");
  const stdin = await clientCrypto.encryptStdin(plaintext);
  assert.notDeepEqual(Array.from(stdin.ciphertext), Array.from(plaintext));
  assert.equal(stdin.payloadCrypto.payloadSuite, "aes-256-gcm");
  assert.equal(stdin.payloadCrypto.nonce.byteLength, 12);
  assert.deepEqual(
    Array.from(await serverCrypto.decryptStdin(stdin)),
    Array.from(plaintext),
  );
  const stdout = await serverCrypto.encryptStdout(
    new TextEncoder().encode("output"),
  );
  await assert.rejects(() => clientCrypto.decryptStderr(stdout));
  await assert.rejects(
    () =>
      clientCrypto.decryptStdout({
        ...stdout,
        payloadCrypto: {
          ...stdout.payloadCrypto,
          payloadSuite: "chacha20-poly1305",
        },
      }),
    /payload suite/,
  );
  assert.equal(
    new TextDecoder().decode(await clientCrypto.decryptStdout(stdout)),
    "output",
  );
});

test("WebTTY hybrid envelopes bind the endpoint suite, recipients and context", async () => {
  const suite = webtty.webTTYHybridKeyEnvelopeSuite;
  const id = await generateWebTTYE2EIdentity(suite);
  assert.equal(id.publicKey.length, 1216);
  assert.equal(id.privateKey.length, 32);
  const recipient = { publicKey: id.publicKey };
  const client = await createWebTTYE2EClientPayloadCrypto({
    recipients: [recipient],
  });
  const grant = client.sessionKeyGrant;
  assert.equal(client.cryptoInfo.keyAgreement, "HPKE X-Wing");
  assert.equal(grant.keyEnvelopeSuite, suite);
  assert.equal(grant.keyEnvelopes.length, 1);
  const [envelope] = grant.keyEnvelopes;
  assert.equal(envelope.encapsulatedKey.length, 1120);
  const server = await createWebTTYE2EServerPayloadCrypto(grant, id);
  const plaintext = new TextEncoder().encode("hybrid");
  assert.deepEqual(
    await client.decryptStdout(await server.encryptStdout(plaintext)),
    plaintext,
  );
  const classic = await generateWebTTYE2EIdentity();
  await assert.rejects(
    createWebTTYE2EClientPayloadCrypto({
      recipients: [recipient, { publicKey: classic.publicKey }],
    }),
  );
  const corrupted = envelope.encapsulatedKey.slice();
  corrupted[0] ^= 1;
  for (const change of [
    { keyEnvelopeSuite: "unknown" },
    { keyEnvelopeSuite: "hpke-x25519-hkdf-sha256-aes-256-gcm" },
    { payloadSuite: "aes-256-gcm-random-nonce" },
    { keyContext: new Uint8Array([1]) },
    { keyEnvelopes: [{ ...envelope, encapsulatedKey: corrupted }] },
    {
      keyEnvelopes: [{ ...envelope, encapsulatedKey: corrupted.slice(0, 32) }],
    },
  ]) {
    await assert.rejects(
      createWebTTYE2EServerPayloadCrypto({ ...grant, ...change }, id),
    );
  }
  await assert.rejects(
    createWebTTYE2EServerPayloadCrypto(grant, {
      ...id,
      publicKey: classic.publicKey,
    }),
  );
});

test("WebTTY checks hybrid trust file markers and scopes mixed stores", async (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "webtty-hybrid-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const hybrid = await generateWebTTYE2EIdentity(webtty.webTTYHybridKeyEnvelopeSuite);
  const classic = await generateWebTTYE2EIdentity();
  const file = writeKnownServerKeysFile(home, hybrid);
  const options = { env: { HOME: home }, target: "runtime", required: true };
  await assert.rejects(createWebTTYE2EClientPayloadCryptoFromLocalTrust(options), /file crypto suite/);
  const doc = JSON.parse(fs.readFileSync(file, "utf8"));
  doc.crypto_suite = "webtty-e2e-xwing-hpke-aes-256-gcm-v1";
  fs.writeFileSync(file, JSON.stringify(doc));
  const result = await createWebTTYE2EClientPayloadCryptoFromLocalTrust(options);
  assert.equal(result.cryptoInfo.keyAgreement, "HPKE X-Wing");
  doc.crypto_suite = "webtty-e2e-mixed-v1";
  doc.known_servers.push({
    name: "other",
    key_id: encodeWebTTYE2EKeyMaterial(classic.keyId),
    public_key: encodeWebTTYE2EKeyMaterial(classic.publicKey),
  });
  fs.writeFileSync(file, JSON.stringify(doc));
  const scoped = await createWebTTYE2EClientPayloadCryptoFromLocalTrust(options);
  assert.equal(scoped.sessionKeyGrant.keyEnvelopes.length, 1);
  assert.equal(scoped.cryptoInfo.keyAgreement, "HPKE X-Wing");
  await assert.rejects(createWebTTYE2EClientPayloadCryptoFromLocalTrust({ env: { HOME: home }, required: true }));
});

test("WebTTY replays Go X-Wing stdin from recorded grant metadata", async () => {
  const v = require("./fixtures/xwing-go.json");
  const decode = (value) => new Uint8Array(Buffer.from(value, "base64"));
  const publicKey = decode(v.public);
  const keyId = await webtty.webTTYE2EKeyID(publicKey);
  const keyContext = new TextEncoder().encode("webtty/test");
  const crypto = await createWebTTYE2EReplayPayloadCryptoFromKeyGrant(
    {
      crypto: {
        key_context_raw: Buffer.from(keyContext).toString("base64"),
        key_envelope_suite: webtty.webTTYHybridKeyEnvelopeSuite,
        key_envelopes: [
          {
            recipient_key_id: encodeWebTTYE2EKeyMaterial(keyId),
            encapsulated_key: v.enc,
            wrapped_key: v.wrapped,
          },
        ],
        payload_key_id: v.id,
        payload_suite: "aes-256-gcm",
      },
    },
    { publicKey, privateKey: new Uint8Array(32) },
  );
  const plaintext = await crypto.decryptStdin({
    ciphertext: decode(v.ciphertext),
    plaintextLength: 5,
    payloadCrypto: {
      payloadSuite: "aes-256-gcm",
      payloadKeyId: decode(v.id),
      nonce: decode(v.nonce),
      aadContext: keyContext,
    },
  });
  assert.equal(new TextDecoder().decode(plaintext), "xwing");
});

test("WebTTY FIPS-compatible E2E suite uses P-256 and internally generated AES-GCM nonces", async () => {
  const keyEnvelopeSuite = "p256-hkdf-sha256-aes-256-gcm-random-nonce";
  const identity = await generateWebTTYE2EIdentity(keyEnvelopeSuite);
  assert.equal(identity.keyEnvelopeSuite, keyEnvelopeSuite);
  assert.equal(identity.publicKey.byteLength, 65);
  assert.equal(identity.publicKey[0], 4);
  const clientCrypto = await createWebTTYE2EClientPayloadCrypto({
    keyContext: new TextEncoder().encode("test/fips-compatible/session"),
    recipients: [
      {
        keyEnvelopeSuite,
        keyId: identity.keyId,
        publicKey: identity.publicKey,
      },
    ],
  });
  assert.equal(clientCrypto.sessionKeyGrant.keyEnvelopeSuite, keyEnvelopeSuite);
  assert.equal(
    clientCrypto.sessionKeyGrant.payloadSuite,
    "aes-256-gcm-random-nonce",
  );
  assert.equal(
    clientCrypto.sessionKeyGrant.keyEnvelopes[0].encapsulatedKey.byteLength,
    65,
  );
  const serverCrypto = await createWebTTYE2EServerPayloadCrypto(
    clientCrypto.sessionKeyGrant,
    identity,
  );
  assert.equal(clientCrypto.cryptoInfo.keyAgreement, "ECDH P-256");
  const plaintext = new TextEncoder().encode("fips-compatible");
  const stdin = await clientCrypto.encryptStdin(plaintext);
  assert.equal(stdin.payloadCrypto.payloadSuite, "aes-256-gcm-random-nonce");
  assert.equal(stdin.payloadCrypto.nonce.byteLength, 0);
  assert.equal(stdin.ciphertext.byteLength, plaintext.byteLength + 28);
  assert.equal(
    new TextDecoder().decode(await serverCrypto.decryptStdin(stdin)),
    "fips-compatible",
  );
  const stdout = await serverCrypto.encryptStdout(
    new TextEncoder().encode("server-output"),
  );
  assert.equal(stdout.payloadCrypto.nonce.byteLength, 0);
  assert.equal(
    new TextDecoder().decode(await clientCrypto.decryptStdout(stdout)),
    "server-output",
  );
  await assert.rejects(
    () =>
      createWebTTYE2EClientPayloadCrypto({
        keyEnvelopeSuite,
        payloadSuite: "aes-256-gcm",
        recipients: [{ publicKey: identity.publicKey }],
      }),
    /suite pair/,
  );
});

test("WebTTY E2E payload crypto accepts base64url key material", async () => {
  const identity = await generateWebTTYE2EIdentity();
  const encodedIdentity = {
    keyId: b64url(identity.keyId),
    privateKey: b64url(identity.privateKey),
    publicKey: b64url(identity.publicKey),
  };
  const payloadKey = new Uint8Array(32).fill(7);
  const payloadKeyId = new Uint8Array(16).fill(8);
  const clientCrypto = await createWebTTYE2EClientPayloadCrypto({
    keyContext: "workspace/session",
    payloadKey: b64url(payloadKey),
    payloadKeyId: b64url(payloadKeyId),
    recipients: [
      { keyId: encodedIdentity.keyId, publicKey: encodedIdentity.publicKey },
    ],
  });
  assert.equal(
    new TextDecoder().decode(clientCrypto.sessionKeyGrant.keyContext),
    "workspace/session",
  );
  assert.deepEqual(
    Array.from(clientCrypto.sessionKeyGrant.payloadKeyId),
    Array.from(payloadKeyId),
  );
  const serverCrypto = await createWebTTYE2EServerPayloadCrypto(
    clientCrypto.sessionKeyGrant,
    encodedIdentity,
  );
  const encrypted = await clientCrypto.encryptStdin(
    new TextEncoder().encode("base64url"),
  );
  assert.equal(
    new TextDecoder().decode(await serverCrypto.decryptStdin(encrypted)),
    "base64url",
  );
});

test("WebTTY E2E payload crypto builds typed recipient key context", async () => {
  const identity = await generateWebTTYE2EIdentity();
  const clientCrypto = await createWebTTYE2EClientPayloadCrypto({
    recipients: [
      {
        id: "keyset-1",
        keyId: identity.keyId,
        kind: "workspace_keyset",
        publicKey: identity.publicKey,
      },
    ],
  });
  const keyContext = JSON.parse(
    new TextDecoder().decode(clientCrypto.sessionKeyGrant.keyContext),
  );
  assert.deepEqual(keyContext, {
    v: 1,
    type: "rstream.webtty.session_key_grant",
    recipients: [
      {
        key_id: b64url(identity.keyId),
        kind: "workspace_keyset",
        id: "keyset-1",
      },
    ],
  });
  const serverCrypto = await createWebTTYE2EServerPayloadCrypto(
    clientCrypto.sessionKeyGrant,
    identity,
  );
  const encrypted = await clientCrypto.encryptStdin(
    new TextEncoder().encode("typed-recipient"),
  );
  assert.equal(
    new TextDecoder().decode(await serverCrypto.decryptStdin(encrypted)),
    "typed-recipient",
  );
});

test("WebTTY E2E key context helper preserves product identifiers", async () => {
  const identity = await generateWebTTYE2EIdentity();
  const context = JSON.parse(
    new TextDecoder().decode(
      createWebTTYE2EKeyContext({
        workspaceId: "workspace-1",
        projectId: "project-1",
        serverId: "server-1",
        recipients: [
          {
            id: "server-1",
            keyId: identity.keyId,
            kind: "server",
          },
        ],
      }),
    ),
  );
  assert.deepEqual(context, {
    v: 1,
    type: "rstream.webtty.session_key_grant",
    workspace_id: "workspace-1",
    project_id: "project-1",
    server_id: "server-1",
    recipients: [
      {
        key_id: b64url(identity.keyId),
        kind: "server",
        id: "server-1",
      },
    ],
  });
});

test("WebTTY E2E key material helpers round-trip generated identities", async () => {
  const identity = await generateWebTTYE2EIdentity();
  const encoded = {
    keyId: encodeWebTTYE2EKeyMaterial(identity.keyId),
    privateKey: encodeWebTTYE2EKeyMaterial(identity.privateKey),
    publicKey: encodeWebTTYE2EKeyMaterial(identity.publicKey),
  };
  assert.match(encoded.keyId, /^[A-Za-z0-9_-]+$/);
  assert.match(encoded.privateKey, /^[A-Za-z0-9_-]+$/);
  assert.match(encoded.publicKey, /^[A-Za-z0-9_-]+$/);
  assert.deepEqual(
    Array.from(decodeWebTTYE2EKeyMaterial(encoded.keyId)),
    Array.from(identity.keyId),
  );
  assert.deepEqual(
    Array.from(decodeWebTTYE2EKeyMaterial(encoded.privateKey)),
    Array.from(identity.privateKey),
  );
  assert.deepEqual(
    Array.from(decodeWebTTYE2EKeyMaterial(encoded.publicKey)),
    Array.from(identity.publicKey),
  );
});

test("WebTTY E2E key material helper rejects non-canonical input", () => {
  assert.throws(() => decodeWebTTYE2EKeyMaterial("AQ=="), /key material/);
  assert.throws(() => decodeWebTTYE2EKeyMaterial("AQ+"), /key material/);
});

test("WebTTY local trust helper loads default known servers", async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "rstream-webtty-js-"));
  try {
    const identity = await generateWebTTYE2EIdentity();
    const knownServersFile = writeKnownServerKeysFile(home, identity);
    const recipients = await loadWebTTYKnownServerKeysFile(knownServersFile);
    assert.equal(recipients.length, 1);
    assert.deepEqual(
      Array.from(recipients[0].keyId),
      Array.from(identity.keyId),
    );
    const clientCrypto = await createWebTTYE2EClientPayloadCryptoFromLocalTrust(
      {
        env: { HOME: home },
        keyContext: "local-trust",
      },
    );
    assert.ok(clientCrypto);
    const serverCrypto = await createWebTTYE2EServerPayloadCrypto(
      clientCrypto.sessionKeyGrant,
      identity,
    );
    const encrypted = await clientCrypto.encryptStdin(
      new TextEncoder().encode("local-trust"),
    );
    assert.equal(
      new TextDecoder().decode(await serverCrypto.decryptStdin(encrypted)),
      "local-trust",
    );
  } finally {
    fs.rmSync(home, { force: true, recursive: true });
  }
});

test("WebTTY local trust helper filters default known servers by target", async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "rstream-webtty-js-"));
  try {
    const selected = await generateWebTTYE2EIdentity();
    const other = await generateWebTTYE2EIdentity();
    const filePath = path.join(
      home,
      ".rstream",
      "webtty",
      "known_servers.json",
    );
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(
      filePath,
      `${JSON.stringify(
        {
          version: 1,
          crypto_suite: "webtty-e2e-x25519-hpke-aes-256-gcm-v1",
          known_servers: [
            {
              name: "selected",
              key_id: encodeWebTTYE2EKeyMaterial(selected.keyId),
              public_key: encodeWebTTYE2EKeyMaterial(selected.publicKey),
              client_identity: "operator-laptop",
            },
            {
              name: "other",
              key_id: encodeWebTTYE2EKeyMaterial(other.keyId),
              public_key: encodeWebTTYE2EKeyMaterial(other.publicKey),
            },
          ],
        },
        null,
        2,
      )}\n`,
    );
    const clientCrypto = await createWebTTYE2EClientPayloadCryptoFromLocalTrust(
      {
        env: { HOME: home },
        target: "selected",
      },
    );
    assert.ok(clientCrypto);
    assert.equal(clientCrypto.sessionKeyGrant.keyEnvelopes.length, 1);
    assert.deepEqual(
      Array.from(clientCrypto.sessionKeyGrant.keyEnvelopes[0].recipientKeyId),
      Array.from(selected.keyId),
    );
  } finally {
    fs.rmSync(home, { force: true, recursive: true });
  }
});

test("WebTTY local trust helper supports env keys and fail-closed mode", async () => {
  const identity = await generateWebTTYE2EIdentity();
  const barePublicKey = encodeWebTTYE2EKeyMaterial(identity.publicKey);
  const parsed = await parseWebTTYKnownServerKey(barePublicKey);
  assert.deepEqual(Array.from(parsed.keyId), Array.from(identity.keyId));
  const clientCrypto = await createWebTTYE2EClientPayloadCryptoFromLocalTrust({
    env: { RSTREAM_WEBTTY_KNOWN_SERVER_KEY: barePublicKey },
  });
  assert.ok(clientCrypto);
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "rstream-webtty-js-"));
  try {
    assert.equal(
      await createWebTTYE2EClientPayloadCryptoFromLocalTrust({
        env: { HOME: home },
      }),
      undefined,
    );
    await assert.rejects(
      () =>
        createWebTTYE2EClientPayloadCryptoFromLocalTrust({
          env: { HOME: home },
          required: true,
        }),
      /E2E client mode requires/,
    );
  } finally {
    fs.rmSync(home, { force: true, recursive: true });
  }
});

test("WebTTY local trust helper rejects mismatched key ids", async () => {
  const identity = await generateWebTTYE2EIdentity();
  const other = await generateWebTTYE2EIdentity();
  await assert.rejects(
    () =>
      parseWebTTYKnownServerKey(
        `${encodeWebTTYE2EKeyMaterial(other.keyId)}:${encodeWebTTYE2EKeyMaterial(identity.publicKey)}`,
      ),
    /key id does not match public key/,
  );
});

test("WebTTY replay decrypts engine-recorded E2E event JSON", async () => {
  const identity = await generateWebTTYE2EIdentity();
  const clientCrypto = await createWebTTYE2EClientPayloadCrypto({
    keyContext: "workspace/session",
    recipients: [{ keyId: identity.keyId, publicKey: identity.publicKey }],
  });
  const serverCrypto = await createWebTTYE2EServerPayloadCrypto(
    clientCrypto.sessionKeyGrant,
    identity,
  );
  const encrypted = await serverCrypto.encryptStdout(
    new TextEncoder().encode("recorded-output"),
  );
  const event = {
    crypto: {
      key_context: {
        encoding: "base64",
        value: b64url(new TextEncoder().encode("wrong-context")),
      },
      key_context_raw: b64url(encrypted.payloadCrypto.aadContext),
      nonce: b64url(encrypted.payloadCrypto.nonce),
      payload_key_id: b64url(encrypted.payloadCrypto.payloadKeyId),
      payload_suite: encrypted.payloadCrypto.payloadSuite,
    },
    payload_ciphertext: Buffer.from(encrypted.ciphertext).toString("base64"),
    payload_length: encrypted.plaintextLength,
    stream_type: "stdout",
    type: "data",
  };
  const payload = webTTYRecordedEventEncryptedPayload(event);
  assert.equal(payload.plaintextLength, encrypted.plaintextLength);
  const chunk = await decryptWebTTYRecordedEvent(event, clientCrypto);
  assert.equal(chunk.stream, "stdout");
  assert.equal(new TextDecoder().decode(chunk.data), "recorded-output");
});

test("WebTTY replay rejects malformed base64 event material", () => {
  assert.throws(
    () =>
      webTTYRecordedEventEncryptedPayload({
        payload_ciphertext: "not*base64",
        payload_length: 1,
        type: "data",
      }),
    /invalid base64/,
  );
});

for (const keyEnvelopeSuite of [
  "hpke-x25519-hkdf-sha256-aes-256-gcm",
  "p256-hkdf-sha256-aes-256-gcm-random-nonce",
  webtty.webTTYHybridKeyEnvelopeSuite,
]) {
  test(`WebTTY replay decrypts engine key grants and events with ${keyEnvelopeSuite}`, async () => {
    const identity = await generateWebTTYE2EIdentity(keyEnvelopeSuite);
    const clientCrypto = await createWebTTYE2EClientPayloadCrypto({
      keyContext: "workspace/session",
      recipients: [
        {
          keyEnvelopeSuite,
          keyId: identity.keyId,
          publicKey: identity.publicKey,
        },
      ],
    });
    const serverCrypto = await createWebTTYE2EServerPayloadCrypto(
      clientCrypto.sessionKeyGrant,
      identity,
    );
    const encrypted = await serverCrypto.encryptStdout(
      new TextEncoder().encode("grant-recorded-output"),
    );
    const sessionEnvelope = clientCrypto.sessionKeyGrant.keyEnvelopes[0];
    const grant = {
      crypto: {
        key_context_raw: b64url(clientCrypto.sessionKeyGrant.keyContext),
        key_envelope_suite: clientCrypto.sessionKeyGrant.keyEnvelopeSuite,
        key_envelopes: [
          {
            encapsulated_key: b64url(sessionEnvelope.encapsulatedKey),
            recipient_key_id: b64url(sessionEnvelope.recipientKeyId),
          },
        ],
        payload_key_id: b64url(clientCrypto.sessionKeyGrant.payloadKeyId),
        payload_suite: clientCrypto.sessionKeyGrant.payloadSuite,
      },
      ...(keyEnvelopeSuite === webtty.webTTYHybridKeyEnvelopeSuite
        ? {
            recipient_id: b64url(sessionEnvelope.recipientKeyId),
            recipient_kind: "public_key",
          }
        : { recipient_id: "device-1", recipient_kind: "workspace_device" }),
      wrapped_key: Buffer.from(sessionEnvelope.wrappedKey).toString("base64"),
    };
    const replayCrypto = await createWebTTYE2EReplayPayloadCryptoFromKeyGrant(
      grant,
      identity,
    );
    const event = {
      crypto: {
        key_context_raw: b64url(encrypted.payloadCrypto.aadContext),
        nonce: b64url(encrypted.payloadCrypto.nonce),
        payload_key_id: b64url(encrypted.payloadCrypto.payloadKeyId),
        payload_suite: encrypted.payloadCrypto.payloadSuite,
      },
      payload_ciphertext: Buffer.from(encrypted.ciphertext).toString("base64"),
      payload_length: encrypted.plaintextLength,
      stream_type: "stdout",
      type: "data",
    };
    const chunk = await decryptWebTTYRecordedEvent(event, replayCrypto);
    assert.equal(chunk.stream, "stdout");
    assert.equal(new TextDecoder().decode(chunk.data), "grant-recorded-output");
    const withoutNonce = {
      ...event,
      crypto: { ...event.crypto, nonce: undefined },
    };
    if (keyEnvelopeSuite === "p256-hkdf-sha256-aes-256-gcm-random-nonce") {
      const chunk = await decryptWebTTYRecordedEvent(
        withoutNonce,
        replayCrypto,
      );
      assert.equal(
        new TextDecoder().decode(chunk.data),
        "grant-recorded-output",
      );
      await assert.rejects(
        () =>
          decryptWebTTYRecordedEvent(
            {
              ...event,
              crypto: { ...event.crypto, nonce: b64url(new Uint8Array(12)) },
            },
            replayCrypto,
          ),
        /nonce must be 0 bytes/,
      );
    } else {
      await assert.rejects(
        () => decryptWebTTYRecordedEvent(withoutNonce, replayCrypto),
        /nonce must be 12 bytes/,
      );
    }
  });
}

test("WebTTY text log drops closed alternate-screen content like terminal scrollback", async () => {
  const events = [
    {
      payload_plaintext: new TextEncoder().encode(
        "prompt$ htop\r\n\x1b[?1049h\x1b[2J\x1b[HHTOP SCREEN\nPID USER\n\x1b[?1049lprompt$ echo done\r\ndone\r\n",
      ),
      stream_type: "stdout",
      type: "data",
    },
  ];
  const log = await decryptWebTTYRecordedTextLog(events, {});
  assert.equal(log.detectedAlternateScreen, true);
  assert.deepEqual(log.warnings, ["alternate-screen"]);
  assert.match(log.text, /prompt\$ htop/);
  assert.match(log.text, /terminal alternate screen entered/);
  assert.match(log.text, /terminal alternate screen left/);
  assert.match(log.text, /prompt\$ echo done/);
  assert.match(log.text, /done/);
  assert.doesNotMatch(log.text, /HTOP SCREEN/);
  assert.doesNotMatch(log.text, /PID USER/);
});

test("WebTTY text log includes active alternate-screen snapshot", async () => {
  const events = [
    {
      payload_plaintext: new TextEncoder().encode(
        "prompt$ htop\r\n\x1b[?1049h\x1b[2J\x1b[HCPU 42%\nPID USER\n",
      ),
      stream_type: "stdout",
      type: "data",
    },
  ];
  const log = await decryptWebTTYRecordedTextLog(events, {});
  assert.equal(log.detectedAlternateScreen, true);
  assert.match(log.text, /prompt\$ htop/);
  assert.match(log.text, /terminal alternate screen active/);
  assert.match(log.text, /CPU 42%/);
  assert.match(log.text, /PID USER/);
});

test("WebTTY text log can render resize markers", () => {
  const log = renderWebTTYRecordedTextLog(
    [
      {
        metadata: { terminal_size: { col: 132, row: 43 } },
        type: "resize",
      },
    ],
    [],
    { includeResizeMarkers: true },
  );
  assert.match(log.text, /terminal resized to 132x43/);
});

test("WebTTY E2E payload crypto rejects invalid key identifiers", async () => {
  const identity = await generateWebTTYE2EIdentity();
  await assert.rejects(
    () =>
      createWebTTYE2EClientPayloadCrypto({
        payloadKeyId: new Uint8Array([1, 2, 3]),
        recipients: [{ keyId: identity.keyId, publicKey: identity.publicKey }],
      }),
    /payload key id/,
  );
  await assert.rejects(
    () =>
      createWebTTYE2EClientPayloadCrypto({
        recipients: [
          { keyId: new Uint8Array([1, 2, 3]), publicKey: identity.publicKey },
        ],
      }),
    /recipient key id/,
  );
  const clientCrypto = await createWebTTYE2EClientPayloadCrypto({
    recipients: [{ keyId: identity.keyId, publicKey: identity.publicKey }],
  });
  await assert.rejects(
    () =>
      createWebTTYE2EServerPayloadCrypto(
        { ...clientCrypto.sessionKeyGrant, payloadKeyId: new Uint8Array([1]) },
        identity,
      ),
    /payload key id/,
  );
  await assert.rejects(
    () =>
      createWebTTYE2EServerPayloadCrypto(clientCrypto.sessionKeyGrant, {
        ...identity,
        keyId: new Uint8Array([1]),
      }),
    /identity key id/,
  );
});

test("WebTTY E2E payload crypto decrypts a Go-generated vector", async () => {
  const identity = {
    keyId: b64("UKCOsilRMxxyr2Co+LEtnw"),
    privateKey: b64("eMHxa0yO6nVvKjPBufEft7XGEJ99yH8tzgGxfOQgtqE"),
    publicKey: b64("ItQnRTeCRJXWJZFAY617vPJewVDp6SA8aMeDl7K3MAs"),
  };
  const serverCrypto = await createWebTTYE2EServerPayloadCrypto(
    {
      keyContext: b64("eyJpbnRlcm9wIjoiZ28tdG8tY3BwIn0"),
      keyEnvelopeSuite: "hpke-x25519-hkdf-sha256-aes-256-gcm",
      keyEnvelopes: [
        {
          encapsulatedKey: b64("plKRWeRF90NZku+yJ0fHRU3x9vq93cUmATSV/2u/7jI"),
          recipientKeyId: b64("UKCOsilRMxxyr2Co+LEtnw"),
          wrappedKey: b64(
            "6ebMdiwG+UGUteo2T5wUfOUfiGNoUIReQsJrDgy45120CctObgh717t6EXN3TQ6d",
          ),
        },
      ],
      payloadKeyId: b64("cGF5bG9hZC1rZXktZ28wMQ"),
      payloadSuite: "aes-256-gcm",
    },
    identity,
  );
  const plaintext = await serverCrypto.decryptStdin({
    ciphertext: b64("mLJnHltxjH82d3WyKKdVdxtJGWyN9YQ9nW4RJZoe7A"),
    payloadCrypto: {
      aadContext: b64("eyJpbnRlcm9wIjoiZ28tdG8tY3BwIn0"),
      nonce: b64("ZH4sxt5HKPV7iYWw"),
      payloadKeyId: b64("cGF5bG9hZC1rZXktZ28wMQ"),
      payloadSuite: "aes-256-gcm",
    },
    plaintextLength: 15,
  });
  assert.equal(new TextDecoder().decode(plaintext), "go-to-cpp-stdin");
});

test("WebTTY FIPS-compatible E2E crypto decrypts a Go-generated vector", async () => {
  const identity = {
    keyEnvelopeSuite: "p256-hkdf-sha256-aes-256-gcm-random-nonce",
    keyId: b64("V5Mi/9Iv3QBqFtRpw7qJwA"),
    privateKey: b64("OG6UbLTI12xYWP4yKsjryK2Matry1tAzbOz6ZW+RMKA"),
    publicKey: b64(
      "BG39biOHMHfp7cSiiwVXNIkNUDc2X2xzHcMin0bEyBk8BtKWZyzPu0VrSc1s/5IcIa4XDVl7aqtM9e1Sslkx5bM",
    ),
  };
  const serverCrypto = await createWebTTYE2EServerPayloadCrypto(
    {
      keyContext: b64("eyJpbnRlcm9wIjoiZ28tdG8tanMtZmlwcyJ9"),
      keyEnvelopeSuite: "p256-hkdf-sha256-aes-256-gcm-random-nonce",
      keyEnvelopes: [
        {
          encapsulatedKey: b64(
            "BG+b5NcwVsHjjHrRnwFUYflERZKe9zZcd9Rt988EClDtS+2ZmZT54MQF0Zr4b9bXQaLzjcVE+kG3hziMdBM5TQ8",
          ),
          recipientKeyId: b64("V5Mi/9Iv3QBqFtRpw7qJwA"),
          wrappedKey: b64(
            "lW0heS/Lj8g8sm4HKwMQjPqx87YBWOPqJYuJG879s4B6/GlAosd7XEOfdw1wsX3OKlQZyxb257FugtPt",
          ),
        },
      ],
      payloadKeyId: b64("cGF5bG9hZC1rZXktZ28wMg"),
      payloadSuite: "aes-256-gcm-random-nonce",
    },
    identity,
  );
  const plaintext = await serverCrypto.decryptStdin({
    ciphertext: b64("HFYd6cNSnafmi5XqxA4sVkVYce5xCmQSVa/9c4OM3qzFjrR8qS0z4/E"),
    payloadCrypto: {
      aadContext: b64("eyJpbnRlcm9wIjoiZ28tdG8tanMtZmlwcyJ9"),
      nonce: new Uint8Array(),
      payloadKeyId: b64("cGF5bG9hZC1rZXktZ28wMg"),
      payloadSuite: "aes-256-gcm-random-nonce",
    },
    plaintextLength: 13,
  });
  assert.equal(new TextDecoder().decode(plaintext), "go-to-js-fips");
});

test("WebTTY rejects E2E session key grants without a known server identity", async () => {
  await withAsyncFakeWebSocket(async () => {
    const identity = await generateWebTTYE2EIdentity();
    const clientCrypto = await createWebTTYE2EClientPayloadCrypto({
      keyContext: new TextEncoder().encode("wire/session"),
      recipients: [{ keyId: identity.keyId, publicKey: identity.publicKey }],
    });
    assert.throws(
      () =>
        new WebTTY(
          { sendHeartbeat: false, url: "wss://terminal.example.test/session" },
          { payloadCrypto: clientCrypto },
        ),
      /known server endpoint identity/,
    );
  });
});

test("WebTTY reports actionable authenticated E2E trust errors", async () => {
  await withAsyncFakeWebSocket(async () => {
    const errors = [];
    const client = new WebTTY(
      { sendHeartbeat: false, url: "wss://terminal.example.test/session" },
      undefined,
      { onError: (message) => errors.push(message) },
    );
    client.connect();
    const ws = await firstFakeWebSocket();
    ws.dispatch("open");
    ws.dispatch("message", {
      data: encode({
        serverHello: {
          authRequirement: 2,
          sessionId: "session-1",
        },
      }),
    });
    await ws.waitForClose();
    assert.equal(errors.length, 1);
    assert.match(errors[0], /authenticated E2E/);
    assert.doesNotMatch(errors[0], /Unexpected server hello/);
    assert.equal(ws.closeCalls, 1);
  });
});

test("WebTTY reports missing client endpoint identity after a verified server proof", async () => {
  await checkServerProof(1, [1], /client endpoint identity/);
  await checkServerProof(4, [4], /client endpoint identity/);
});

test("WebTTY rejects an altered hybrid offer before sending Open", async () => {
  for (const offer of [[1], [4, 1], [4, 99], []]) {
    await checkServerProof(4, offer, /server proof verification failed/);
  }
});

test("WebTTY refuses altered negotiation before Open and never retries a legacy handshake", async () => {
  const identity = await webtty.generateWebTTYEndpointIdentity();
  const expectedServerIdentity = {
    encryptionKeyId: identity.encryption.keyId,
    encryptionPublicKey: identity.encryption.publicKey,
    signingKeyId: identity.signing.keyId,
    signingPublicKey: identity.signing.publicKey,
  };
  for (const change of [
    (hello) => { hello.protocolVersion = 1; },
    (hello) => { hello.selection = undefined; },
    (hello) => { hello.authRequirement = 1; },
    (hello) => { hello.selection.suite = 1; },
    (hello) => { hello.selection.client.challenge[0] ^= 1; },
    (hello) => { hello.selection.client.keyExchange = "preferred"; },
    (hello) => { hello.selection.server.suites = [1]; },
    (hello) => { hello.selection.server.suites = [4, 4]; },
    (hello) => { hello.selection.server.versions = [2, 1]; },
    (hello) => { hello.selection.server.authentication = "unknown"; },
  ]) {
    await withAsyncFakeWebSocket(async () => {
      const errors = [];
      const client = new WebTTY({
        expectedServerIdentity,
        cryptoPolicy: { keyExchange: "required", authentication: "required" },
        sendHeartbeat: false,
        url: "wss://terminal.example.test/session",
      }, undefined, { onError: (message) => errors.push(message) });
      client.connect();
      const ws = await firstFakeWebSocket();
      ws.dispatch("open");
      const { clientHello } = decode(ws.sent[0]);
      assert.equal(clientHello.protocolVersion, 2);
      assert.equal(clientHello.offer.challenge.length, 32);
      assert.deepEqual(clientHello.offer.suites, [4]);
      const serverHello = {
        protocolVersion: 2,
        authRequirement: 2,
        selection: {
          client: clientHello.offer,
          server: {
            versions: [2], suites: [4], keyExchange: "preferred", authentication: "preferred",
          },
          suite: 4,
        },
      };
      change(serverHello);
      ws.dispatch("message", { data: encode({ serverHello }) });
      await ws.waitForClose();
      assert.equal(errors.length, 1);
      assert.match(errors[0], /negotiation|crypto suite|cryptographic|mutual endpoint|policy/i);
      assert.equal(client.cryptoSuite, undefined);
      assert.equal(ws.sent.length, 1);
    });
  }
});

async function checkServerProof(suite, offer, error) {
  await withAsyncFakeWebSocket(async () => {
    const encoder = new TextEncoder();
    const { privateKey, publicKey } = crypto.generateKeyPairSync("ec", {
      namedCurve: "prime256v1",
    });
    const signingPublicKey = new Uint8Array(
      publicKey.export({ format: "der", type: "spki" }),
    );
    const encryptionKeyId = encoder.encode("server-encryption-key-id");
    const algorithm = suite === 4 ? webtty.webTTYHybridKeyEnvelopeSuite : "hpke-x25519-hkdf-sha256-aes-256-gcm";
    const { publicKey: encryptionPublicKey } = await generateWebTTYE2EIdentity(algorithm);
    const signingKeyId = await webtty.webTTYSigningKeyID(signingPublicKey);
    const sessionNonce = new Uint8Array(32).fill(0x4e);
    const transcript = {
      authRequirement: "client-proof",
      keyEnvelopeSuites: [algorithm],
      payloadSuites: ["aes-256-gcm"],
      projectId: "project-1",
      protocolVersion: "webtty-1",
      serverEncryptionKeyId: encryptionKeyId,
      serverId: "server-1",
      serverNonce: sessionNonce,
      serverSigningKeyId: signingKeyId,
      sessionId: "session-1",
      signatureSuites: ["ecdsa-p256-sha256"],
      transport: "websocket",
      workspaceId: "workspace-1",
    };
    const signature = crypto.sign(
      "sha256",
      Buffer.from(webTTYServerProofTranscriptBytes(transcript)),
      { dsaEncoding: "der", key: privateKey },
    );
    const errors = [];
    const client = new WebTTY(
      {
        expectedServerIdentity: {
          encryptionKeyId,
          encryptionPublicKey,
          signingKeyId,
          signingPublicKey,
        },
        sendHeartbeat: false,
        url: "wss://terminal.example.test/session",
      },
      undefined,
      { onError: (message) => errors.push(message) },
    );
    client.connect();
    const ws = await firstFakeWebSocket();
    ws.dispatch("open");
    ws.dispatch("message", {
      data: encode({
        serverHello: {
          authRequirement: 2,
          keyEnvelopeSuites: offer,
          payloadSuites: [1],
          projectId: { value: "project-1" },
          protocolVersion: 1,
          serverId: { value: "server-1" },
          serverIdentity: {
            encryptionKeyId,
            encryptionPublicKey,
            keyEnvelopeSuite: suite,
            signatureSuite: 1,
            signingKeyId,
            signingPublicKey,
          },
          serverProof: {
            signature: new Uint8Array(signature),
            signatureSuite: 1,
            signingKeyId,
            transcriptHash: await hashWebTTYServerProofTranscript(transcript),
          },
          sessionId: "session-1",
          sessionNonce,
          signatureSuites: [1],
          workspaceId: { value: "workspace-1" },
        },
      }),
    });
    await ws.waitForClose();
    assert.equal(errors.length, 1);
    assert.match(errors[0], error);
    assert.equal(ws.closeCalls, 1);
    assert.equal(ws.sent.length, 0);
  });
}

test("WebTTY writeStdinAsync supports asynchronous payload crypto", async () => {
  await withAsyncFakeWebSocket(async () => {
    const client = new WebTTY(
      { sendHeartbeat: false, url: "wss://terminal.example.test/session" },
      {
        payloadCrypto: {
          encryptStdin: async (chunk) => ({
            ciphertext: new Uint8Array([...chunk].reverse()),
            plaintextLength: chunk.byteLength,
          }),
        },
      },
    );
    const ws = connect(client);
    assert.throws(
      () => client.writeStdin(new Uint8Array([1, 2, 3])),
      /writeStdinAsync/,
    );
    await client.writeStdinAsync(new Uint8Array([1, 2, 3]));
    const encrypted = decode(ws.sent[1]).data.encryptedData;
    assert.deepEqual(Array.from(encrypted.ciphertext), [3, 2, 1]);
    assert.equal(encrypted.plaintextLength, 3);
  });
});

test("WebTTY decrypts encrypted stdout and stderr payloads", async () => {
  await withAsyncFakeWebSocket(async () => {
    const events = [];
    const client = new WebTTY(
      { sendHeartbeat: false, url: "wss://terminal.example.test/session" },
      {
        payloadCrypto: {
          decryptStderr: async (payload) =>
            Buffer.from(`err:${Buffer.from(payload.ciphertext).toString()}`),
          decryptStdout: async (payload) =>
            Buffer.from(`out:${Buffer.from(payload.ciphertext).toString()}`),
        },
      },
      {
        onStderr: (chunk) =>
          events.push(["stderr", Buffer.from(chunk).toString()]),
        onStdout: (chunk) =>
          events.push(["stdout", Buffer.from(chunk).toString()]),
      },
    );
    const ws = connect(client);
    ws.dispatch("message", {
      data: encode({
        data: {
          encryptedData: {
            ciphertext: Buffer.from("one"),
            plaintextLength: 3,
          },
          type: 1,
        },
      }),
    });
    ws.dispatch("message", {
      data: encode({
        data: {
          encryptedData: {
            ciphertext: Buffer.from("two"),
            plaintextLength: 3,
          },
          type: 2,
        },
      }),
    });
    await flushAsyncHandlers();
    assert.deepEqual(events, [
      ["stdout", "out:one"],
      ["stderr", "err:two"],
    ]);
  });
});

test("WebTTY waits for queued async decrypts before classifying transport close", async () => {
  await withAsyncFakeWebSocket(async () => {
    const events = [];
    const client = new WebTTY(
      { sendHeartbeat: false, url: "wss://terminal.example.test/session" },
      {
        payloadCrypto: {
          decryptStderr: async (payload) =>
            Buffer.from(`err:${Buffer.from(payload.ciphertext).toString()}`),
          decryptStdout: async (payload) =>
            Buffer.from(`out:${Buffer.from(payload.ciphertext).toString()}`),
        },
      },
      {
        onComplete: (code) => events.push(["complete", code]),
        onError: (error) => events.push(["error", error]),
        onStderr: (chunk) =>
          events.push(["stderr", Buffer.from(chunk).toString()]),
        onStdout: (chunk) =>
          events.push(["stdout", Buffer.from(chunk).toString()]),
      },
    );
    const ws = connect(client);
    ws.dispatch("message", {
      data: encode({
        data: {
          encryptedData: {
            ciphertext: Buffer.from("one"),
            plaintextLength: 3,
          },
          type: 1,
        },
      }),
    });
    ws.dispatch("message", {
      data: encode({
        data: {
          encryptedData: {
            ciphertext: Buffer.from("two"),
            plaintextLength: 3,
          },
          type: 2,
        },
      }),
    });
    ws.dispatch("message", { data: encode({ close: { returnCode: 0 } }) });
    ws.dispatch("close");
    await flushAsyncHandlers();
    await flushAsyncHandlers();
    assert.deepEqual(events, [
      ["stdout", "out:one"],
      ["stderr", "err:two"],
      ["complete", 0],
    ]);
  });
});

test("WebTTY fails closed when encrypted output has no decrypt hook", async () => {
  await withAsyncFakeWebSocket(async () => {
    const errors = [];
    const client = new WebTTY(
      { sendHeartbeat: false, url: "wss://terminal.example.test/session" },
      undefined,
      { onError: (error) => errors.push(error) },
    );
    const ws = connect(client);
    ws.dispatch("message", {
      data: encode({
        data: {
          encryptedData: {
            ciphertext: Buffer.from("secret"),
            plaintextLength: 6,
          },
          type: 1,
        },
      }),
    });
    await flushAsyncHandlers();
    assert.deepEqual(errors, [
      "Encrypted WebTTY stdout payload requires a decrypt hook.",
    ]);
    assert.equal(ws.closeCalls, 1);
  });
});

test("WebTTY ignores explicit undefined options when applying defaults", () => {
  withFakeWebSocket(() => {
    const client = new WebTTY(
      {
        heartbeatIntervalMs: undefined,
        sendHeartbeat: undefined,
        url: "wss://terminal.example.test/session",
      },
      {
        allocateTty: undefined,
        envVars: undefined,
        interactive: undefined,
      },
    );
    const ws = connect(client);
    const open = decode(ws.sent[0]);
    assert.deepEqual(open.open.config.envVars, []);
    assert.equal(open.open.config.options.interactive, true);
    assert.equal(open.open.config.options.allocateTty, true);
    assert.equal(open.open.config.options.sendHeartbeat, true);
    client.disconnect();
  });
});

test("WebTTY dispatches stdout stderr EOS and remote close events exactly once", () => {
  withFakeWebSocket(() => {
    const events = [];
    const client = new WebTTY(
      { sendHeartbeat: false, url: "wss://terminal.example.test/session" },
      undefined,
      {
        onComplete: (code) => events.push(["complete", code]),
        onStderr: (chunk) =>
          events.push(["stderr", Buffer.from(chunk).toString()]),
        onStderrEos: () => events.push(["stderr-eos"]),
        onStdout: (chunk) =>
          events.push(["stdout", Buffer.from(chunk).toString()]),
        onStdoutEos: () => events.push(["stdout-eos"]),
      },
    );
    const ws = connect(client);
    ws.dispatch("message", {
      data: encode({ data: { data: Buffer.from("out"), type: 1 } }),
    });
    ws.dispatch("message", { data: encode({ data: { eos: {}, type: 1 } }) });
    ws.dispatch("message", {
      data: encode({ data: { data: Buffer.from("err"), type: 2 } }),
    });
    ws.dispatch("message", { data: encode({ data: { eos: {}, type: 2 } }) });
    ws.dispatch("message", { data: encode({ close: { returnCode: 7 } }) });
    ws.dispatch("close");
    assert.deepEqual(events, [
      ["stdout", "out"],
      ["stdout-eos"],
      ["stderr", "err"],
      ["stderr-eos"],
      ["complete", 7],
    ]);
    assert.equal(ws.closeCalls, 1);
  });
});

test("WebTTY accepts either output EOS order and completes after one-byte streams", () => {
  withFakeWebSocket(() => {
    const events = [];
    const client = new WebTTY(
      { sendHeartbeat: false, url: "wss://terminal.example.test/session" },
      undefined,
      {
        onComplete: (code) => events.push(["complete", code]),
        onStderr: (chunk) => events.push(["stderr", ...chunk]),
        onStderrEos: () => events.push(["stderr-eos"]),
        onStdout: (chunk) => events.push(["stdout", ...chunk]),
        onStdoutEos: () => events.push(["stdout-eos"]),
      },
    );
    const ws = connect(client);
    ws.dispatch("message", {
      data: encode({ data: { data: Buffer.from([1]), type: 1 } }),
    });
    ws.dispatch("message", {
      data: encode({ data: { data: Buffer.from([2]), type: 2 } }),
    });
    ws.dispatch("message", { data: encode({ data: { eos: {}, type: 2 } }) });
    ws.dispatch("message", { data: encode({ data: { eos: {}, type: 1 } }) });
    ws.dispatch("message", { data: encode({ close: { returnCode: 9 } }) });
    assert.deepEqual(events, [
      ["stdout", 1],
      ["stderr", 2],
      ["stderr-eos"],
      ["stdout-eos"],
      ["complete", 9],
    ]);
  });
});

for (const invalid of ["duplicate EOS", "data after EOS"]) {
  test(`WebTTY rejects ${invalid}`, () => {
    withFakeWebSocket(() => {
      const errors = [];
      const client = new WebTTY(
        { sendHeartbeat: false, url: "wss://terminal.example.test/session" },
        undefined,
        { onError: (error) => errors.push(error) },
      );
      const ws = connect(client);
      ws.dispatch("message", {
        data: encode({ data: { eos: {}, type: 1 } }),
      });
      ws.dispatch("message", {
        data: encode({
          data:
            invalid === "duplicate EOS"
              ? { eos: {}, type: 1 }
              : { data: Buffer.from([1]), type: 1 },
        }),
      });
      assert.equal(errors.length, 1);
      assert.match(errors[0], /stdout.*end of stream/i);
      assert.equal(ws.closeCalls, 1);
    });
  });
}

test("WebTTY makes stdin EOF idempotent and rejects later input", () => {
  withFakeWebSocket(() => {
    const client = new WebTTY(
      { sendHeartbeat: false, url: "wss://terminal.example.test/session" },
      undefined,
    );
    const ws = connect(client);
    client.closeStdin();
    client.closeStdin();
    assert.equal(ws.sent.length, 2);
    assert.ok(decode(ws.sent[1]).data.eos);
    assert.throws(() => client.writeStdin(Buffer.from([1])), /already closed/);
  });
});

test("WebTTY does not send async encrypted stdin after EOF", async () => {
  await withAsyncFakeWebSocket(async () => {
    const encrypted = Promise.withResolvers();
    const client = new WebTTY(
      { sendHeartbeat: false, url: "wss://terminal.example.test/session" },
      {
        interactive: true,
        payloadCrypto: {
          encryptStdin: () => encrypted.promise,
        },
      },
    );
    const ws = connect(client);
    const write = client.writeStdinAsync(Buffer.from([1]));
    client.closeStdin();
    encrypted.resolve({ ciphertext: Buffer.from([2]) });
    await assert.rejects(write, /already closed/);
    assert.equal(ws.sent.length, 2);
    assert.ok(decode(ws.sent[1]).data.eos);
  });
});

test("WebTTY fails closed for invalid states and malformed server messages", () => {
  withFakeWebSocket(() => {
    const errors = [];
    const client = new WebTTY(
      { sendHeartbeat: false, url: "wss://terminal.example.test/session" },
      { allocateTty: false, interactive: false },
      { onError: (error) => errors.push(error) },
    );
    assert.throws(
      () => client.writeStdin(new Uint8Array([1])),
      /Invalid state/,
    );
    const ws = connect(client);
    assert.throws(() => client.writeStdin(new Uint8Array([1])), /STDIN/);
    assert.throws(() => client.closeStdin(), /STDIN/);
    assert.throws(() => client.resize(24, 80), /Resize/);
    ws.dispatch("message", { data: Buffer.from([255]) });
    assert.match(errors[0], /^Failed to decode message:/);
  });
});

test("WebTTY closes unexpected pre-ACK data instead of processing it", () => {
  withFakeWebSocket(() => {
    const errors = [];
    const client = new WebTTY(
      { sendHeartbeat: false, url: "wss://terminal.example.test/session" },
      undefined,
      { onError: (error) => errors.push(error) },
    );
    client.connect();
    const ws = FakeWebSocket.instances[0];
    ws.dispatch("open");
    ws.dispatch("message", {
      data: encode({ data: { data: Buffer.from("early"), type: 1 } }),
    });
    assert.deepEqual(errors, ["Unexpected data message."]);
    assert.equal(ws.closeCalls, 1);
  });
});

test("WebTTY proto encodes managed session attach metadata", () => {
  const decoded = decode(
    encode({
      attach: {
        attachGrant: Buffer.from("grant"),
        browserId: { value: "browser-1" },
        capabilities: [1, 2],
        deviceId: { value: "device-1" },
        participantId: "participant-1",
        requestedRole: 1,
        sessionId: "session-1",
        transport: 2,
      },
    }),
  );
  assert.equal(decoded.attach.sessionId, "session-1");
  assert.equal(decoded.attach.participantId, "participant-1");
  assert.deepEqual(
    Array.from(decoded.attach.attachGrant),
    Array.from(Buffer.from("grant")),
  );
  assert.equal(decoded.attach.requestedRole, 1);
  assert.equal(decoded.attach.transport, 2);
  assert.deepEqual(decoded.attach.capabilities, [1, 2]);
  assert.equal(decoded.attach.deviceId.value, "device-1");
  assert.equal(decoded.attach.browserId.value, "browser-1");
});

test("WebTTY sends managed session attach over WebSocket", async () => {
  await withAsyncFakeWebSocket(async () => {
    const connected = [];
    const client = new WebTTY(
      {
        attach: {
          attachGrant: Buffer.from("grant"),
          browserId: " browser-1 ",
          capabilities: ["read_stream", "request_control"],
          deviceId: " device-1 ",
          participantId: " participant-1 ",
          requestedRole: "spectator",
          sessionId: " session-1 ",
        },
        sendHeartbeat: false,
        url: "wss://terminal.example.test/session",
      },
      undefined,
      { onConnect: () => connected.push(true) },
    );
    client.connect();
    const ws = FakeWebSocket.instances[0];
    ws.dispatch("open");
    const sent = await fakeWebSocketSent(ws, 0);
    assert.equal(ws.sent.length, 1);
    const decoded = decode(sent);
    assert.equal(decoded.open, null);
    assert.equal(decoded.attach.sessionId, "session-1");
    assert.equal(decoded.attach.participantId, "participant-1");
    assert.deepEqual(
      Array.from(decoded.attach.attachGrant),
      [103, 114, 97, 110, 116],
    );
    assert.equal(decoded.attach.requestedRole, 1);
    assert.equal(decoded.attach.transport, 2);
    assert.deepEqual(decoded.attach.capabilities, [1, 2]);
    assert.equal(decoded.attach.deviceId.value, "device-1");
    assert.equal(decoded.attach.browserId.value, "browser-1");
    ws.dispatch("message", { data: encode({ ack: {} }) });
    assert.deepEqual(connected, [true]);
  });
});

test("WebTTY signs managed session attach with client proof", async () => {
  await withAsyncFakeWebSocket(async () => {
    const endpointIdentity = {
      signing: await generateWebTTYSigningIdentity(),
    };
    const clientCredential = Buffer.from("workspace-device-credential");
    const client = new WebTTY(
      {
        attach: {
          attachGrant: Buffer.from("grant"),
          capabilities: ["read_stream"],
          participantId: "participant-1",
          projectId: "project-1",
          requestedRole: "spectator",
          serverId: "server-1",
          sessionId: "session-1",
          workspaceId: "workspace-1",
        },
        clientCredential,
        clientDeviceId: "device-1",
        clientPrincipalId: "principal-1",
        endpointIdentity,
        sendHeartbeat: false,
        url: "wss://terminal.example.test/session",
      },
      undefined,
    );
    client.connect();
    const ws = await firstFakeWebSocket();
    ws.dispatch("open");
    const sent = await fakeWebSocketSent(ws, 0);
    assert.equal(ws.sent.length, 1);
    const decoded = decode(sent);
    const proof = decoded.attach.clientProof;
    assert.notEqual(proof, null);
    assert.deepEqual(
      Array.from(proof.signingKeyId),
      Array.from(endpointIdentity.signing.keyId),
    );
    assert.deepEqual(
      Array.from(proof.signingPublicKey),
      Array.from(endpointIdentity.signing.publicKey),
    );
    assert.equal(proof.deviceId.value, "device-1");
    assert.equal(proof.principalId.value, "principal-1");
    assert.deepEqual(
      Array.from(proof.credential.value),
      Array.from(clientCredential),
    );
    const transcript = {
      attachGrantHash: await hashWebTTYAttachGrant(decoded.attach.attachGrant),
      authRequirement: "client-proof",
      clientCredentialHash: await hashWebTTYClientCredential(clientCredential),
      clientPrincipalId: "principal-1",
      clientSigningKeyId: endpointIdentity.signing.keyId,
      expiresAt: proof.expiresAt,
      issuedAt: proof.issuedAt,
      keyEnvelopeSuite: "hpke-x25519-hkdf-sha256-aes-256-gcm",
      payloadSuite: "aes-256-gcm",
      projectId: "project-1",
      protocolVersion: "webtty-1",
      requestedRole: "spectator",
      serverId: "server-1",
      sessionId: "session-1",
      transport: "websocket",
      workspaceId: "workspace-1",
    };
    assert.deepEqual(
      Array.from(proof.transcriptHash),
      Array.from(await hashWebTTYClientProofTranscript(transcript)),
    );
    assert.equal(
      await verifyWebTTYClientProofTranscript(
        endpointIdentity.signing.publicKey,
        transcript,
        proof.signature,
      ),
      true,
    );
    assert.equal(
      await verifyWebTTYClientProofTranscript(
        endpointIdentity.signing.publicKey,
        { ...transcript, serverId: "server-2" },
        proof.signature,
      ),
      false,
    );
  });
});

test("WebTTY sends managed session attach over WebTransport", async () => {
  await withAsyncFakeWebTransport(async () => {
    const client = new WebTTY({
      attach: {
        attachGrant: Buffer.from("grant"),
        participantId: "participant-1",
        sessionId: "session-1",
      },
      sendHeartbeat: false,
      transport: "webtransport",
      url: "https://terminal.example.test/session",
    });
    client.connect();
    const transport = await firstFakeWebTransport();
    const frame = await webTransportFrame(transport.stream, 0);
    const decoded = decodeFrame(frame);
    assert.equal(decoded.attach.sessionId, "session-1");
    assert.equal(decoded.attach.participantId, "participant-1");
    assert.equal(decoded.attach.requestedRole, 1);
    assert.equal(decoded.attach.transport, 3);
    assert.deepEqual(decoded.attach.capabilities, [1]);
  });
});

test("WebTTY validates managed session attach configuration", () => {
  assert.throws(
    () =>
      new WebTTY({
        attach: {
          attachGrant: Buffer.from("grant"),
          participantId: "participant-1",
          sessionId: " ",
        },
        url: "wss://terminal.example.test/session",
      }),
    /attach session ID/,
  );
  assert.throws(
    () =>
      new WebTTY({
        attach: {
          attachGrant: Buffer.alloc(0),
          participantId: "participant-1",
          sessionId: "session-1",
        },
        url: "wss://terminal.example.test/session",
      }),
    /attach grant/,
  );
  assert.throws(
    () =>
      new WebTTY({
        attach: {
          attachGrant: Buffer.from("grant"),
          capabilities: ["write_stream"],
          participantId: "participant-1",
          sessionId: "session-1",
        },
        url: "wss://terminal.example.test/session",
      }),
    /attach capability/,
  );
});

test("WebTTY fails closed on unexpected attach messages in open-client mode", () => {
  withFakeWebSocket(() => {
    const errors = [];
    const client = new WebTTY(
      { sendHeartbeat: false, url: "wss://terminal.example.test/session" },
      undefined,
      { onError: (error) => errors.push(error) },
    );
    const ws = connect(client);
    ws.dispatch("message", {
      data: encode({
        attach: {
          attachGrant: Buffer.from("grant"),
          participantId: "participant-1",
          requestedRole: 1,
          sessionId: "session-1",
          transport: 2,
        },
      }),
    });
    assert.deepEqual(errors, ["Unexpected attach message."]);
    assert.equal(ws.closeCalls, 1);
  });
});

test("executeWebTTYCommand runs non-interactive commands and collects output", async () => {
  await withAsyncFakeWebSocket(async () => {
    const command = executeWebTTYCommand(
      { sendHeartbeat: false, url: "wss://terminal.example.test/session" },
      { cmdArgs: ["sh", "-lc", "printf ok"] },
    );
    const ws = acknowledge(FakeWebSocket.instances[0]);
    const open = decode(ws.sent[0]);
    assert.deepEqual(open.open.config.cmdArgs, ["sh", "-lc", "printf ok"]);
    assert.equal(open.open.config.options.interactive, false);
    assert.equal(open.open.config.options.allocateTty, false);
    ws.dispatch("message", {
      data: encode({ data: { data: Buffer.from("ok"), type: 1 } }),
    });
    ws.dispatch("message", {
      data: encode({ data: { data: Buffer.from("warn"), type: 2 } }),
    });
    ws.dispatch("message", { data: encode({ close: { returnCode: 0 } }) });
    assert.deepEqual(await command, {
      exitCode: 0,
      stderr: "warn",
      stdout: "ok",
      success: true,
    });
  });
});

test("openWebTTYCommand exposes replayable logs streams stdin and wait", async () => {
  await withAsyncFakeWebSocket(async () => {
    const command = openWebTTYCommand(
      { sendHeartbeat: false, url: "wss://terminal.example.test/session" },
      { cmdArgs: ["cat"], interactive: true },
    );
    const logs = collectAsync(command.logs());
    const ws = acknowledge(await firstFakeWebSocket());
    await command.writeStdin("payload");
    await command.closeStdin();
    assert.equal(
      Buffer.from(decode(ws.sent[1]).data.data).toString(),
      "payload",
    );
    assert.ok(decode(ws.sent[2]).data.eos);
    ws.dispatch("message", {
      data: encode({ data: { data: Buffer.from("out"), type: 1 } }),
    });
    ws.dispatch("message", {
      data: encode({ data: { data: Buffer.from("err"), type: 2 } }),
    });
    ws.dispatch("message", { data: encode({ close: { returnCode: 3 } }) });
    assert.deepEqual(await command.wait(), { exitCode: 3, success: false });
    assert.equal(await command.stdout(), "out");
    assert.equal(await command.stderr(), "err");
    assert.equal(await command.output("both"), "outerr");
    assert.deepEqual(await logs, [
      { data: "out", stream: "stdout" },
      { data: "err", stream: "stderr" },
    ]);
  });
});

test("runWebTTYCommand maps command args cwd env stdin and exec path", async () => {
  await withAsyncFakeWebSocket(async () => {
    const execution = runWebTTYCommand(
      { sendHeartbeat: false, url: "https://terminal.example.test/base" },
      "sh",
      ["-lc", "printf $CUSTOM"],
      {
        cwd: "/srv/app",
        env: { CUSTOM: "value", SKIP: undefined },
        execPath: "/exec",
        stdin: "input",
      },
    );
    const ws = acknowledge(await firstFakeWebSocket());
    const open = decode(ws.sent[0]);
    assert.equal(ws.url, "wss://terminal.example.test/base/exec");
    assert.deepEqual(open.open.config.cmdArgs, ["sh", "-lc", "printf $CUSTOM"]);
    assert.deepEqual(
      open.open.config.envVars.map((entry) => entry.toJSON()),
      [{ key: "CUSTOM", value: "value" }],
    );
    assert.equal(open.open.config.workdir.value, "/srv/app");
    assert.equal(Buffer.from(decode(ws.sent[1]).data.data).toString(), "input");
    ws.dispatch("message", {
      data: encode({ data: { data: Buffer.from("value"), type: 1 } }),
    });
    ws.dispatch("message", { data: encode({ close: { returnCode: 0 } }) });
    assert.deepEqual(await execution, {
      exitCode: 0,
      stderr: "",
      stdout: "value",
      success: true,
    });
  });
});

test("WebTTYCommand disconnect closes only the reader with an unknown result", async () => {
  await withAsyncFakeWebSocket(async () => {
    const command = openWebTTYCommand(
      { sendHeartbeat: false, url: "wss://terminal.example.test/session" },
      { cmdArgs: ["sleep", "30"] },
    );
    const ws = acknowledge(await firstFakeWebSocket());
    command.disconnect();
    assert.equal(ws.closeCalls, 1);
    await assert.rejects(() => command.wait(), /disconnected by client/);
    assert.equal(command.exitCode, null);
  });
});

test("WebTTYCommand termination keeps the reader and the confirmed result", async () => {
  await withAsyncFakeWebSocket(async () => {
    const command = openWebTTYCommand(
      { sendHeartbeat: false, url: "wss://terminal.example.test/session" },
      { cmdArgs: ["sleep", "30"] },
    );
    const ws = await firstFakeWebSocket();
    ws.dispatch("open");
    ws.dispatch("message", { data: encode({ ack: { capabilities: [1] } }) });
    const requested = command.terminate();
    const repeated = command.kill();
    await flushAsyncHandlers();
    assert.equal(ws.closeCalls, 0);
    assert.equal(ws.sent.length, 2);
    assert.ok(decode(ws.sent[1]).terminate);
    assert.equal(command.exitCode, null);
    ws.dispatch("message", { data: encode({ data: { data: Buffer.from("final-out"), type: 1 } }) });
    ws.dispatch("message", { data: encode({ data: { data: Buffer.from("final-err"), type: 2 } }) });
    ws.dispatch("message", { data: encode({ close: { returnCode: 23 } }) });
    await Promise.all([requested, repeated]);
    assert.deepEqual(await command.wait(), { exitCode: 23, success: false });
    assert.equal(await command.stdout(), "final-out");
    assert.equal(await command.stderr(), "final-err");
    await command.terminate();
    assert.equal(ws.sent.length, 2);
  });
});

test("WebTTYCommand rejects unsupported termination without disconnecting", async () => {
  await withAsyncFakeWebSocket(async () => {
    const command = openWebTTYCommand({ sendHeartbeat: false, url: "wss://terminal.example.test" });
    const ws = acknowledge(await firstFakeWebSocket());
    await assert.rejects(command.terminate(), /does not support explicit termination/);
    assert.equal(ws.closeCalls, 0);
    assert.equal(ws.sent.length, 1);
    ws.dispatch("message", { data: encode({ close: { returnCode: 7 } }) });
    assert.deepEqual(await command.wait(), { exitCode: 7, success: false });
  });
});

test("WebTTYCommand termination timeout leaves the remote result unknown and wait usable", async () => {
  await withAsyncFakeWebSocket(async () => {
    const command = openWebTTYCommand({ sendHeartbeat: false, url: "wss://terminal.example.test" });
    const ws = await firstFakeWebSocket();
    ws.dispatch("open");
    ws.dispatch("message", { data: encode({ ack: { capabilities: [1] } }) });
    await assert.rejects(command.terminate({ timeoutMs: 10 }), /termination was not confirmed/);
    assert.equal(ws.closeCalls, 0);
    assert.equal(command.exitCode, null);
    ws.dispatch("message", { data: encode({ close: { returnCode: 31 } }) });
    assert.deepEqual(await command.wait(), { exitCode: 31, success: false });
  });
});

test("WebTTYCommand cancellation before ACK cannot send a delayed termination", async () => {
  await withAsyncFakeWebSocket(async () => {
    const command = openWebTTYCommand({ sendHeartbeat: false, url: "wss://terminal.example.test" });
    const controller = new AbortController();
    const requested = command.terminate({ signal: controller.signal });
    controller.abort(new Error("caller stopped waiting"));
    await assert.rejects(requested, /caller stopped waiting/);
    const ws = await firstFakeWebSocket();
    ws.dispatch("open");
    ws.dispatch("message", { data: encode({ ack: { capabilities: [1] } }) });
    await flushAsyncHandlers();
    assert.equal(ws.sent.length, 1);
    ws.dispatch("message", { data: encode({ close: { returnCode: 0 } }) });
    assert.deepEqual(await command.wait(), { exitCode: 0, success: true });
  });
});

test("WebTTYCommand cancelling a termination wait keeps native completion available", async () => {
  await withAsyncFakeWebSocket(async () => {
    const command = openWebTTYCommand({ sendHeartbeat: false, url: "wss://terminal.example.test" });
    const ws = await firstFakeWebSocket();
    ws.dispatch("open");
    ws.dispatch("message", { data: encode({ ack: { capabilities: [1] } }) });
    const controller = new AbortController();
    const requested = command.terminate({ signal: controller.signal });
    await flushAsyncHandlers();
    assert.ok(decode(ws.sent[1]).terminate);
    controller.abort(new Error("caller stopped waiting"));
    await assert.rejects(requested, /caller stopped waiting/);
    assert.equal(ws.closeCalls, 0);
    assert.equal(command.exitCode, null);
    ws.dispatch("message", { data: encode({ close: { returnCode: 17 } }) });
    assert.deepEqual(await command.wait(), { exitCode: 17, success: false });
  });
});

test("WebTTYCommand bounds retained output while waiting for confirmed termination", async () => {
  await withAsyncFakeWebSocket(async () => {
    const command = openWebTTYCommand(
      { sendHeartbeat: false, url: "wss://terminal.example.test" },
      { maxOutputBytes: 4 },
    );
    const ws = await firstFakeWebSocket();
    ws.dispatch("open");
    ws.dispatch("message", { data: encode({ ack: { capabilities: [1] } }) });
    ws.dispatch("message", { data: encode({ data: { data: Buffer.from("1234"), type: 1 } }) });
    for (let index = 0; index < 100; index++) {
      ws.dispatch("message", { data: encode({ data: { data: Buffer.alloc(1024), type: 2 } }) });
    }
    await flushAsyncHandlers();
    assert.equal(ws.closeCalls, 0);
    assert.equal(ws.sent.length, 2);
    assert.ok(decode(ws.sent[1]).terminate);
    await assert.rejects(command.output(), /output exceeded the 4 byte capture limit/);
    assert.equal(command.exitCode, null);
    ws.dispatch("message", { data: encode({ close: { returnCode: 37 } }) });
    assert.deepEqual(await command.wait(), { exitCode: 37, success: false });
  });
});

test("WebTTYRemoteExecutor resolves URLs lazily and sends command input", async () => {
  await withAsyncFakeWebSocket(async () => {
    const executor = new WebTTYRemoteExecutor({
      execPath: "/exec",
      sendHeartbeat: false,
      url: async () => "https://terminal.example.test",
    });
    const command = executor.execute({
      cmdArgs: ["cat"],
      input: "payload",
    });
    const ws = acknowledge(await firstFakeWebSocket());
    assert.equal(ws.url, "wss://terminal.example.test/exec");
    const open = decode(ws.sent[0]);
    assert.equal(open.open.config.options.interactive, true);
    assert.equal(
      Buffer.from(decode(ws.sent[1]).data.data).toString(),
      "payload",
    );
    assert.ok(decode(ws.sent[2]).data.eos);
    ws.dispatch("message", { data: encode({ close: { returnCode: 0 } }) });
    assert.deepEqual(await command, {
      exitCode: 0,
      stderr: "",
      stdout: "",
      success: true,
    });
  });
});

test("resolveWebTTYExecutionURL maps published URLs to discovered exec paths", () => {
  assert.equal(
    resolveWebTTYExecutionURL("https://shell.example").toString(),
    "wss://shell.example/",
  );
  assert.equal(
    resolveWebTTYExecutionURL(
      "wss://shell.example/base?x=1",
      "/exec",
    ).toString(),
    "wss://shell.example/base/exec?x=1",
  );
  assert.throws(
    () => resolveWebTTYExecutionURL("rstrm://shell", "/exec"),
    /native rstream dialer/,
  );
});

test("executeWebTTYCommand reports timeouts clearly", async () => {
  await withAsyncFakeWebSocket(async () => {
    await assert.rejects(
      () =>
        executeWebTTYCommand(
          { sendHeartbeat: false, url: "wss://terminal.example.test/session" },
          { cmdArgs: ["sleep", "10"], timeoutMs: 0 },
        ),
      /timed out/,
    );
  });
});

test("resolveWebTTYFileSystemURL maps WebTTY URLs to the filesystem sidecar", () => {
  assert.equal(
    resolveWebTTYFileSystemURL("wss://shell.example").toString(),
    "https://shell.example/fs",
  );
  assert.equal(
    resolveWebTTYFileSystemURL(
      "https://shell.example/base?x=1",
      "/dir/file with space.txt",
    ).toString(),
    "https://shell.example/base/fs/dir/file%20with%20space.txt?x=1",
  );
  assert.equal(
    resolveWebTTYFileSystemURL(
      "https://shell.example/base?x=1",
      "/dir/file.txt",
      "/dav",
    ).toString(),
    "https://shell.example/base/dav/dir/file.txt?x=1",
  );
  assert.throws(
    () => resolveWebTTYFileSystemURL("rstrm://shell"),
    /native rstream dialer/,
  );
});

test("WebTTYFileSystem sends WebDAV requests and parses directory listings", async () => {
  const calls = [];
  const fs = new WebTTYFileSystem({
    backend: "webdav",
    authToken: "token",
    fetch: async (input, init) => {
      calls.push({
        authorization: init.headers.get("Authorization"),
        body: init.body,
        depth: init.headers.get("Depth"),
        method: init.method,
        url: input.toString(),
      });
      if (init.method === "PROPFIND") {
        return new Response(
          `<?xml version="1.0" encoding="utf-8"?>
          <D:multistatus xmlns:D="DAV:">
            <D:response>
              <D:href>/dav/</D:href>
              <D:propstat>
                <D:prop><D:resourcetype><D:collection/></D:resourcetype></D:prop>
                <D:status>HTTP/1.1 200 OK</D:status>
              </D:propstat>
            </D:response>
            <D:response>
              <D:href>/dav/file.txt</D:href>
              <D:propstat>
                <D:prop><D:getcontentlength>12</D:getcontentlength><D:getlastmodified>today</D:getlastmodified></D:prop>
                <D:status>HTTP/1.1 200 OK</D:status>
              </D:propstat>
            </D:response>
          </D:multistatus>`,
          { status: 207 },
        );
      }
      return new Response("ok", { status: 200 });
    },
    fsPath: "/dav",
    url: "https://shell.example",
  });
  assert.deepEqual(await fs.list("/"), [
    { kind: "directory", modified: undefined, path: "/", size: undefined },
    { kind: "file", modified: "today", path: "/file.txt", size: 12 },
  ]);
  await fs.writeText("/file.txt", "next");
  await fs.delete("/file.txt");
  assert.deepEqual(
    calls.map((call) => call.method),
    ["PROPFIND", "PUT", "DELETE"],
  );
  assert.equal(calls[0].authorization, "Bearer token");
  assert.equal(calls[0].depth, "1");
  assert.equal(calls[1].url, "https://shell.example/dav/file.txt");
});

test("WebTTYFileSystem exposes fs-style helpers and stream APIs", async () => {
  const calls = [];
  const fs = new WebTTYFileSystem({
    backend: "webdav",
    fetch: async (input, init) => {
      calls.push({
        body: init.body,
        destination: init.headers.get("Destination"),
        duplex: init.duplex,
        method: init.method,
        type: init.headers.get("Content-Type"),
        url: input.toString(),
      });
      if (init.method === "GET") return new Response("hello", { status: 200 });
      if (init.method === "PROPFIND") {
        return new Response(
          `<?xml version="1.0" encoding="utf-8"?>
          <D:multistatus xmlns:D="DAV:">
            <D:response>
              <D:href>/fs/dir</D:href>
              <D:propstat>
                <D:prop><D:resourcetype><D:collection/></D:resourcetype></D:prop>
                <D:status>HTTP/1.1 200 OK</D:status>
              </D:propstat>
            </D:response>
            <D:response>
              <D:href>/fs/dir/file.txt</D:href>
              <D:propstat>
                <D:prop><D:getcontentlength>5</D:getcontentlength></D:prop>
                <D:status>HTTP/1.1 200 OK</D:status>
              </D:propstat>
            </D:response>
          </D:multistatus>`,
          { status: 207 },
        );
      }
      if (init.method === "MKCOL") return new Response(null, { status: 201 });
      return new Response(null, { status: 204 });
    },
    url: "https://shell.example",
  });
  assert.equal(await fs.readFile("/hello.txt", "utf-8"), "hello");
  assert.equal(
    await readStreamText(await fs.readStream("/hello.txt")),
    "hello",
  );
  await fs.writeFile("/hello.txt", "updated");
  await fs.writeStream("/stream.txt", textStream("stream"), {
    contentType: "application/octet-stream",
  });
  await fs.mkdir("/dir", { recursive: true });
  assert.deepEqual(await fs.readdir("/dir"), ["file.txt"]);
  await fs.rename("/old.txt", "/new.txt");
  await fs.copyFile("/new.txt", "/copy.txt");
  await fs.rm("/new.txt", { force: true });
  assert.deepEqual(
    calls.map((call) => call.method),
    ["GET", "GET", "PUT", "PUT", "MKCOL", "PROPFIND", "MOVE", "COPY", "DELETE"],
  );
  assert.equal(calls[3].type, "application/octet-stream");
  assert.equal(calls[3].duplex, "half");
  assert.equal(calls[6].destination, "https://shell.example/fs/new.txt");
  assert.equal(calls[7].destination, "https://shell.example/fs/copy.txt");
});

test("parseWebDAVMultiStatus ignores non-200 propstats", () => {
  assert.deepEqual(
    parseWebDAVMultiStatus(
      `
      <D:multistatus xmlns:D="DAV:">
        <D:response>
          <D:href>/dav/hidden.txt</D:href>
          <D:propstat>
            <D:prop><D:getcontentlength>9</D:getcontentlength></D:prop>
            <D:status>HTTP/1.1 404 Not Found</D:status>
          </D:propstat>
        </D:response>
      </D:multistatus>
    `,
      "/dav",
    ),
    [],
  );
});
