# @rstreamlabs/tunnels

## 4.3.0

### Minor Changes

- 10da636: Support guest-protected HTTP links, bounded creation grants and guest method summaries. The runtime requires a compatible 1.4.8 control channel.

### Patch Changes

- Updated dependencies [10da636]
  - @rstreamlabs/rstream@3.14.0

## 4.2.1

### Patch Changes

- 48aadde: Refresh the Engine OpenAPI reference for optional CLI update notices and temporary unavailability on SSE and WebSocket subscriptions.

## 4.2.0

### Minor Changes

- 9ac5be3: Export the native Engine OpenAPI document, including health, managed WebTTY, and typed TURN error responses.
- aceceef: Follow filtered client and tunnel inventories as async snapshots in Node.js and browsers. Share projection and update handling with the React hook.

### Patch Changes

- 1e8ab57: Read clients and tunnels by ID through the filtered Engine inventory.
- cb78ebe: Describe the tunnel fields and projected events returned by the Engine in the exported OpenAPI document.
- 6430f85: Derive TURN credentials locally when an expiring personal access token indicates relay allocation through its signed header or embedded permissions and the client has the relay settings.
- e537342: Use cached relay metadata for local TURN derivation and issue directly at the Engine when it is the only configured target. For managed issuance with a bearer, set `apiUrl` or `controlPlaneCredentials`.
- Updated dependencies [3c0d4bc]
  - @rstreamlabs/rstream@3.13.0

## 4.1.2

### Patch Changes

- edf91eb: Allow browser applications to bundle the React inventory hook and the Watch client without Node.js polyfills. Client credential signing stays on the server.
- Updated dependencies [edf91eb]
  - @rstreamlabs/rstream@3.12.2

## 4.1.1

### Patch Changes

- 86e7c60: Ship the updated package guides and integration examples with the npm distributions.
- Updated dependencies [86e7c60]
  - @rstreamlabs/rstream@3.12.1

## 4.1.0

### Minor Changes

- ef04d0e: Expose source credential, workspace ownership and authentication deadlines on
  WebTTY participants. Keep existing personal participant responses and forward
  compatible event payloads supported.

  Accept source-bound workspace Tokens in SSE/WebSocket inventory watchers through
  the shared credential schema. Preserve bounded lifetimes, list-only resources,
  and existing personal/application Token behavior without fabricating a user.

### Patch Changes

- Updated dependencies [ef04d0e]
- Updated dependencies [ef04d0e]
- Updated dependencies [ef04d0e]
  - @rstreamlabs/rstream@3.12.0

## 4.0.3

### Patch Changes

- Update compatible dependencies used by terminal sessions and the Node.js runtime.

## 4.0.2

### Patch Changes

- 4711c78: Add capability-gated, bounded detached WebTTY executions with a stable managed session identity. A reader can disconnect and an authorized participant can attach to the same execution without starting the command again.

  Explicit termination sends the protocol request and waits for the native process result; disconnect only releases the reader. Preserve the actual exit code and final output, keep unconfirmed results unknown, and bound captured output and termination waits. Older Engine and native capabilities are checked independently of authorization.

  React terminals forward attachment and managed execution options and expose the acknowledged session through `onSessionReady`. Unmounting disconnects the reader, and stopping one session leaves other readers active. Tunnel session schemas retain the execution deadline metadata.

## 4.0.1

### Patch Changes

- 3e80695: Require Zod 4.6.7 or later to reject oversized constrained collections before
  validating their elements (GHSA-mrhx-c7xc-m3w5).
- Updated dependencies [3e80695]
  - @rstreamlabs/rstream@3.11.1

## 4.0.0

### Major Changes

- 349ab2e: Support independent client and tunnel list scopes with matching allow/deny,
  filter and field-selection schemas. New client scopes require a compatible
  Engine rollout before issuance; omitting them preserves legacy visibility.

  Inventory list and watch APIs now return `ListedClient` and `ListedTunnel`
  with optional fields, matching projected Engine responses. TypeScript
  consumers must check fields before use or request them in their list scope.
  Full entity and webhook models remain unchanged.

  React inventory replaces snapshots, handles visibility transitions and hides
  stale data across authentication changes. WebTTY discovery tolerates projected
  objects and skips rows without the identifiers and metadata it needs.

### Patch Changes

