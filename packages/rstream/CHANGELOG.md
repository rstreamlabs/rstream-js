# @rstreamlabs/rstream

## 3.14.0

### Minor Changes

- 10da636: Support guest-protected HTTP links, bounded creation grants and guest method summaries. The runtime requires a compatible 1.4.8 control channel.

## 3.13.0

### Minor Changes

- 3c0d4bc: Issue short-lived Engine grants with `client.tokens.issue()` or delegate explicitly with `client.tokens.create()`.

## 3.12.2

### Patch Changes

- edf91eb: Allow browser applications to bundle the React inventory hook and the Watch client without Node.js polyfills. Client credential signing stays on the server.

## 3.12.1

### Patch Changes

- 86e7c60: Ship the updated package guides and integration examples with the npm distributions.

## 3.12.0

### Minor Changes

- ef04d0e: Add typed credential ownership and an opt-in schema for bounded workspace-derived
  authentication proofs. Keep historical personal authentication proofs supported.
  Workspace proofs require an explicit permission set, expiry and backing credential
  reference so compatible server readers can validate the credential's current state.

  Add an owner-aware caller identity method that preserves effective permissions and
  resource limits. Keep the existing `whoami()` response and type unchanged, and
  accept historical personal identity responses from older servers.

### Patch Changes

- ef04d0e: Accept App tokens with omitted permission claims, matching the default output of
  `createClientCredentialsToken`. Explicit permission restrictions remain intact;
  workspace-derived tokens still require their bounded permission set and source.
- ef04d0e: Reject unsupported filter record keys instead of silently dropping their
  constraints. Preserve existing key validation and describe the same boundary in
  generated JSON Schema.

## 3.11.1

### Patch Changes

- 3e80695: Require Zod 4.6.7 or later to reject oversized constrained collections before
  validating their elements (GHSA-mrhx-c7xc-m3w5).

## 3.11.0

### Minor Changes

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

## 3.10.0

### Minor Changes

- 3095d1b: Publish the HTTP tunnel CORS options already present in the control-plane and
  runtime sources. Give these additions new package versions so assembled runtime
  qualification can use archives that match the selected source revision.

## 3.9.1

### Patch Changes

- 1b4d401: Emit TypeScript declarations before bundling the Control plane SDK so identical source builds produce identical published files, including inferred project schemas.

## 3.9.0

### Minor Changes

- fa45f91: Support certificate-authenticated Engine HTTP APIs in Node applications through anonymous, cached discovery. Reuse HTTPS pools for inventory, SSE watches and managed TURN credentials, and expose the HTTP client from the native runtime.

  Align automatic TURN issuance with Go: derive eligible PAT/APP credentials locally when metadata is available, otherwise use the Control plane with Engine fallback on availability failures. Certificate clients use Engine directly. Bound requests and response sizes, preserve identity and permissions, expose typed HTTP errors, and close owned transports explicitly.

## 3.8.2

### Patch Changes

- c5693af: Bound managed TURN credential requests and prevent stale pooled connections from blocking refreshes.

## 3.8.1

### Patch Changes

- 7d1401e: Expose the TURN relay domain and authentication realm independently in managed project metadata, use each value for its correct role during local PAT and application credential derivation, and read the local PAT endpoint identity directly from its signed claims.

## 3.8.0

### Minor Changes

- 987cc6c: Use routing terminology for project scope and anchor terminology for the engine selected by an edge routing path.

### Patch Changes

- 8d10a34: Update build and runtime dependencies to their latest supported releases.

## 3.7.0

### Minor Changes

- 79cab99: Add regional project resolution and generic Control plane request headers.

## 3.6.0

### Minor Changes

- fec626d: Add published TCP tunnel metadata and runtime creation with ephemeral or reserved project ports.

## 3.5.0

### Minor Changes

- d67d55f: Add shared `auto` tunnel transport selection, resolving to TLS in the JavaScript runtime, and expose datagram guaranteed-delivery metadata through the shared tunnel schema.

## 3.4.0

### Minor Changes

- 6531b70: Let `createAuthToken` carry explicit `permissions`, so callers can request the read-only watch permission the engine and the `Watch` client require for URL-based (query-token) watch connections. Previously the minted permission was always `null`, so no watch query token created through the SDK was accepted by the engine.

## 3.3.0

### Minor Changes

- 87b153d: Add managed WebTTY runtime support, authenticated end-to-end WebTTY sessions, session recording helpers, and WebTTY MCP/runtime schemas.

