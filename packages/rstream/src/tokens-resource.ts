// See LICENSE file in the project root for license information.

import { authTokenResourcesSchema } from "./auth-token";
import { z } from "zod";
import type { RstreamClient } from "./rstream";

const delegatedTokenSchema = z
  .object({
    permissions: z.array(z.string().trim().min(1)).max(128).nullable(),
    resources: authTokenResourcesSchema.optional(),
    expires_in: z.number().int().min(1).max(3600).optional(),
  })
  .strict();

export type CreateDelegatedTokenParams = z.input<typeof delegatedTokenSchema>;

export class RstreamTokensResource {
  constructor(private readonly client: RstreamClient) {}
  async create(
    params: CreateDelegatedTokenParams,
    options: { signal?: AbortSignal } = {},
  ): Promise<{ token: string }> {
    options.signal?.throwIfAborted();
    const body = delegatedTokenSchema.parse(params);
    const response = await this.client.request<unknown>("/api/tokens", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: options.signal,
    });
    return z.object({ token: z.string().min(1) }).parse(response);
  }
}
