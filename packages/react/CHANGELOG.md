# @rstreamlabs/react

## 2.1.10

### Patch Changes

- Updated dependencies [ebd78c9]
  - @rstreamlabs/webtty@1.13.1

## 2.1.9

### Patch Changes

- Updated dependencies [12dc57a]
- Updated dependencies [9227f36]
  - @rstreamlabs/webtty@1.13.0

## 2.1.8

### Patch Changes

- Updated dependencies [10da636]
  - @rstreamlabs/rstream@3.14.0
  - @rstreamlabs/tunnels@4.3.0

## 2.1.7

### Patch Changes

- Updated dependencies [48aadde]
  - @rstreamlabs/tunnels@4.2.1

## 2.1.6

### Patch Changes

- Updated dependencies [9934a57]
  - @rstreamlabs/webtty@1.12.4

## 2.1.5

### Patch Changes

- aceceef: Follow filtered client and tunnel inventories as async snapshots in Node.js and browsers. Share projection and update handling with the React hook.
- Updated dependencies [3c0d4bc]
- Updated dependencies [9ac5be3]
- Updated dependencies [1e8ab57]
- Updated dependencies [aceceef]
- Updated dependencies [cb78ebe]
- Updated dependencies [6430f85]
- Updated dependencies [e537342]
  - @rstreamlabs/rstream@3.13.0
  - @rstreamlabs/tunnels@4.2.0

## 2.1.4

### Patch Changes

- edf91eb: Allow browser applications to bundle the React inventory hook and the Watch client without Node.js polyfills. Client credential signing stays on the server.
- Updated dependencies [edf91eb]
  - @rstreamlabs/rstream@3.12.2
  - @rstreamlabs/tunnels@4.1.2

## 2.1.3

### Patch Changes

- 86e7c60: Ship the updated package guides and integration examples with the npm distributions.
- Updated dependencies [86e7c60]
  - @rstreamlabs/rstream@3.12.1
  - @rstreamlabs/tunnels@4.1.1
  - @rstreamlabs/webtty@1.12.3

## 2.1.2

### Patch Changes

- b84768b: Use the application's React instance instead of installing a second runtime through the SDK's renderer dependencies. Require React 19.2.8 or newer within React 19, matching the APIs the SDK uses, and reject unsupported React 18 installations explicitly.
- Updated dependencies [ef04d0e]
- Updated dependencies [ef04d0e]
- Updated dependencies [bbdf709]
- Updated dependencies [ef04d0e]
- Updated dependencies [ef04d0e]
  - @rstreamlabs/rstream@3.12.0
  - @rstreamlabs/webtty@1.12.2
  - @rstreamlabs/tunnels@4.1.0

## 2.1.1

### Patch Changes

- Update compatible dependencies used by terminal sessions and the Node.js runtime.
- Updated dependencies
  - @rstreamlabs/tunnels@4.0.3
  - @rstreamlabs/webtty@1.12.1

## 2.1.0

### Minor Changes

- 4711c78: Add capability-gated, bounded detached WebTTY executions with a stable managed session identity. A reader can disconnect and an authorized participant can attach to the same execution without starting the command again.

  Explicit termination sends the protocol request and waits for the native process result; disconnect only releases the reader. Preserve the actual exit code and final output, keep unconfirmed results unknown, and bound captured output and termination waits. Older Engine and native capabilities are checked independently of authorization.

  React terminals forward attachment and managed execution options and expose the acknowledged session through `onSessionReady`. Unmounting disconnects the reader, and stopping one session leaves other readers active. Tunnel session schemas retain the execution deadline metadata.

### Patch Changes

- Updated dependencies [4711c78]
  - @rstreamlabs/webtty@1.12.0
  - @rstreamlabs/tunnels@4.0.2

## 2.0.1

### Patch Changes

- Updated dependencies [3e80695]
  - @rstreamlabs/rstream@3.11.1
  - @rstreamlabs/tunnels@4.0.1

## 2.0.0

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
  - @rstreamlabs/tunnels@4.0.0

## 1.10.16

### Patch Changes

- Updated dependencies [7d7e2e3]
  - @rstreamlabs/webtty@1.11.2

## 1.10.15

### Patch Changes

- Updated dependencies [3095d1b]
  - @rstreamlabs/rstream@3.10.0
  - @rstreamlabs/tunnels@3.10.2

## 1.10.14

### Patch Changes

- @rstreamlabs/webtty@1.11.1

## 1.10.13

### Patch Changes

- Updated dependencies [1b4d401]
  - @rstreamlabs/rstream@3.9.1
  - @rstreamlabs/tunnels@3.10.1

## 1.10.12

### Patch Changes

- Updated dependencies [fa45f91]
  - @rstreamlabs/rstream@3.9.0
  - @rstreamlabs/tunnels@3.10.0

## 1.10.11

### Patch Changes

- Resolve advertised WebTTY transports consistently across discovery, hosted commands, and React clients. Preserve private engine-only connections, reject contradictory metadata before dialing, and bound framing, cancellation, and connection cleanup. Provide a per-client Node WebSocket factory for hosted commands.
- Updated dependencies
- Updated dependencies
- Updated dependencies
  - @rstreamlabs/webtty@1.11.0
  - @rstreamlabs/tunnels@3.9.0