## 3.1.0

### Minor Changes

- cd166c3: Add managed tunnel project event listing, webhook Control plane APIs, and lifecycle-only webhook event parsing.

## 3.0.0

### Major Changes

- 93575ab: Move the shared fine-grained token contract to canonical `resources.tunnels`, remove the legacy `scopes` and `tunnelsGrants` token creation parameters, and expose the shared Zod schemas from `@rstreamlabs/rstream`.

  Expose `ttlSeconds` on managed TURN credential issuance and validate the shared TURN credential request contract against the runtime one-hour TTL limit.

## 2.1.5

### Patch Changes

- 7d28daa: Centralize shared token, tunnel resource, tunnel, and schema helper contracts in `@rstreamlabs/rstream`.

  `@rstreamlabs/tunnels` now consumes those canonical schemas without re-exporting them. Import token schemas from `@rstreamlabs/rstream/auth-token`, tunnel schemas from `@rstreamlabs/rstream/tunnel`, TURN schemas from `@rstreamlabs/rstream/turn`, and schema helpers from `@rstreamlabs/rstream/zod`.

  Auth tokens with `sourceCredentialId` and `sourceCredentialUpdatedAt` are accepted by the canonical token schema, fixing browser watch-token validation for delegated WebTTY demo sessions.

## 2.1.4

### Patch Changes

- Ship the JSON Web Token type dependency with the packages so TypeScript consumers can compile declarations without adding `@types/jsonwebtoken` themselves.

## 2.1.3

### Patch Changes

- d740fb9: Refresh package README documentation with consistent package descriptions, installation guidance, usage examples, configuration notes, and development commands.

## 2.1.2

### Patch Changes

- 53142fd: Scope minted auth tokens to the configured project by default, update watch-token validation and Tunnel access schemas for explicit AND/OR resources, and keep existing PAT endpoint claims readable while new tokens continue using the canonical endpoint claim.

## 2.1.1

### Patch Changes

- a8c63f6: Harden token, tunnel, TURN, watch, and WebTTY runtime behavior ahead of public release and add regression coverage for security-sensitive flows.

## 2.1.0

### Minor Changes

- 79f0a4d: Refine the JS SDK packaging for public release by splitting the Engine API into `@rstreamlabs/tunnels`, expanding Control plane API support in `@rstreamlabs/rstream`, and fixing React WebTTY and watch lifecycle regressions.

## 2.0.0

### Major Changes

- 8f7685d: Migrate `@rstreamlabs/rstream` to Zod v4, extend auth token support with workspace and project scoping plus PAT token endpoints, and refresh the tunnel permission filter typing.

  Refresh internal typing and compatibility fixes in `@rstreamlabs/utils` and `@rstreamlabs/webtty`.

  Refresh workspace compatibility metadata alongside the upgraded toolchain.

  Split the Control plane API surface from the Engine API SDK, add
  managed tunnels project discovery helpers, and add managed TURN credential
  creation helpers.

## 1.8.1

### Patch Changes

- 63001ec: fix events schemas

## 1.8.0

### Minor Changes

- 02c0149: add wsEvents, webhookEvents

## 1.7.1

### Patch Changes

- e4fce5c: fix stream.summary event schema

## 1.7.0

### Minor Changes

- 2ef73fb: add stream.summary event

## 1.6.4

### Patch Changes

- 9cf67af: fix webtty tunnel labels

## 1.6.3

### Patch Changes

- 40ac5a6: minor improvments in rstream react provider

## 1.6.2

### Patch Changes

- 52259c7: minor improvments in rstream react provider

## 1.6.1

### Patch Changes

- eaba2d8: update ci workflows

## 1.6.0

### Minor Changes

- bc024f0: Update dependencies, update rstream schemas

### Patch Changes

- f32826a: Fix typo in package description

## 1.5.0

### Minor Changes

- a2871a1: Update dependencies, add webtty server schema, update webtty demo page, fix hooks, update authentication model

## 1.4.0

### Minor Changes

- 4c46543: Update dependencies, update tunnel schema, update webtty demo page

## 1.3.0

### Minor Changes

- 76ddbd5: update rstream protocol version to 1.2

### Patch Changes

- b02e263: Fix compilation issue

## 1.2.0

### Minor Changes

- 215fa20: update NPM dependencies

## 1.1.0

### Minor Changes

- dbf7e37: set NPM packages access to public

## 1.0.0

### Major Changes

- 29d8e24: Initial release of all packages
