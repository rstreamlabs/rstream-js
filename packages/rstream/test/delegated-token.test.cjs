// See LICENSE file in the project root for license information.

const test = require("node:test");
const assert = require("node:assert/strict");
const { RstreamClient } = require("../dist/index.js");

test("delegation uses only the configured Control plane with the caller's exact requested grants", async () => {
  const calls = [];
  const client = new RstreamClient({ apiUrl: "https://managed.example.test", credentials: { token: "source" }, fetch: async (target, options) => {
    calls.push(JSON.parse(options.body));
    assert.equal(target.href, "https://managed.example.test/api/tokens");
    assert.equal(options.headers.get("authorization"), "Bearer source");
    assert.equal(options.redirect, "manual");
    assert.equal(options.method, "POST");
    return Response.json({token:"delegated"});
  } });
  for (const permissions of [[], null, ["tunnels.resources.read-only"]]) {
    const params = { permissions, expires_in: 20, resources: { tunnels: {projects:["project"], scopes:{clients:{list:false}, tunnels:{list:{select:{id:true}}}}} } };
    assert.deepEqual(await client.tokens.create(params), {token:"delegated"});
    assert.deepEqual(calls.at(-1), params);
  }
  for (const params of [{}, {permissions:[],expires_in:3601}, {permissions:[],metadata:"unknown"}]) await assert.rejects(client.tokens.create(params));
  await assert.rejects(client.tokens.create({permissions:[]}, {signal:AbortSignal.abort()}));
  assert.equal(calls.length, 3);
});

test("delegation preserves server rejection and rejects an empty response token", async () => {
  for (const status of [401,403]) {
    const client = new RstreamClient({credentials:{token:"source"},fetch:async () => Response.json({}, {status})});
    await assert.rejects(client.tokens.create({permissions:[]}), {status});
  }
  const client = new RstreamClient({credentials:{token:"source"},fetch:async () => Response.json({token:""})});
  await assert.rejects(client.tokens.create({permissions:[]}));
});
