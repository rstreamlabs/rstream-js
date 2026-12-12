// See LICENSE file in the project root for license information.

import { RstreamHTTPError } from "@rstreamlabs/rstream";
import type { ZodType } from "zod";

export async function getInventoryRecord<T>(
  kind: "Client" | "Tunnel",
  id: string,
  schema: ZodType<T>,
  list: (id: string) => Promise<ReadonlyArray<{ id?: string | undefined }>>,
): Promise<T> {
  const target = id.trim();
  if (!target) throw new Error(kind + " ID is required.");
  const rows = await list(target);
  const row = rows[0];
  if (!row) throw new RstreamHTTPError(404, kind + " not found.");
  if (rows.length !== 1 || (row.id !== undefined && row.id !== target))
    throw new Error("Unexpected inventory result for " + kind + " ID filter.");
  const result = schema.safeParse(row);
  if (!result.success)
    throw new Error(
      kind +
        " is missing required fields. Use list() to read projected inventory.",
      { cause: result.error },
    );
  return result.data;
}
