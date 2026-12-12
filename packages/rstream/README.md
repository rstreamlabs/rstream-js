# `@rstreamlabs/rstream`

The rstream Control plane manages the accounts and projects used to configure application connectivity. This package calls those hosted APIs from JavaScript or TypeScript; it is separate from the engine that carries tunnel traffic.

Use this package when code needs to call the hosted rstream API at
`https://rstream.io`: account context, managed tunnel project discovery, project
endpoint resolution, and managed TURN credential issuance. It does not open the
tunnel runtime protocol itself.

For Engine HTTP API operations, use
[`@rstreamlabs/tunnels`](https://github.com/rstreamlabs/rstream-js/blob/main/packages/tunnels/README.md). For Node.js tunnel creation and
private dialing, use [`@rstreamlabs/runtime`](https://github.com/rstreamlabs/rstream-js/blob/main/packages/runtime/README.md).

## Install

```sh
npm install @rstreamlabs/rstream
```

## Authentication

The client accepts either a bearer token or application credentials.

```ts
import { RstreamClient } from "@rstreamlabs/rstream";

const client = new RstreamClient({
  credentials: { token: process.env.RSTREAM_AUTHENTICATION_TOKEN! },
});
```

Application credentials are signed locally into a short-lived app token before
the Control plane request is sent:

```ts
import { RstreamClient } from "@rstreamlabs/rstream";

const client = new RstreamClient({
  credentials: {
    clientId: process.env.RSTREAM_CLIENT_ID!,
    clientSecret: process.env.RSTREAM_CLIENT_SECRET!,
  },
});
```

If credentials are not passed explicitly, the client reads
`RSTREAM_AUTHENTICATION_TOKEN` from the process environment. `RSTREAM_API_URL`
can override the default hosted API URL.

## Issue an Engine token

A trusted service can grant read access to selected fields for one project.
The recipient of this token can list tunnel IDs and names for one minute.

```ts
const { token } = await client.tokens.issue({
  projectId,
  listTunnels: ["id", "name"],
  expiresInSeconds: 60,
});
```

With application credentials, the SDK signs locally in Node.js. With a managed
bearer, it requests delegation from the Control plane. Delegation requires
`account.tokens.create` and is limited by the caller's permissions, resources
and lifetime. When using an environment bearer, set `RSTREAM_API_URL` as well.

For explicit control, use `createClientCredentialsToken` for local signing
or `client.tokens.create({ permissions, resources, expires_in: 60 })` for
delegation. Keep application private keys on the server.

## Account Context

```ts
const whoami = await client.whoami();

console.log(whoami.id);
console.log(whoami.email);
```

Use `whoami()` for a user identity. Use `identity()` when application or
workspace credentials can represent a non-user principal. It returns
the credential's typed identity so callers can handle each owner kind.

## Managed Tunnel Projects

List managed tunnel projects:

```ts
const projects = await client.tunnels.projects.list({
  pageSize: 20,
  q: "prod",
});

for (const project of projects.projects) {
  console.log(project.endpoint, project.plan);
}
```

Resolve a project endpoint when an integration stores stable project slugs
instead of internal IDs:

```ts
const project =
  await client.tunnels.projects.resolveByEndpoint("project-endpoint");

console.log(project.id);
console.log(project.url);
```

## Lifecycle events and webhook destinations

Managed tunnel projects also expose durable lifecycle events through the
Control plane. This is the right surface when an integration needs to reconcile
resource creation and deletion after the fact. The examples below use the
authenticated `client` and the target project's ID as `projectId`:

```ts
const events = await client.tunnels.projects.listEvents(projectId, {
  eventType: "tunnel.created",
  timeline: "24h",
});
```

Control plane webhook management is a separate surface. Use it to create
destinations, rotate signing secrets, and inspect delivery attempts:

```ts
const webhook = await client.tunnels.projects.createWebhook(projectId, {
  name: "Lifecycle sink",
  destinationType: "webhook_endpoint",
  events: ["tunnel.created", "tunnel.deleted"],
  config: { url: "https://example.com/rstream/webhook" },
});
```

Store the returned signing secret in the receiver’s secret store. Keep it out of browser bundles and logs.

Webhook endpoint URLs must use HTTPS and must not contain credentials. Delivery
history is intentionally separate from project events: events describe what
happened in the project; deliveries describe one webhook endpoint's attempts,
HTTP status codes, responses, and retry state.

## Managed TURN Credentials

Managed TURN issuance is exposed through the Control plane API.

```ts
const turn = await client.tunnels.projects.createTurnCredentialsByEndpoint(
  "project-endpoint",
  { ttlSeconds: 600 },
);

console.log(turn.urls);
```

`ttlSeconds` is optional and must be an integer between 1 and 3600. The managed
TURN runtime rejects usernames whose remaining lifetime is greater than one
hour.

Use [`@rstreamlabs/tunnels`](https://github.com/rstreamlabs/rstream-js/blob/main/packages/tunnels/README.md) when you need local TURN
derivation from PAT or application credentials without calling the issuance
endpoint.

## Low-Level Requests

For a hosted API route without a dedicated method, call `request()` with
a path that begins with a single slash.

```ts
const payload = await client.request<unknown>("/api/whoami", {
  method: "GET",
});
```

The client prevents absolute or cross-origin request paths from being used
accidentally.

## Environment Variables

| Variable                        | Purpose                                                         |
| ------------------------------- | --------------------------------------------------------------- |
| `RSTREAM_API_URL`               | Control plane API URL. Defaults to `https://rstream.io`.        |
| `RSTREAM_AUTHENTICATION_TOKEN`  | Bearer token used when credentials are not provided explicitly. |
| `RSTREAM_CONTROL_PLANE_HEADERS` | Additional Control plane request headers as a JSON object.      |

Application credentials should normally be passed explicitly from backend
configuration rather than read from ambient process state.
Additional headers are intended for a separate deployment access layer;
authentication, forwarding, and hop-by-hop headers remain reserved.

## Development

```sh
npm --workspace @rstreamlabs/rstream run type-check
npm --workspace @rstreamlabs/rstream run lint
npm --workspace @rstreamlabs/rstream run build
```

Release builds emit declarations with TypeScript before bundling them, as in
the tunnels SDK. This makes inferred schema property order independent of
asynchronous module loading and keeps published files reproducible across
builds. `.generated/types/` is temporary output removed by `npm run clean`.
The watch command still infers declarations directly for development.