- Updated dependencies [349ab2e]
  - @rstreamlabs/rstream@3.11.0

## 3.10.2

### Patch Changes

- Updated dependencies [3095d1b]
  - @rstreamlabs/rstream@3.10.0

## 3.10.1

### Patch Changes

- Updated dependencies [1b4d401]
  - @rstreamlabs/rstream@3.9.1

## 3.10.0

### Minor Changes

- fa45f91: Support certificate-authenticated Engine HTTP APIs in Node applications through anonymous, cached discovery. Reuse HTTPS pools for inventory, SSE watches and managed TURN credentials, and expose the HTTP client from the native runtime.

  Align automatic TURN issuance with Go: derive eligible PAT/APP credentials locally when metadata is available, otherwise use the Control plane with Engine fallback on availability failures. Certificate clients use Engine directly. Bound requests and response sizes, preserve identity and permissions, expose typed HTTP errors, and close owned transports explicitly.

### Patch Changes

- Updated dependencies [fa45f91]
  - @rstreamlabs/rstream@3.9.0

## 3.9.0

### Minor Changes

- Add a shared read-only WebRTC filesystem transport with server discovery, real browser/Node DataChannels, rstream ICE configuration, bounded streaming, authorization renewal and ICE restart. Keep WebDAV writes unchanged when selected and reject every write in WebRTC mode. WebTTY uses the common client while preserving its public errors. Expose fs_backend in inventory and add reusable picker-first browser disk download/progress helpers.
- Resolve advertised WebTTY transports consistently across discovery, hosted commands, and React clients. Preserve private engine-only connections, reject contradictory metadata before dialing, and bound framing, cancellation, and connection cleanup. Provide a per-client Node WebSocket factory for hosted commands.

## 3.8.3

### Patch Changes

- c5693af: Bound managed TURN credential requests and prevent stale pooled connections from blocking refreshes.
- Updated dependencies [c5693af]
  - @rstreamlabs/rstream@3.8.2

## 3.8.2

### Patch Changes

- 7d1401e: Expose the TURN relay domain and authentication realm independently in managed project metadata, use each value for its correct role during local PAT and application credential derivation, and read the local PAT endpoint identity directly from its signed claims.
- Updated dependencies [7d1401e]
  - @rstreamlabs/rstream@3.8.1

## 3.8.1

### Patch Changes

- 42f6dac: Harden application TURN credential key loading by refusing redirects, bounding response sizes, and validating EC key material before deriving credentials.

## 3.8.0

### Minor Changes

- 987cc6c: Use routing terminology for project scope and anchor terminology for the engine selected by an edge routing path.

### Patch Changes

- 8d10a34: Update build and runtime dependencies to their latest supported releases.
- Updated dependencies [987cc6c]
- Updated dependencies [8d10a34]
  - @rstreamlabs/rstream@3.8.0

## 3.7.0

### Minor Changes

- 79cab99: Add regional endpoint resolution and observable Edge Network routing paths.

### Patch Changes

- Updated dependencies [79cab99]
  - @rstreamlabs/rstream@3.7.0

## 3.6.2

### Patch Changes

- Updated dependencies [fec626d]
  - @rstreamlabs/rstream@3.6.0

## 3.6.1

### Patch Changes

- Updated dependencies [d67d55f]
  - @rstreamlabs/rstream@3.5.0

## 3.6.0

### Minor Changes

- 6531b70: Let `createAuthToken` carry explicit `permissions`, so callers can request the read-only watch permission the engine and the `Watch` client require for URL-based (query-token) watch connections. Previously the minted permission was always `null`, so no watch query token created through the SDK was accepted by the engine.

### Patch Changes

- Updated dependencies [6531b70]
  - @rstreamlabs/rstream@3.4.0

## 3.5.0

### Minor Changes

- 943fc3f: Expose friendly WebTTY server identifiers from the tunnels parser — `tunnel_name`, `target`, and `rstream_url`, plus the tunnel's `status`, `publish`, `workspace_id`, and `project_id` — derived to match the canonical server-inventory model so every surface resolves the same target.

## 3.4.0

### Minor Changes

- 87b153d: Add managed WebTTY runtime support, authenticated end-to-end WebTTY sessions, session recording helpers, and WebTTY MCP/runtime schemas.

### Patch Changes

- Updated dependencies [87b153d]
  - @rstreamlabs/rstream@3.3.0

