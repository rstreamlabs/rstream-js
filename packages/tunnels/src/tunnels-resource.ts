// See LICENSE file in the project root for license information.

import { getInventoryRecord } from "./inventory-record";
import { listTunnelsResponseSchema } from "./tunnel";
import { tunnelSchema } from "@rstreamlabs/rstream/tunnel";
import type { ListTunnelsParams } from "./tunnel";
import type { ListTunnelsResponse } from "./tunnel";
import type { RstreamTunnelsClient } from "./tunnels";
import type { Tunnel } from "@rstreamlabs/rstream/tunnel";

export class RstreamTunnelsResource {
  private readonly client: RstreamTunnelsClient;

  constructor(client: RstreamTunnelsClient) {
    this.client = client;
  }

  public async list(params?: ListTunnelsParams): Promise<ListTunnelsResponse> {
    const path =
      params === undefined
        ? "/tunnels"
        : `/tunnels?params=${encodeURIComponent(JSON.stringify(params))}`;
    const response = await this.client.request<unknown>(path, {
      method: "GET",
    });
    return listTunnelsResponseSchema.parse(response);
  }

  public async get(id: string): Promise<Tunnel> {
    return getInventoryRecord("Tunnel", id, tunnelSchema, (target) =>
      this.list({ filters: { id: target }, limit: 1 }),
    );
  }
}

export { RstreamTunnelsResource as RstreamTunnelsRessource };
