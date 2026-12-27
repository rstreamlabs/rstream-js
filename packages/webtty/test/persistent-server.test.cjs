// See LICENSE file in the project root for license information.

const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { mkdtempSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const test = require("node:test");
const sdk = require("../dist/index.js");

test("independent demo approvals verify both pins and restrict each signer", async (t) => {
  const directory = mkdtempSync(join(tmpdir(), "webtty-example-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  async function enroll(authentication) {
    const { signing, encryption } = await sdk.generateWebTTYEndpointIdentity({
      policy: { keyExchange: "required", authentication },
    });
    const data = await sdk.createWebTTYPublicKeyring("webtty", {
      signing,
      encryption: [encryption],
      validFrom: new Date(Date.now() - 10000),
      validUntil: new Date(Date.now() + 60000),
    });
    const path = join(directory, authentication + ".pub.json");
    writeFileSync(path, data);
    return [path, (await sdk.parseWebTTYPublicKeyring(data)).fingerprint];
  }
  const first = await enroll("required");
  const second = await enroll("disabled");
  const approve = (...args) =>
    execFileSync(
      process.execPath,
      [join(__dirname, "../examples/persistent-server/approve.mjs"), ...args],
      { encoding: "utf8", stdio: "pipe" },
    );
  const result = JSON.parse(approve(...first, ...second));
  assert.deepEqual(
    result.map((entry) => entry.authentication),
    ["required", "disabled"],
  );
  assert.notEqual(result[0].keyring.id, result[1].keyring.id);
  assert.throws(() => approve(...first, ...first), /distinct browser/);
  assert.throws(
    () => approve(...first, second[0], first[1]),
    /identity mismatch/,
  );
});
