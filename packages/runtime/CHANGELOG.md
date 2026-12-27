# @rstreamlabs/runtime

## 0.11.0

### Minor Changes

- 10da636: Support guest-protected HTTP links, bounded creation grants and guest method summaries. The runtime requires a compatible 1.4.8 control channel.

### Patch Changes

- Updated dependencies [10da636]
  - @rstreamlabs/rstream@3.14.0
  - @rstreamlabs/tunnels@4.3.0

## 0.10.10

### Patch Changes

- Updated dependencies [48aadde]
  - @rstreamlabs/tunnels@4.2.1

## 0.10.9

### Patch Changes

- Updated dependencies [3c0d4bc]
- Updated dependencies [9ac5be3]
- Updated dependencies [1e8ab57]
- Updated dependencies [aceceef]
- Updated dependencies [cb78ebe]
- Updated dependencies [6430f85]
- Updated dependencies [e537342]
  - @rstreamlabs/rstream@3.13.0
  - @rstreamlabs/tunnels@4.2.0

## 0.10.8

### Patch Changes

- Updated dependencies [edf91eb]
  - @rstreamlabs/rstream@3.12.2
  - @rstreamlabs/tunnels@4.1.2

## 0.10.7

### Patch Changes

- Updated dependencies [86e7c60]
  - @rstreamlabs/rstream@3.12.1
  - @rstreamlabs/tunnels@4.1.1

## 0.10.6

### Patch Changes

- 4d90db4: Use application credentials to authenticate native Engine connections by
  default. Honor cancellation while waiting for the Engine handshake after TLS.

## 0.10.5

### Patch Changes

- bbdf709: Prevent unhandled internal rejections when a control channel closes before a tunnel creation or close write completes, while preserving the operation's rejection for its caller.
- Updated dependencies [ef04d0e]
- Updated dependencies [ef04d0e]
- Updated dependencies [ef04d0e]
- Updated dependencies [ef04d0e]
  - @rstreamlabs/rstream@3.12.0
  - @rstreamlabs/tunnels@4.1.0

## 0.10.4

### Patch Changes

- Update compatible dependencies used by terminal sessions and the Node.js runtime.
- Updated dependencies
  - @rstreamlabs/tunnels@4.0.3

## 0.10.3

### Patch Changes

- Updated dependencies [4711c78]
  - @rstreamlabs/tunnels@4.0.2

## 0.10.2

### Patch Changes

- Updated dependencies [3e80695]
  - @rstreamlabs/rstream@3.11.1
  - @rstreamlabs/tunnels@4.0.1

## 0.10.1

### Patch Changes

- Updated dependencies [349ab2e]
  - @rstreamlabs/rstream@3.11.0
  - @rstreamlabs/tunnels@4.0.0

## 0.10.0

### Minor Changes

- 3095d1b: Publish the HTTP tunnel CORS options already present in the control-plane and
  runtime sources. Give these additions new package versions so assembled runtime
  qualification can use archives that match the selected source revision.

### Patch Changes

- Updated dependencies [3095d1b]
  - @rstreamlabs/rstream@3.10.0
  - @rstreamlabs/tunnels@3.10.2

## 0.9.1

### Patch Changes

- Updated dependencies [1b4d401]
  - @rstreamlabs/rstream@3.9.1
  - @rstreamlabs/tunnels@3.10.1

## 0.9.0

### Minor Changes

- fa45f91: Support certificate-authenticated Engine HTTP APIs in Node applications through anonymous, cached discovery. Reuse HTTPS pools for inventory, SSE watches and managed TURN credentials, and expose the HTTP client from the native runtime.

  Align automatic TURN issuance with Go: derive eligible PAT/APP credentials locally when metadata is available, otherwise use the Control plane with Engine fallback on availability failures. Certificate clients use Engine directly. Bound requests and response sizes, preserve identity and permissions, expose typed HTTP errors, and close owned transports explicitly.

### Patch Changes

- Updated dependencies [fa45f91]
  - @rstreamlabs/rstream@3.9.0
  - @rstreamlabs/tunnels@3.10.0

## 0.8.3

### Patch Changes

- Resolve advertised WebTTY transports consistently across discovery, hosted commands, and React clients. Preserve private engine-only connections, reject contradictory metadata before dialing, and bound framing, cancellation, and connection cleanup. Provide a per-client Node WebSocket factory for hosted commands.
- Updated dependencies
- Updated dependencies
  - @rstreamlabs/tunnels@3.9.0

## 0.8.2

### Patch Changes

- Updated dependencies [c5693af]
  - @rstreamlabs/rstream@3.8.2
  - @rstreamlabs/tunnels@3.8.3

## 0.8.1

### Patch Changes

- Updated dependencies [7d1401e]
  - @rstreamlabs/rstream@3.8.1
  - @rstreamlabs/tunnels@3.8.2

