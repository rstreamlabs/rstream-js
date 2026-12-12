// See LICENSE file in the project root for license information.

import { RstreamTunnelsClient } from "@rstreamlabs/tunnels";

const client = new RstreamTunnelsClient();
try {
  const abort = new AbortController();
  const stop = () => abort.abort();
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  try {
    for await (const snapshot of client.watchInventory({ filters: { tunnels: { status: "online" } }, signal: abort.signal })) {
      console.log(JSON.stringify({ stale: snapshot.stale, tunnels: snapshot.tunnels }));
    }
  } finally {
    process.off("SIGINT", stop);
    process.off("SIGTERM", stop);
  }
} finally {
  await client.close();
}
