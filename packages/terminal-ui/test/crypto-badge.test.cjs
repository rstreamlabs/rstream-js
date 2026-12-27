// See LICENSE file in the project root for license information.

const assert = require("node:assert/strict");
const test = require("node:test");
const { webTTYCryptoSuites } = require("@rstreamlabs/webtty");

test("only a mutually authenticated session can turn the badge green", async () => {
  const { verifiedWebTTYCryptoInfo, webTTYCryptoBadgeState: state } =
    await import("../dist/webtty-security.js");
  const proposed = {
    payloadCrypto: {
      cryptoInfo: { mode: "end-to-end", keyAgreement: "HPKE X-Wing" },
    },
  };
  assert.equal(verifiedWebTTYCryptoInfo({}), null);
  assert.equal(state("connecting", proposed), "pending");
  assert.equal(state("connected", proposed), "failed");
  assert.equal(state("completed", proposed), "failed");
  assert.equal(state("connected", undefined), null);
  for (const cryptoSuite of webTTYCryptoSuites) {
    const info = verifiedWebTTYCryptoInfo({ cryptoSuite });
    assert.equal(info.signature, cryptoSuite.signature);
    assert.equal(info.hybridKeyExchange, [3, 4, 7].includes(cryptoSuite.id));
    assert.equal(info.hybridAuthentication, [4, 5, 6].includes(cryptoSuite.id));
    assert.equal(
      info.keyAgreement,
      [3, 4, 7].includes(cryptoSuite.id)
        ? "HPKE X-Wing"
        : [1, 5, 8].includes(cryptoSuite.id)
          ? "HPKE X25519"
          : "ECDH P-256",
    );
    assert.equal(state("connected", proposed, info), "verified");
    assert.equal(state("completed", proposed, info), "closed");
    assert.equal(state("error", proposed, info), "failed");
    assert.equal(state("connecting", proposed, info), "pending");
  }
});

test("every authenticated session request shows a pending indicator", async () => {
  const { webTTYSecurityExpectsE2E, webTTYCryptoBadgeState } =
    await import("../dist/webtty-security.js");
  assert.equal(webTTYSecurityExpectsE2E(undefined), false);
  assert.equal(webTTYSecurityExpectsE2E({}), false);
  for (const security of [
    { expectsAuthenticatedE2E: true },
    { keyrings: {} },
    { cryptoPolicy: { authentication: "required" } },
    { expectedServerIdentity: {} },
    { endpointIdentity: {} },
    { payloadCrypto: {} },
  ]) {
    assert.equal(webTTYSecurityExpectsE2E(security), true);
    assert.equal(webTTYCryptoBadgeState("connecting", security), "pending");
    assert.equal(webTTYCryptoBadgeState("error", security), "failed");
  }
});

test("grant metadata identifies the payload key without proving peer identity", async () => {
  const {
    describeWebTTYPayloadCrypto,
    formatWebTTYCryptoSessionId,
    webTTYCryptoBadgeState,
  } = await import("../dist/webtty-security.js");
  const payloadKeyId = Uint8Array.from({ length: 12 }, (_, i) => i + 1);
  const payloadCrypto = {
    sessionKeyGrant: {
      keyEnvelopeSuite: "hpke-x25519-hkdf-sha256-aes-256-gcm",
      payloadKeyId,
      payloadSuite: "aes-256-gcm",
    },
  };
  const info = describeWebTTYPayloadCrypto(payloadCrypto);
  assert.equal(info.mode, "end-to-end");
  assert.equal(info.payloadCipher, "AES-256-GCM");
  assert.equal(info.payloadNonceBits, 96);
  assert.equal(info.payloadTagBits, 128);
  assert.deepEqual(info.payloadKeyId, payloadKeyId);
  assert.equal(formatWebTTYCryptoSessionId(undefined), null);
  assert.equal(formatWebTTYCryptoSessionId(new Uint8Array()), null);
  assert.equal(
    formatWebTTYCryptoSessionId(payloadKeyId),
    "010203040506...090a0b0c",
  );
  assert.equal(
    webTTYCryptoBadgeState("connected", { payloadCrypto }),
    "failed",
  );
});