## 0.8.0

### Minor Changes

- 1316929: Negotiate bounded control-channel liveness, preserve accepted payload streams across unexpected control loss, and harden concurrent proxy connection lifecycle handling.

### Patch Changes

- Updated dependencies [42f6dac]
  - @rstreamlabs/tunnels@3.8.1

## 0.7.1

### Patch Changes

- 8d10a34: Update build and runtime dependencies to their latest supported releases.
- Updated dependencies [987cc6c]
- Updated dependencies [8d10a34]
  - @rstreamlabs/rstream@3.8.0
  - @rstreamlabs/tunnels@3.8.0

## 0.7.0

### Minor Changes

- 79cab99: Add Edge Network stream redirection and cross-region routing policy support.

### Patch Changes

- Updated dependencies [79cab99]
  - @rstreamlabs/rstream@3.7.0
  - @rstreamlabs/tunnels@3.7.0

## 0.6.0

### Minor Changes

- fec626d: Add published TCP tunnel metadata and runtime creation with ephemeral or reserved project ports.

### Patch Changes

- Updated dependencies [fec626d]
  - @rstreamlabs/rstream@3.6.0
  - @rstreamlabs/tunnels@3.6.2

## 0.5.0

### Minor Changes

- d67d55f: Add shared `auto` tunnel transport selection, resolving to TLS in the JavaScript runtime, and expose datagram guaranteed-delivery metadata through the shared tunnel schema.

### Patch Changes

- Updated dependencies [d67d55f]
  - @rstreamlabs/rstream@3.5.0
  - @rstreamlabs/tunnels@3.6.1

## 0.4.2

### Patch Changes

- Updated dependencies [6531b70]
  - @rstreamlabs/rstream@3.4.0
  - @rstreamlabs/tunnels@3.6.0

## 0.4.1

### Patch Changes

- Updated dependencies [943fc3f]
  - @rstreamlabs/tunnels@3.5.0

## 0.4.0

### Minor Changes

- 87b153d: Add managed WebTTY runtime support, authenticated end-to-end WebTTY sessions, session recording helpers, and WebTTY MCP/runtime schemas.

### Patch Changes

- Updated dependencies [87b153d]
  - @rstreamlabs/rstream@3.3.0
  - @rstreamlabs/tunnels@3.4.0

## 0.2.10

### Patch Changes

- Updated dependencies [8c709f5]
  - @rstreamlabs/tunnels@3.2.1

## 0.2.9

### Patch Changes

- Updated dependencies [cd166c3]
  - @rstreamlabs/rstream@3.1.0
  - @rstreamlabs/tunnels@3.2.0

## 0.2.8

### Patch Changes

- Updated dependencies [35b4b2a]
  - @rstreamlabs/tunnels@3.1.0

## 0.2.7

### Patch Changes

- Updated dependencies [93575ab]
  - @rstreamlabs/rstream@3.0.0
  - @rstreamlabs/tunnels@3.0.0

## 0.2.6

### Patch Changes

- Updated dependencies [7d28daa]
  - @rstreamlabs/rstream@2.1.5
  - @rstreamlabs/tunnels@2.0.0

## 0.2.5

### Patch Changes

- 611b29f: Support `transport.proxy.tls` for HTTPS proxy verification and reject standalone proxy TLS configuration.

## 0.2.4

### Patch Changes

- Updated dependencies
  - @rstreamlabs/rstream@2.1.4
  - @rstreamlabs/tunnels@1.0.11

## 0.2.3

### Patch Changes

- c6b65a3: Parse the shared hardened credential storage and transport proxy configuration
  shapes, reject unsupported runtime backends explicitly, and close failed HTTP
  CONNECT proxy sockets deterministically.

## 0.2.2

### Patch Changes

- 0d2189c: Simplify the HTTP runtime example so the minimal sample does not enable rstream-authenticated published access.

## 0.2.1

### Patch Changes

- f367b6c: Bundle protobufjs in the runtime package so the published ESM entrypoint can be imported by Node.js from a fresh project.

## 0.2.0

### Minor Changes

- 56b18ec: Add the Node.js tunnel runtime SDK with bytestream tunnel creation, private bytestream dialing, HTTP server serving, WebSocket upgrade support, shared runtime configuration resolution, and real-engine E2E coverage.

### Patch Changes

- d740fb9: Refresh package README documentation with consistent package descriptions, installation guidance, usage examples, configuration notes, and development commands.
- Updated dependencies [d740fb9]
  - @rstreamlabs/rstream@2.1.3
  - @rstreamlabs/tunnels@1.0.10

All notable changes to this package will be documented in this file.

## 0.1.0

### Minor Changes

- Initial Node.js runtime SDK package for rstream bytestream tunnels.
