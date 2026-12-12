// See LICENSE file in the project root for license information.

import type { ClientFilter } from "./client";
import type { ListedClient } from "./client";
import type { ListedTunnel } from "./tunnel";
import type { TunnelFilter } from "./tunnel";
import type { WsEvent } from "./event";

export interface InventoryFilters {
  clients?: ClientFilter;
  tunnels?: TunnelFilter;
}

export interface InventorySnapshot {
  clients: ListedClient[];
  tunnels: ListedTunnel[];
  stale: boolean;
}

export function inventoryURL(address: string, filters?: InventoryFilters): URL {
  const url = new URL(address);
  if (filters) url.searchParams.set("params", JSON.stringify(filters));
  return url;
}

function applyRow<T extends { id?: string }>(
  rows: T[],
  row: T,
  deleted: boolean,
): T[] {
  if (!row.id) throw new Error("Engine inventory change has no ID.");
  if (deleted) return rows.filter((item) => item.id !== row.id);
  const position = rows.findIndex((item) => item.id === row.id);
  if (position === -1) return [...rows, row];
  const result = rows.slice();
  result[position] = row;
  return result;
}

export function reduceInventory(
  previous: InventorySnapshot | undefined,
  event: WsEvent,
  filters?: InventoryFilters,
): InventorySnapshot | undefined {
  const clients = !!filters?.clients || !filters?.tunnels;
  const tunnels = !!filters?.tunnels || !filters?.clients;
  if (event.type === "state.initial")
    return {
      clients: clients ? event.object.clients : [],
      tunnels: tunnels ? event.object.tunnels : [],
      stale: false,
    };
  switch (event.type) {
    case "client.created":
    case "client.updated":
    case "client.deleted":
      if (!clients) return previous;
      if (!previous || previous.stale)
        throw new Error("Client change precedes the initial snapshot.");
      return {
        ...previous,
        clients: applyRow(
          previous.clients,
          event.object,
          event.type === "client.deleted",
        ),
      };
    case "tunnel.created":
    case "tunnel.updated":
    case "tunnel.deleted":
      if (!tunnels) return previous;
      if (!previous || previous.stale)
        throw new Error("Tunnel change precedes the initial snapshot.");
      return {
        ...previous,
        tunnels: applyRow(
          previous.tunnels,
          event.object,
          event.type === "tunnel.deleted",
        ),
      };
    default:
      return previous;
  }
}
