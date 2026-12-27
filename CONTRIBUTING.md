# Contributing to the JavaScript SDKs

Keep each package focused on its API boundary. The runtime owns native Node.js tunnel connections, `tunnels` owns Engine HTTP APIs, and `rstream` owns Control plane APIs. Browser packages must remain usable without Node-only dependencies or local credential access.

The [roadmap](roadmap/) keeps runtime capabilities and contributor toolchain changes separate.

## Workspace setup

Install from the repository root with the tools in [Build from source](docs/000-building-from-source.md).
Check the relevant package guide for published runtime requirements.

```sh
npm ci
```

Build workspace dependencies before checking a package:

```sh
npm run build
npm run type-check
npm run lint
npx playwright-core install chromium --only-shell
npm test
```

Use the affected package's scripts for focused development. After changing React exports or dependency requirements, run `npm run test:react-consumer` after building the workspace. It installs the packed SDK in separate applications, verifies supported React versions share the host instance, and checks that an incompatible React 18 application is rejected during installation. Runtime tests include a local TLS/protobuf fixture; real-engine tests are opt-in and need an explicitly configured engine. See the [runtime guide](packages/runtime/README.md) for those commands.

To check the Engine inventory contract, set `RSTREAM_ENGINE`, `RSTREAM_AUTHENTICATION_TOKEN` and `RSTREAM_INVENTORY_E2E_TUNNEL_ID` to a running fixture with a visible tunnel and client. Use `NODE_EXTRA_CA_CERTS` for a private CA. Run `npm run test:e2e:inventory --workspace=@rstreamlabs/tunnels` after building the package.

## Changes

Follow [CODING_STYLE.md](CODING_STYLE.md), preserve package exports and update the owning guide when changing public behavior. Keep cross-package API changes coordinated, including configuration precedence and unsupported-feature errors. Add a regression test at the boundary affected by the change.

Use `npm run changeset` for published package changes that need a release entry. For documentation, check `npm pack --dry-run --ignore-scripts ./packages/<name>`. Include a changeset for files shipped in the archive, including example READMEs. Documentation outside the archive needs no version bump. See [Security](SECURITY.md) for private vulnerability reporting.

## Release dispatch

When changesets are pending, the workflow opens or updates the version pull
request and skips packaging. Review the version bumps and workspace dependencies
before merging that pull request. Once the changesets are consumed, the workflow
packs versions that are missing from npm.

To delegate a manual run of [the release workflow](.github/workflows/release.yml),
set the optional repository variable `RELEASE_DISPATCH_ACTOR` to the verified
GitHub App login. Use `main` and the same login for a rerun. Pushes still
require `CI_ALLOWED_ACTOR`. Review the candidate in `stable-release` before
publishing to npm.

## Protocol security

Review WebTTY authentication and cryptographic changes across the Node and browser runtimes. Preserve protocol-bound endpoint proofs, workspace credential verification, replay rejection and shared Go/C++ vectors. Keep security audit results outside the source tree and include the affected runtime checks in the release review.
