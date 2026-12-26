// See LICENSE file in the project root for license information.

const assert = require("node:assert/strict");
const test = require("node:test");
const webtty = require("../dist/index.js");
const cases = require("./fixtures/crypto-selection-v1.json");

for (const vector of cases) {
  test("WebTTY crypto policy - " + vector.name, () => {
    const select = () =>
      webtty.selectWebTTYCryptoSuite(
        vector.server,
        vector.client,
        ...(vector.policies ?? []),
      );
    if (vector.error === "invalid") {
      assert.throws(select, /invalid WebTTY crypto policy or offer/);
    } else if (vector.error === "no-match") {
      assert.throws(select, /no compatible WebTTY crypto suite/);
    } else {
      assert.equal(select().id, vector.selected);
    }
  });
}

test("WebTTY crypto suite catalogue is immutable", () => {
  const suites = webtty.webTTYCryptoSuites;
  assert.ok(Object.isFrozen(suites));
  assert.equal(new Set(suites.map((s) => s.id)).size, suites.length);
  for (const suite of suites) {
    assert.ok(Object.isFrozen(suite));
    assert.equal(webtty.selectWebTTYCryptoSuite([suite.id], [suite.id]), suite);
  }
});
