// See LICENSE file in the project root for license information.

import { RstreamTunnelsClient } from "@rstreamlabs/tunnels";

const client = new RstreamTunnelsClient();
try {
  const filters = { status: "online" };
  const [clients, tunnels] = await Promise.all([client.clients.list({ filters }), client.tunnels.list({ filters })]);
  console.log(JSON.stringify({ clients, tunnels }, null, 2));
} finally {
  await client.close();
}
