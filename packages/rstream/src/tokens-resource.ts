// See LICENSE file in the project root for license information.

import { authTokenTunnelsScopesSchema } from "./auth-token";
import { authTokenResourcesSchema } from "./auth-token";
import { clientCredentialsSchema } from "./auth";
import { clientSchema } from "./client";
import { createClientCredentialsToken } from "./auth";
import { isClientCredentials } from "./auth";
import { isTokenCredentials } from "./auth";
import { readEnvironment } from "./environment";
import { tokenCredentialsSchema } from "./auth";
import { tunnelSchema } from "./tunnel";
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

const engineGrantSchema = z
  .object({
    projectId: z
      .string()
      .regex(/^[A-Za-z0-9._-]{1,128}$/)
      .refine((id) => id !== "-"),
    listClients: z
      .union([z.boolean(), z.array(clientSchema.keyof()).min(1)])
      .optional(),
    listTunnels: z
      .union([z.boolean(), z.array(tunnelSchema.keyof()).min(1)])
      .optional(),
    createTunnels: authTokenTunnelsScopesSchema.shape.create,
    connectStreams: z.boolean().optional(),
    expiresInSeconds: z.number().int().min(1).max(3600).default(60),
  })
  .strict()
  .refine(
    (grant) =>
      grant.listClients ||
      grant.listTunnels ||
      grant.createTunnels ||
      grant.connectStreams,
    "Select at least one Engine action.",
  );

export type EngineTokenGrant = z.input<typeof engineGrantSchema>;

function listScope(fields: boolean | string[] | undefined) {
  return Array.isArray(fields)
    ? { select: Object.fromEntries(fields.map((field) => [field, true])) }
    : (fields ?? false);
}

export class RstreamTokensResource {
  constructor(
    private readonly client: RstreamClient,
    private readonly managed = false,
  ) {}

  async issue(
    grant: EngineTokenGrant,
    options: { signal?: AbortSignal } = {},
  ): Promise<{ token: string }> {
    options.signal?.throwIfAborted();
    const {
      projectId,
      listClients,
      listTunnels,
      createTunnels,
      connectStreams,
      expiresInSeconds,
    } = engineGrantSchema.parse(grant);
    const permissions = [
      ...(listClients || listTunnels ? ["tunnels.resources.read-only"] : []),
      ...(createTunnels ? ["tunnels.tunnels.create-delete"] : []),
      ...(connectStreams ? ["tunnels.streams.create-delete"] : []),
    ];
    const resources = authTokenResourcesSchema.parse({
      tunnels: {
        projects: [projectId],
        scopes: {
          clients: { list: listScope(listClients) },
          tunnels: {
            list: listScope(listTunnels),
            ...(createTunnels ? { create: createTunnels } : {}),
            ...(connectStreams ? { connect: true } : {}),
          },
        },
      },
    });
    const credentials = this.client.credentials;
    if (isClientCredentials(credentials)) {
      return createClientCredentialsToken(
        clientCredentialsSchema.strict().parse(credentials),
        {
          claims: { permissions, resources },
          expiresInSeconds,
        },
      );
    }
    if (
      !isTokenCredentials(credentials) ||
      !tokenCredentialsSchema.strict().safeParse(credentials).success
    ) {
      throw new Error("Configure an application key or a managed bearer.");
    }
    if (!this.managed && !readEnvironment().apiUrl) {
      throw new Error(
        "Set RSTREAM_API_URL for the bearer authorized to delegate.",
      );
    }
    const url = new URL(this.client.apiUrl);
    if (url.protocol !== "https:" || url.username || url.password) {
      throw new Error("Token issuance requires an HTTPS API URL.");
    }
    return this.create(
      { permissions, resources, expires_in: expiresInSeconds },
      options,
    );
  }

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
    return z.object({ token: z.string().trim().min(1) }).parse(response);
  }
}
