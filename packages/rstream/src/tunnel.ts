// See LICENSE file in the project root for license information.

import * as z from "zod";

export const httpCorsSchema = z.object({
  allowed_origins: z.array(z.string()),
  allowed_methods: z.array(z.string()).optional(),
  allowed_headers: z.array(z.string()).optional(),
  exposed_headers: z.array(z.string()).optional(),
  allow_credentials: z.boolean().optional(),
  max_age: z.number().int().min(0).max(86400).optional(),
});

export type HTTPCORS = z.infer<typeof httpCorsSchema>;

export const tunnelSchema = z.object({
  client_id: z.string(),
  user_id: z.string().optional(),
  workspace_id: z.string().optional(),
  project_id: z.string().optional(),
  cluster_id: z.string().optional(),
  plan: z.string().optional(),
  provider: z.string().optional(),
  region: z.string().optional(),
  status: z.enum(["online", "offline"]),
  id: z.string(),
  creation_date: z.union([z.string().datetime(), z.date()]).optional(),
  name: z.string().optional(),
  type: z.enum(["bytestream", "datagram"]).optional(),
  publish: z.boolean().optional(),
  protocol: z.enum(["tls", "tcp", "dtls", "quic", "http", "webtty"]).optional(),
  labels: z.record(z.string(), z.string()).optional(),
  geo_ip: z.array(z.string()).optional(),
  trusted_ips: z.array(z.string()).optional(),
  host: z.string().optional(),
  hostname: z.string().optional(),
  port: z.number().int().min(1).max(65535).optional(),
  tls_mode: z.enum(["passthrough", "terminated"]).optional(),
  tls_alpns: z.array(z.string()).optional(),
  tls_min_version: z.string().optional(),
  tls_ciphers: z.array(z.string()).optional(),
  mtls_auth: z.boolean().optional(),
  http_cors: httpCorsSchema.optional(),
  http_version: z.enum(["http/1.1", "h2", "h2c", "h3"]).optional(),
  http_use_tls: z.boolean().optional(),
  upstream_tls: z.boolean().optional(),
  datagram_guaranteed_delivery: z.boolean().optional(),
  token_auth: z.boolean().optional(),
  guest_auth: z
    .enum([
      "none",
      "email",
      "google_workspace",
      "github_org",
      "microsoft_tenant",
      "password",
    ])
    .optional(),
  rstream_auth: z.boolean().optional(),
  challenge_mode: z.boolean().optional(),
});

export type Tunnel = z.infer<typeof tunnelSchema>;