## 1.10.10

### Patch Changes

- Updated dependencies [79a894d]
  - @rstreamlabs/webtty@1.10.0

## 1.10.9

### Patch Changes

- Updated dependencies [c5693af]
  - @rstreamlabs/rstream@3.8.2
  - @rstreamlabs/tunnels@3.8.3

## 1.10.8

### Patch Changes

- Updated dependencies [7d1401e]
  - @rstreamlabs/rstream@3.8.1
  - @rstreamlabs/tunnels@3.8.2

## 1.10.7

### Patch Changes

- Updated dependencies [42f6dac]
  - @rstreamlabs/tunnels@3.8.1

## 1.10.6

### Patch Changes

- 8d10a34: Update build and runtime dependencies to their latest supported releases.
- Updated dependencies [987cc6c]
- Updated dependencies [8d10a34]
  - @rstreamlabs/rstream@3.8.0
  - @rstreamlabs/tunnels@3.8.0
  - @rstreamlabs/webtty@1.9.1

## 1.10.5

### Patch Changes

- Updated dependencies [79cab99]
  - @rstreamlabs/rstream@3.7.0
  - @rstreamlabs/tunnels@3.7.0

## 1.10.4

### Patch Changes

- Updated dependencies [fec626d]
  - @rstreamlabs/rstream@3.6.0
  - @rstreamlabs/tunnels@3.6.2

## 1.10.3

### Patch Changes

- Updated dependencies [d67d55f]
  - @rstreamlabs/rstream@3.5.0
  - @rstreamlabs/tunnels@3.6.1

## 1.10.2

### Patch Changes

- Updated dependencies [6531b70]
  - @rstreamlabs/rstream@3.4.0
  - @rstreamlabs/tunnels@3.6.0

## 1.10.1

### Patch Changes

- Updated dependencies [943fc3f]
  - @rstreamlabs/tunnels@3.5.0

## 1.10.0

### Minor Changes

- 87b153d: Add managed WebTTY runtime support, authenticated end-to-end WebTTY sessions, session recording helpers, and WebTTY MCP/runtime schemas.

### Patch Changes

- Updated dependencies [87b153d]
  - @rstreamlabs/rstream@3.3.0
  - @rstreamlabs/tunnels@3.4.0
  - @rstreamlabs/webtty@1.9.0

## 1.8.2

### Patch Changes

- Updated dependencies [8c709f5]
  - @rstreamlabs/tunnels@3.2.1

## 1.8.1

### Patch Changes

- Updated dependencies [cd166c3]
  - @rstreamlabs/rstream@3.1.0
  - @rstreamlabs/tunnels@3.2.0

## 1.8.0

### Minor Changes

- 35b4b2a: Add reusable WebTTY command execution and WebDAV filesystem helpers for browser and agent workflows.

### Patch Changes

- Updated dependencies [35b4b2a]
- Updated dependencies [35b4b2a]
  - @rstreamlabs/tunnels@3.1.0
  - @rstreamlabs/webtty@1.7.0

## 1.7.18

### Patch Changes

- Updated dependencies [93575ab]
  - @rstreamlabs/rstream@3.0.0
  - @rstreamlabs/tunnels@3.0.0

## 1.7.17

### Patch Changes

- 7d28daa: Centralize shared token, tunnel resource, tunnel, and schema helper contracts in `@rstreamlabs/rstream`.

  `@rstreamlabs/tunnels` now consumes those canonical schemas without re-exporting them. Import token schemas from `@rstreamlabs/rstream/auth-token`, tunnel schemas from `@rstreamlabs/rstream/tunnel`, TURN schemas from `@rstreamlabs/rstream/turn`, and schema helpers from `@rstreamlabs/rstream/zod`.

  Auth tokens with `sourceCredentialId` and `sourceCredentialUpdatedAt` are accepted by the canonical token schema, fixing browser watch-token validation for delegated WebTTY demo sessions.

- Updated dependencies [7d28daa]
  - @rstreamlabs/rstream@2.1.5
  - @rstreamlabs/tunnels@2.0.0

## 1.7.16

### Patch Changes

- Updated dependencies
  - @rstreamlabs/tunnels@1.0.11

## 1.7.15

### Patch Changes

- d740fb9: Refresh package README documentation with consistent package descriptions, installation guidance, usage examples, configuration notes, and development commands.
- Updated dependencies [d740fb9]
  - @rstreamlabs/tunnels@1.0.10
  - @rstreamlabs/webtty@1.6.5

## 1.7.14

### Patch Changes

- 53142fd: Scope minted auth tokens to the configured project by default, update watch-token validation and Tunnel access schemas for explicit AND/OR resources, and keep existing PAT endpoint claims readable while new tokens continue using the canonical endpoint claim.
- Updated dependencies [53142fd]
  - @rstreamlabs/tunnels@1.0.9

## 1.7.13

### Patch Changes

- Updated dependencies [a8c63f6]
  - @rstreamlabs/tunnels@1.0.8
  - @rstreamlabs/webtty@1.6.4

