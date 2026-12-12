// See LICENSE file in the project root for license information.

const test = require("node:test");
const assert = require("node:assert/strict");
const { RstreamClient } = require("../dist/index.js");

test("delegation uses only the configured Control plane with the caller's exact requested grants", async () => {
  const calls = [];
  const client = new RstreamClient({
    apiUrl: "https://managed.example.test",
    credentials: { token: "source" },
    fetch: async (target, options) => {
      calls.push(JSON.parse(options.body));
      assert.equal(target.href, "https://managed.example.test/api/tokens");
      assert.equal(options.headers.get("authorization"), "Bearer source");
      assert.equal(options.redirect, "manual");
      assert.equal(options.method, "POST");
      return Response.json({ token: "delegated" });
    },
  });
  for (const permissions of [[], null, ["tunnels.resources.read-only"]]) {
    const params = {
      permissions,
      expires_in: 20,
      resources: {
        tunnels: {
          projects: ["project"],
          scopes: {
            clients: { list: false },
            tunnels: { list: { select: { id: true } } },
          },
        },
      },
    };
    assert.deepEqual(await client.tokens.create(params), {
      token: "delegated",
    });
    assert.deepEqual(calls.at(-1), params);
  }
  for (const params of [
    {},
    { permissions: [], expires_in: 3601 },
    { permissions: [], metadata: "unknown" },
  ])
    await assert.rejects(client.tokens.create(params));
  await assert.rejects(
    client.tokens.create({ permissions: [] }, { signal: AbortSignal.abort() }),
  );
  assert.equal(calls.length, 3);
});

test("delegation preserves server rejection and rejects an empty response token", async () => {
  for (const status of [401, 403]) {
    const client = new RstreamClient({
      credentials: { token: "source" },
      fetch: async () => Response.json({}, { status }),
    });
    await assert.rejects(client.tokens.create({ permissions: [] }), { status });
  }
  const client = new RstreamClient({
    credentials: { token: "source" },
    fetch: async () => Response.json({ token: "" }),
  });
  await assert.rejects(client.tokens.create({ permissions: [] }));
});

test("the same Engine grant is signed offline or delegated without expanding scopes", async () => {
  const { privateKey, publicKey } = require("node:crypto").generateKeyPairSync(
    "ec",
    { namedCurve: "secp521r1" },
  );
  const credentials = {
    clientId: "backend",
    clientSecret: privateKey
      .export({ format: "der", type: "pkcs8" })
      .toString("hex"),
  };
  const calls = [];
  const fetch = async (target, options) => {
    calls.push(JSON.parse(options.body));
    return Response.json({ token: "delegated" });
  };
  const local = new RstreamClient({ credentials, fetch });
  const managed = new RstreamClient({
    credentials: { token: "parent" },
    fetch,
  });
  for (const grant of [
    { projectId: "p", listTunnels: ["id", "name"] },
    {
      projectId: "p",
      listClients: ["id"],
      createTunnels: true,
      connectStreams: true,
      expiresInSeconds: 12,
    },
  ]) {
    const { token } = await local.tokens.issue(grant);
    const claims = require("jsonwebtoken").verify(token, publicKey, {
      algorithms: ["ES512"],
    });
    assert.equal(claims.clientId, "backend");
    assert.equal(claims.exp - claims.iat, grant.expiresInSeconds ?? 60);
    assert.deepEqual(claims.resources.tunnels.projects, ["p"]);
    assert.equal(
      claims.resources.tunnels.scopes[grant.listTunnels ? "clients" : "tunnels"]
        .list,
      false,
    );
    assert.deepEqual(await managed.tokens.issue(grant), { token: "delegated" });
    assert.deepEqual(calls.at(-1), {
      permissions: claims.permissions,
      resources: claims.resources,
      expires_in: claims.exp - claims.iat,
    });
  }
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0].permissions, ["tunnels.resources.read-only"]);
  assert.deepEqual(calls[0].resources.tunnels.scopes.tunnels.list, {
    select: { id: true, name: true },
  });
  for (const grant of [
    {},
    { listTunnels: [] },
    { listClients: ["unknown"] },
    { connectStreams: true, expiresInSeconds: 0 },
  ]) {
    await assert.rejects(managed.tokens.issue({ projectId: "p", ...grant }));
  }
  const grant = { projectId: "p", listClients: true };
  await assert.rejects(
    local.tokens.issue(grant, { signal: AbortSignal.abort() }),
  );
  for (const invalid of [
    { ...credentials, token: "other" },
    { ...credentials, clientSecret: "invalid" },
  ]) {
    await assert.rejects(
      new RstreamClient({ credentials: invalid, fetch }).tokens.issue(grant),
    );
  }
  assert.equal(calls.length, 2);
});

test("environment-only Engine bearers are never sent to an inferred origin", async (t) => {
  const saved = { ...process.env };
  t.after(() => {
    process.env = saved;
  });
  process.env.RSTREAM_AUTHENTICATION_TOKEN = "device";
  delete process.env.RSTREAM_API_URL;
  const grant = { projectId: "p", listTunnels: true };
  const calls = [];
  const client = new RstreamClient({
    fetch: async (target) => {
      calls.push(target.href);
      return Response.json({}, { status: 403 });
    },
  });
  await assert.rejects(client.tokens.issue(grant), /RSTREAM_API_URL/);
  process.env.RSTREAM_API_URL = "https://managed.test";
  await assert.rejects(client.tokens.issue(grant), { status: 403 });
  assert.deepEqual(calls, ["https://managed.test/api/tokens"]);
});
