// See LICENSE file in the project root for license information.

const assert = require("node:assert/strict");
const test = require("node:test");
const sdk = require("../dist/index.js");
const vector = require("./fixtures/keyring-public-v2.json");
const start = new Date(1910000000 * 1000);
const end = new Date(1910003600 * 1000);

test("Go public key history and approved rotation", async () => {
  const initial = JSON.stringify({
    ...vector,
    history: vector.history.slice(0, 1),
  });
  const trusted = await sdk.parseWebTTYPublicKeyring(initial);
  const data = JSON.stringify(vector);
  const next = await sdk.acceptWebTTYKeyringUpdate(trusted, data, start);
  assert.equal(next.fingerprint, "Z1B6rHQ9-y3eQJsBHDyE5HWWzuhFjPL-2DW1F13NOVc");
  const active = sdk.activeWebTTYKeyGeneration(next, start);
  assert.ok(Object.isFrozen(active.encryption[0]));
  assert.deepEqual(
    active.encryption.map((k) => k.algorithm),
    [1, 4],
  );
  assert.throws(() => sdk.activeWebTTYKeyGeneration(next, end), /no active/);
  assert.throws(
    () => sdk.activeWebTTYKeyGeneration(next, new Date(NaN)),
    /no active/,
  );
  await assert.rejects(sdk.acceptWebTTYKeyringUpdate(next, initial, start));
  await assert.rejects(sdk.acceptWebTTYKeyringUpdate(next, data, start));
  await assert.rejects(
    sdk.acceptWebTTYKeyringUpdate(trusted, data, new Date(0)),
  );
  await assert.rejects(
    sdk.acceptWebTTYKeyringUpdate(
      { ...trusted, fingerprint: next.fingerprint },
      data,
      start,
    ),
  );
});

test("reject malformed fields, duplicate names and inconsistent authorization", async () => {
  const data = JSON.stringify(vector);
  for (const edit of [
    (d) => (d.usage = "workspace"),
    (d) => (d.history[1].generation = 3),
    (d) => (d.history[1].encryption[0].private = "secret"),
    (d) => (d.history[1].encryption[0].algorithm = 4),
    (d) => d.history[1].not_after++,
    (d) => delete d.history[1].authorization,
    (d) => (d.history[1].proof = d.history[0].proof),
    (d) => (d.history[0].revoked = true),
    (d) => d.history[1].encryption.push(d.history[1].encryption[0]),
  ]) {
    const doc = structuredClone(vector);
    edit(doc);
    await assert.rejects(sdk.parseWebTTYPublicKeyring(JSON.stringify(doc)));
  }
  await assert.rejects(
    sdk.parseWebTTYPublicKeyring(
      data.replace('"version":2', '"version":2,"version":2'),
    ),
  );
});

async function revision() {
  return {
    signing: await sdk.generateWebTTYSigningIdentity(),
    encryption: [
      await sdk.generateWebTTYE2EIdentity(sdk.webTTYHybridKeyEnvelopeSuite),
    ],
    validFrom: start,
    validUntil: end,
  };
}

test("browser device enrollment, rotation and terminal revocation", async () => {
  const first = await revision();
  const data = await sdk.createWebTTYPublicKeyring("workspace-device", first);
  assert.ok(!data.includes("private"));
  const trusted = await sdk.parseWebTTYPublicKeyring(data);
  const auth = { keyring: trusted, privateKey: first.signing.privateKey };
  const second = await revision();
  await assert.rejects(
    sdk.createWebTTYPublicKeyring("workspace-device", {
      ...first,
      encryption: [
        { ...first.encryption[0], privateKey: second.encryption[0].privateKey },
      ],
    }),
  );
  await assert.rejects(
    sdk.rotateWebTTYPublicKeyring(
      { ...auth, privateKey: second.signing.privateKey },
      second,
    ),
  );
  const update = await sdk.rotateWebTTYPublicKeyring(auth, second);
  const rotated = await sdk.acceptWebTTYKeyringUpdate(trusted, update, start);
  const revoked = await sdk.revokeWebTTYPublicKeyring(
    { keyring: rotated, privateKey: second.signing.privateKey },
    start,
  );
  const terminal = await sdk.acceptWebTTYKeyringUpdate(rotated, revoked, start);
  assert.throws(
    () => sdk.activeWebTTYKeyGeneration(terminal, start),
    /no active/,
  );
  await assert.rejects(
    sdk.rotateWebTTYPublicKeyring(
      { ...auth, keyring: terminal },
      await revision(),
    ),
  );
});

test("selective revisions bind the revoked ID and reject reinstatement", async () => {
  const first = await revision();
  const added = await revision();
  const original = await sdk.parseWebTTYPublicKeyring(
    await sdk.createWebTTYPublicKeyring("webtty", first),
  );
  const authorize = (keyring) => ({
    keyring,
    privateKey: first.signing.privateKey,
  });
  const rotate = (previous, next) =>
    sdk.rotateWebTTYPublicKeyring(authorize(previous), next);
  const old = original.history[0].encryption[0].id;
  const replacement = { ...first, encryption: added.encryption };
  const data = await rotate(original, { ...replacement, revokedKeyId: old });
  const advanced = await sdk.acceptWebTTYKeyringUpdate(original, data, start);
  assert.equal(advanced.id, original.id);
  assert.equal(advanced.history.at(-1).revoked_id, old);
  await assert.rejects(rotate(advanced, first));
  await assert.rejects(rotate(advanced, { ...replacement, revokedKeyId: old }));
  await assert.rejects(rotate(original, { ...first, revokedKeyId: old }));
  await assert.rejects(
    rotate(original, {
      ...replacement,
      validUntil: new Date(end.getTime() + 1000),
    }),
  );
  const altered = JSON.parse(data);
  delete altered.history[1].revoked_id;
  await assert.rejects(sdk.parseWebTTYPublicKeyring(JSON.stringify(altered)));
});

test("Go selective recipient revocation has the same history fingerprint", async () => {
  const update = require("./fixtures/selective-go.json");
  const ring = await sdk.parseWebTTYPublicKeyring(JSON.stringify(update));
  assert.equal(ring.fingerprint, "p62NzUN4ZGRrEYnjgIGEl4MYGdBFWyzNdDvmVJfD6TQ");
  assert.equal(ring.history[2].revoked_id, ring.history[0].encryption[0].id);
});