## 1.7.12

### Patch Changes

- Updated dependencies [01133ff]
  - @rstreamlabs/tunnels@1.0.7

## 1.7.11

### Patch Changes

- 202e8a2: Add stable domain, published port, and upstream TLS fields to tunnel and stream summary schemas, and prefer the stable published authority when parsing WebTTY servers.
- Updated dependencies [202e8a2]
  - @rstreamlabs/tunnels@1.0.6

## 1.7.10

### Patch Changes

- Updated dependencies
  - @rstreamlabs/tunnels@1.0.5

## 1.7.9

### Patch Changes

- Updated dependencies [a3a449a]
  - @rstreamlabs/tunnels@1.0.4

## 1.7.8

### Patch Changes

- Updated dependencies [196befe]
  - @rstreamlabs/tunnels@1.0.3

## 1.7.7

### Patch Changes

- Updated dependencies [c0d0ecd]
  - @rstreamlabs/tunnels@1.0.2

## 1.7.6

### Patch Changes

- 79f0a4d: Refine the JS SDK packaging for public release by splitting the Engine API into `@rstreamlabs/tunnels`, expanding Control plane API support in `@rstreamlabs/rstream`, and fixing React WebTTY and watch lifecycle regressions.
  - @rstreamlabs/tunnels@1.0.1

## 1.7.5

### Patch Changes

- Updated dependencies [8f7685d]
  - @rstreamlabs/rstream@2.0.0
  - @rstreamlabs/webtty@1.6.3

## 1.7.4

### Patch Changes

- 040aa1a: fix webtty original size

## 1.7.3

### Patch Changes

- Updated dependencies [63001ec]
  - @rstreamlabs/rstream@1.8.1

## 1.7.2

### Patch Changes

- Updated dependencies [02c0149]
  - @rstreamlabs/rstream@1.8.0

## 1.7.1

### Patch Changes

- Updated dependencies [e4fce5c]
  - @rstreamlabs/rstream@1.7.1

## 1.7.0

### Minor Changes

- 2ef73fb: add stream.summary event

### Patch Changes

- Updated dependencies [2ef73fb]
  - @rstreamlabs/rstream@1.7.0

## 1.6.6

### Patch Changes

- Updated dependencies [9cf67af]
  - @rstreamlabs/rstream@1.6.4

## 1.6.5

### Patch Changes

- 40ac5a6: minor improvments in rstream react provider
- Updated dependencies [40ac5a6]
  - @rstreamlabs/rstream@1.6.3

## 1.6.4

### Patch Changes

- 3f3cdf9: minor improvments in rstream react provider

## 1.6.3

### Patch Changes

- c78c724: minor improvments in rstream react provider

## 1.6.2

### Patch Changes

- 52259c7: minor improvments in rstream react provider
- Updated dependencies [52259c7]
  - @rstreamlabs/rstream@1.6.2
  - @rstreamlabs/webtty@1.6.2

## 1.6.1

### Patch Changes

- eaba2d8: update ci workflows
- Updated dependencies [eaba2d8]
  - @rstreamlabs/rstream@1.6.1
  - @rstreamlabs/webtty@1.6.1

## 1.6.0

### Minor Changes

- bc024f0: Update dependencies, update rstream schemas

### Patch Changes

- Updated dependencies [f32826a]
- Updated dependencies [bc024f0]
  - @rstreamlabs/rstream@1.6.0
  - @rstreamlabs/webtty@1.6.0

## 1.5.0

### Minor Changes

- a2871a1: Update dependencies, add webtty server schema, update webtty demo page, fix hooks, update authentication model

### Patch Changes

- Updated dependencies [a2871a1]
  - @rstreamlabs/rstream@1.5.0
  - @rstreamlabs/webtty@1.5.0

## 1.4.0

### Minor Changes

- 4c46543: Update dependencies, update tunnel schema, update webtty demo page

### Patch Changes

- Updated dependencies [4c46543]
  - @rstreamlabs/rstream@1.4.0
  - @rstreamlabs/webtty@1.4.0

## 1.3.0

### Minor Changes

- 76ddbd5: update rstream protocol version to 1.2

### Patch Changes

- b02e263: Fix compilation issue
- Updated dependencies [76ddbd5]
- Updated dependencies [b02e263]
  - @rstreamlabs/rstream@1.3.0
  - @rstreamlabs/webtty@1.3.0

## 1.2.0

### Minor Changes

- 215fa20: update NPM dependencies

### Patch Changes

- Updated dependencies [215fa20]
  - @rstreamlabs/rstream@1.2.0
  - @rstreamlabs/webtty@1.2.0

## 1.1.0

### Minor Changes

- dbf7e37: set NPM packages access to public

### Patch Changes

- Updated dependencies [dbf7e37]
  - @rstreamlabs/rstream@1.1.0
  - @rstreamlabs/webtty@1.1.0

## 1.0.0

### Major Changes

- 29d8e24: Initial release of all packages

### Patch Changes

- Updated dependencies [29d8e24]
  - @rstreamlabs/rstream@1.0.0
  - @rstreamlabs/webtty@1.0.0
