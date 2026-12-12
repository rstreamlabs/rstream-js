// See LICENSE file in the project root for license information.

const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { test } = require("node:test");
const { RstreamTunnelsClient } = require("../../dist/index.js");

test("read a live tunnel and its owner by their assigned IDs", async () => {
  const engine = process.env.RSTREAM_ENGINE;
  const token = process.env.RSTREAM_AUTHENTICATION_TOKEN;
  const id = process.env.RSTREAM_INVENTORY_E2E_TUNNEL_ID;
  assert.ok(
    engine && token && id,
    "Configure an Engine, token and active tunnel ID",
  );
  const client = new RstreamTunnelsClient({ engine, credentials: { token } });
  try {
    const tunnel = await client.tunnels.get(id);
    assert.equal(tunnel.id, id);
    assert.equal(
      (await client.clients.get(tunnel.client_id)).id,
      tunnel.client_id,
    );
    for (const resource of [client.tunnels, client.clients]) {
      await assert.rejects(resource.get(randomUUID()), { status: 404 });
    }
  } finally {
    await client.close();
  }
});
