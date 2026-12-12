# `@rstreamlabs/tunnels`

rstream engines authenticate connected agents and route traffic through their tunnels. This package lets an application query and control that runtime through the Engine HTTP API, without opening a native agent connection.

Use this package when code needs operational tunnel state rather than the
runtime tunnel protocol itself: list clients and tunnels, watch engine events,
validate webhooks, mint scoped tunnel tokens, derive TURN credentials, and work
with WebTTY tunnel metadata.

For hosted Control plane operations, use
[`@rstreamlabs/rstream`](https://github.com/rstreamlabs/rstream-js/blob/main/packages/rstream/README.md). For creating and serving
bytestream tunnels from Node.js, use
[`@rstreamlabs/runtime`](https://github.com/rstreamlabs/rstream-js/blob/main/packages/runtime/README.md).

## Install

```sh
npm install @rstreamlabs/tunnels
```

## Client Setup

Connect directly to a known engine, which is the common self-hosted shape:

```ts
import { RstreamTunnelsClient } from "@rstreamlabs/tunnels";

const client = new RstreamTunnelsClient({
  credentials: { token: process.env.RSTREAM_AUTHENTICATION_TOKEN! },
  engine: process.env.RSTREAM_ENGINE!,
});

const tunnels = await client.tunnels.list();
const clients = await client.clients.list();
```

For hosted projects, provide `projectEndpoint` and let the SDK resolve the
engine through the Control plane API:

```ts
import { RstreamTunnelsClient } from "@rstreamlabs/tunnels";

const client = new RstreamTunnelsClient({
  credentials: { token: process.env.RSTREAM_AUTHENTICATION_TOKEN! },
  projectEndpoint: "project-endpoint",
});

const engine = await client.getEngine();
const tunnels = await client.tunnels.list();
```

Application credentials are supported for backend integrations that should mint
short-lived engine tokens on demand:

```ts
const client = new RstreamTunnelsClient({
  credentials: {
    clientId: process.env.RSTREAM_CLIENT_ID!,
    clientSecret: process.env.RSTREAM_CLIENT_SECRET!,
  },
  projectEndpoint: "project-endpoint",
});

const tunnels = await client.tunnels.list();
```

When application credentials are used with an explicit `engine`, also provide
`projectId` or `workspaceId` so locally signed engine tokens are scoped. Call
`await client.close()` when the backend finishes using the client.

## Tunnel and Client Inventory

```ts
const tunnels = await client.tunnels.list({
  filters: {
    labels: {
      env: "prod",
    },
  },
});

const clients = await client.clients.list();
```

Schemas and TypeScript types are exported for clients, tunnels, stream
summaries, and engine events.

List responses and watch inventory use `ListedClient` and `ListedTunnel`.
Their fields are optional because a list scope may select only part of an
object. Check a field before using it, or request it in the list scope. The
full `Client` and `Tunnel` models remain available for complete objects;
webhook payloads continue to use their full schemas.

Use `clients.get(id)` or `tunnels.get(id)` to read one full record.
Both use the same list permission and return a 404 error for an empty match.
For credentials that select only some fields, use `list({ filters: { id }, limit: 1 })`.

Managed engines apply `resources.tunnels.scopes.clients.list`
and `resources.tunnels.scopes.tunnels.list` independently. Each accepts
`true`, `false`, or `{ filters, select }`. A denied REST list returns 403;
watch snapshots contain an empty array for that category while authorized
categories remain usable. Omitting client scopes preserves legacy client
visibility. Scope checks are enforced by the engine for both REST and watch
responses.

## Watch Streams

A Node.js service can follow the latest visible inventory with its Engine credentials:

```ts
for await (const snapshot of client.watchInventory({
  filters: { tunnels: { status: "online" } },
  signal,
})) {
  registry.replaceTunnels(snapshot.tunnels, snapshot.stale);
}
```

Use `filters.clients` to follow clients, or omit `filters` to follow both.
On interruption the last view becomes stale. A fresh Engine snapshot replaces
it on reconnect. A slow reader receives the latest view. Breaking the loop
closes the stream. See the [list](https://github.com/rstreamlabs/rstream-js/tree/main/packages/tunnels/examples/api-list-inventory)
and [watch](https://github.com/rstreamlabs/rstream-js/tree/main/packages/tunnels/examples/api-watch-tunnels)
examples. Run either with Node.js and the usual `RSTREAM_ENGINE` and `RSTREAM_AUTHENTICATION_TOKEN` environment variables.

Use [watch live Engine state](https://github.com/rstreamlabs/rstream-js/blob/main/docs/browser/000-watch.md) to mint a
read-only watch token and connect from Node.js using WebSocket, or follow
the browser setup with SSE. A watch token has a short lifetime and
explicit list scopes. Use the issuing backend credential for REST
operations, and the scoped token for the watch endpoint.

Treat each `state.initial` as a replacement, including snapshots
received during an existing connection. Use selected IDs when applying
deltas and reconnect with a new token.

## Scoped Auth Tokens

Use the application-credential client from [Client Setup](#client-setup)
to mint a short-lived Engine token with `auth.createAuthToken()`. Scope
delegated tunnel access with `resources.tunnels`.

```ts
const { token } = await client.auth.createAuthToken({
  expires_in: 60,
  resources: {
    tunnels: {
      scopes: {
        tunnels: {
          list: { select: { id: true, name: true, protocol: true } },
          connect: { params: { path: { regex: "^/api" } } },
        },
      },
    },
  },
});
```

When the client is configured with `projectEndpoint` or `projectId`, scope-only
tunnel resources are project-scoped by default. Pass `projectScoped: false`
only when a global scope-only tunnel resource is intentional.

## TURN Credentials

The package supports the same TURN credential paths as the platform:

- issuance at the configured Engine for certificate-only or Engine-only access
- managed API issuance for a project ID or endpoint
- local derivation from a personal access token
- local derivation from application credentials

```ts
import { createTURNCredentials } from "@rstreamlabs/tunnels";

const turn = await createTURNCredentials({
  credentials: {
    clientId: process.env.RSTREAM_CLIENT_ID!,
    clientSecret: process.env.RSTREAM_CLIENT_SECRET!,
  },
  projectEndpoint: "project-endpoint",
  turnDomain: "regional.example.rstream.test",
  turnRealm: "global.example.rstream.test",
  ttlSeconds: 600,
});
```

TURN credentials are short-lived. `ttlSeconds` is optional, defaults to 600 for
local derivation, and must be an integer between 1 and 3600 seconds. PAT-backed
credentials are additionally capped by the PAT expiration. `turnDomain` is the
relay hostname used in ICE URLs; `turnRealm` is the authentication scope used
for key derivation. A regional relay can belong to a different global realm.

Automatic mode uses explicit or cached relay metadata for local derivation.
It can use an expiring PAT locally when the token indicates
`turn.relay.allocate`. Older tokens may lack this information and require
an issuer. An Engine-only bearer or a client certificate uses the Engine
directly when local derivation is unavailable. To allow managed issuance with a bearer,
set `apiUrl` or provide `controlPlaneCredentials`. The `"engine"` mode
uses a configured or previously resolved Engine address.

Use `mode: "local"` to require offline derivation. An application also needs
`serverPublicKeyHex`. The `"app"` and `"pat"` modes select a derivation method
and can look up missing metadata. The `"engine"` and `"api"` modes select a
single issuer.

## Webhooks

Validate signed webhook payloads with constant-time signature comparison and
schema parsing. Webhook parsing accepts lifecycle events only; stream summaries
and connection logs use the separate project log event schema.

```ts
const event = await client.webhooks.event(
  rawBody,
  request.headers.get("rstream-signature")!,
  process.env.WEBHOOK_SECRET!,
);

console.log(event.type);
```

For a receiving backend, verify the signature before touching the JSON payload
and use the event id as the idempotency key.

```ts
import { RstreamWebhookResource } from "@rstreamlabs/tunnels";
import { type WebhookEvent } from "@rstreamlabs/tunnels";

const webhooks = new RstreamWebhookResource();

declare function markOnline(
  eventId: string,
  resourceId: string,
  labels: Record<string, string>,
): Promise<void>;

declare function markOffline(
  eventId: string,
  resourceId: string,
  labels: Record<string, string>,
): Promise<void>;

async function handleLifecycleEvent(event: WebhookEvent): Promise<void> {
  if (!event.id) throw new Error("Missing webhook event id.");
  switch (event.type) {
    case "client.created":
    case "tunnel.created":
      await markOnline(event.id, event.object.id, event.object.labels ?? {});
      return;
    case "client.deleted":
    case "tunnel.deleted":
      await markOffline(event.id, event.object.id, event.object.labels ?? {});
      return;
  }
}

export async function receiveWebhook(request: Request) {
  const rawBody = Buffer.from(await request.arrayBuffer());
  const signature = request.headers.get("rstream-signature");
  if (!signature) throw new Error("Missing webhook signature.");
  const event = await webhooks.event(
    rawBody,
    signature,
    process.env.WEBHOOK_SECRET!,
  );
  await handleLifecycleEvent(event);
}
```

## Project Log Events

Use `streamSummarySchema` for connection log entries returned by the Engine API.
The `request.entry.kind` field distinguishes published access from private
rstream dials; `formatStreamAccessPath` returns the dashboard-safe label for
that value.

```ts
import { formatStreamAccessPath } from "@rstreamlabs/tunnels";
import { streamSummarySchema } from "@rstreamlabs/tunnels";

const summary = streamSummarySchema.parse(payload);

console.log(formatStreamAccessPath(summary.request.entry));
```

For local receiver tests, the SDK exposes the same signing primitives used by
the CLI and Engine dispatcher:

```ts
import { buildWebhookHeaders } from "@rstreamlabs/tunnels";
import { generateWebhookSigningSecret } from "@rstreamlabs/tunnels";
import { type WebhookEvent } from "@rstreamlabs/tunnels";

const secret = generateWebhookSigningSecret();
const event: WebhookEvent & { id: string } = {
  id: "evt_test",
  type: "tunnel.created",
  created_at: new Date().toISOString(),
  object: {
    id: "tunnel_test",
    client_id: "client_test",
    status: "online",
    labels: {
      device: "device_123",
    },
  },
};
const body = JSON.stringify(event);
const headers = buildWebhookHeaders(body, event, secret, {
  deliveryId: "del_test",
  webhookId: "we_test",
});

await fetch("http://localhost:3000/api/rstream/webhook", {
  body,
  headers: {
    "content-type": "application/json",
    ...headers,
  },
  method: "POST",
});
```

Run the [signed forwarding example](https://github.com/rstreamlabs/rstream-js/tree/main/packages/tunnels/examples/webhooks)
against your test receiver. The CLI command `rstream events --webhook` uses the
same request body and header contract.

## WebTTY Helpers

Use `parseWebTTYServers()` to derive WebTTY server metadata from tunnel
inventory.

```ts
import { parseWebTTYServers } from "@rstreamlabs/tunnels";

const servers = parseWebTTYServers(await client.tunnels.list());
```

WebTTY server metadata includes advertised capabilities such as `exec` and
`fs`. Older servers that do not advertise capabilities are treated as
`exec`-only with the execution path `/`.

## OpenAPI Document

The package exports the Engine API OpenAPI document from the main entrypoint
and from the `@rstreamlabs/tunnels/openapi` subpath. The bundled reference is a
snapshot of the Engine's native `GET /api/openapi.json` response. Use that
endpoint on the selected Engine to inspect the contract for its running version.

```ts
import { engineOpenApiDocument } from "@rstreamlabs/tunnels/openapi";

console.log(engineOpenApiDocument.info.title);
```

## Environment Variables

| Variable                        | Purpose                                                         |
| ------------------------------- | --------------------------------------------------------------- |
| `RSTREAM_API_URL`               | Control plane API URL used for managed project resolution.      |
| `RSTREAM_ENGINE`                | Engine endpoint used when no engine is provided explicitly.     |
| `RSTREAM_AUTHENTICATION_TOKEN`  | Bearer token used when credentials are not provided explicitly. |
| `RSTREAM_REGION`                | Authorized region to select for a managed project.              |
| `RSTREAM_CONTROL_PLANE_HEADERS` | Additional Control plane request headers as a JSON object.      |

## Certificate-only Engine access

Node.js clients may reuse a certificate identity for Engine inventory, TURN
issuance and SSE watch streams:

```ts
const client = new RstreamTunnelsClient({
  engine: "<project-engine-host>:443",
  tls: { cert: deviceCertificatePEM, key: devicePrivateKeyPEM },
});
try {
  const turn = await client.turn.createCredentials({ ttlSeconds: 600 });
  const tunnels = await client.tunnels.list();
} finally {
  await client.close();
}
```

Grant the enrolled credential `turn.credentials.create` and the required Engine
permissions, restricted to its project. Do not also pass token credentials.
The client anonymously discovers `/.well-known/rstream/engine` and caches its
project-bound HTTPS `mtlsApiUrl` in memory, normally for one hour. Discovery uses
verified server TLS without the certificate, cookies, Control plane headers or
redirects. Optional `mtlsApiUrl` config provides an explicit deployment override;
no shared YAML change is required. The ordinary browser host never requests a
client certificate. Browser/token behavior is unchanged.

Node.js uses HTTPS/TCP. Certificate watch streams use SSE with this reusable
client; the WebSocket watch adapter rejects certificate mode. The Engine itself
also implements HTTP/3, which the Go SDK supports for API/SSE calls.

Automatic TURN mode prefers eligible local PAT/APP derivation with known relay
metadata, then the Control plane, and finally the configured Engine on network
unavailability or HTTP 502/503/504. Certificate mode goes directly to Engine.
Auth, TLS verification, schema, throttling and caller cancellation errors never
cause fallback. Explicit `api`, `engine`, `pat` and `app` modes remain available.
The default total budget is ten seconds; the automatic Control plane phase gets
at most five seconds. APP API proofs are locally signed with issuance-only rights.

Both managed APIs return `{username, credential, urls, ttl}`; TTL is effective
remaining seconds, clipped to all backing-proof expirations. Issuance needs
`turn.credentials.create`; local derivation needs `turn.relay.allocate`. Relay
membership, scope, revocation and quotas are still checked. Treat the returned
username/password as opaque and renew before expiry. See the shared PAT/APP
fixtures and real HTTPS tests in `test/mtls.test.cjs`.

## Development

```sh
npm --workspace @rstreamlabs/tunnels run test
npm --workspace @rstreamlabs/tunnels run type-check
npm --workspace @rstreamlabs/tunnels run lint
npm --workspace @rstreamlabs/tunnels run build
```

## Building

`npm run build` emits declarations with TypeScript before bundling them. This
keeps inferred schema property order deterministic; per-module declaration
emission during asynchronous bundling can otherwise change published archive
bytes between identical builds. `.generated/types/` is temporary build output. The watch
command continues to infer declarations directly for development.