## 3.2.1

### Patch Changes

- 8c709f5: Add webhook signing helpers for local receivers and webhook-compatible event forwarding.

## 3.2.0

### Minor Changes

- cd166c3: Add managed tunnel project event listing, webhook Control plane APIs, and lifecycle-only webhook event parsing.

### Patch Changes

- Updated dependencies [cd166c3]
  - @rstreamlabs/rstream@3.1.0

## 3.1.0

### Minor Changes

- 35b4b2a: Expose WebTTY capability, exec path, and filesystem sidecar metadata from tunnel labels.

## 3.0.0

### Major Changes

- 93575ab: Move the shared fine-grained token contract to canonical `resources.tunnels`, remove the legacy `scopes` and `tunnelsGrants` token creation parameters, and expose the shared Zod schemas from `@rstreamlabs/rstream`.

  Expose `ttlSeconds` on managed TURN credential issuance and validate the shared TURN credential request contract against the runtime one-hour TTL limit.

### Patch Changes

- Updated dependencies [93575ab]
  - @rstreamlabs/rstream@3.0.0

## 2.0.0

### Major Changes

- 7d28daa: Centralize shared token, tunnel resource, tunnel, and schema helper contracts in `@rstreamlabs/rstream`.

  `@rstreamlabs/tunnels` now consumes those canonical schemas without re-exporting them. Import token schemas from `@rstreamlabs/rstream/auth-token`, tunnel schemas from `@rstreamlabs/rstream/tunnel`, TURN schemas from `@rstreamlabs/rstream/turn`, and schema helpers from `@rstreamlabs/rstream/zod`.

  Auth tokens with `sourceCredentialId` and `sourceCredentialUpdatedAt` are accepted by the canonical token schema, fixing browser watch-token validation for delegated WebTTY demo sessions.

### Patch Changes

- Updated dependencies [7d28daa]
  - @rstreamlabs/rstream@2.1.5

## 1.0.11

### Patch Changes

- Ship the JSON Web Token type dependency with the packages so TypeScript consumers can compile declarations without adding `@types/jsonwebtoken` themselves.
- Updated dependencies
  - @rstreamlabs/rstream@2.1.4

## 1.0.10

### Patch Changes

- d740fb9: Refresh package README documentation with consistent package descriptions, installation guidance, usage examples, configuration notes, and development commands.
- Updated dependencies [d740fb9]
  - @rstreamlabs/rstream@2.1.3

## 1.0.9

### Patch Changes

- 53142fd: Scope minted auth tokens to the configured project by default, update watch-token validation and Tunnel access schemas for explicit AND/OR resources, and keep existing PAT endpoint claims readable while new tokens continue using the canonical endpoint claim.
- Updated dependencies [53142fd]
  - @rstreamlabs/rstream@2.1.2

## 1.0.8

### Patch Changes

- a8c63f6: Harden token, tunnel, TURN, watch, and WebTTY runtime behavior ahead of public release and add regression coverage for security-sensitive flows.
- Updated dependencies [a8c63f6]
  - @rstreamlabs/rstream@2.1.1

## 1.0.7

### Patch Changes

- 01133ff: Export the rstream engine OpenAPI document from the tunnels SDK package.

## 1.0.6

### Patch Changes

- 202e8a2: Add stable domain, published port, and upstream TLS fields to tunnel and stream summary schemas, and prefer the stable published authority when parsing WebTTY servers.

## 1.0.5

### Patch Changes

- Add ECH field to TLS info schema.

## 1.0.4

### Patch Changes

- a3a449a: Add protocol and curve fields to TLS info schema

## 1.0.3

### Patch Changes

- 196befe: Add TLS details to stream summary endpoint schemas.

## 1.0.2

### Patch Changes

- c0d0ecd: Preserve logical tunnel resource filters when validating auth token scopes.

## 1.0.1

### Patch Changes

- Updated dependencies [79f0a4d]
  - @rstreamlabs/rstream@2.1.0

All notable changes to this package will be documented in this file.

## 1.0.0

### Major Changes

- Initial public release of `@rstreamlabs/tunnels`.

  This package contains the rstream Engine API SDK:
  engine discovery for managed projects, direct engine access for self-hosted
  deployments, tunnel and client APIs, watch helpers, webhook helpers,
  fine-grained app token creation, and TURN credential helpers.
