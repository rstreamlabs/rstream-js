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
    assert.equal(info.hybridKeyExchange, [3, 4].includes(cryptoSuite.id));
    assert.equal(info.hybridAuthentication, [4, 5, 6].includes(cryptoSuite.id));
    assert.equal(
      info.keyAgreement,
      [3, 4].includes(cryptoSuite.id)
        ? "HPKE X-Wing"
        : [1, 5].includes(cryptoSuite.id)
          ? "HPKE X25519"
          : "ECDH P-256",
    );
    assert.equal(state("connected", proposed, info), "verified");
    assert.equal(state("completed", proposed, info), "closed");
    assert.equal(state("error", proposed, info), "failed");
    assert.equal(state("connecting", proposed, info), "pending");
  }
});
