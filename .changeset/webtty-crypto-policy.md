---
"@rstreamlabs/webtty": minor
---

Select WebTTY suites using independent key exchange and authentication policies. Applications can restrict the eligible suites for new sessions.

Create and verify signed public key histories for enrollment, rotation and revocation.

Authenticate WebTTY sessions with ML-DSA-65 and ECDSA P-384 composite signing keys in compatible WebCrypto runtimes.

Negotiate WebTTY suites from trusted keyrings, generate hybrid endpoints on supported runtimes and inspect the authenticated suite after opening a session.

Protect workspace device and recovery envelopes with X-Wing and verify composite workspace signatures in a separate signing context.

Verify composite key histories on browsers without native ML-DSA public key import. Signing keys remain in WebCrypto.

Prefer ECDSA P-384 with SHA-384 for new endpoints that use classical signatures. Support independent P-384 and P-256 session keys under a composite primary key.

Verify selective rotations and revocations in signed WebTTY histories.

Run independent browser clients against one persistent WebTTY server with the local enrollment example.
