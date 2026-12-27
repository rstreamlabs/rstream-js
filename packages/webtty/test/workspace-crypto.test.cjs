// See LICENSE file in the project root for license information.

const assert = require("node:assert/strict");
const test = require("node:test");
const { workspaceProtectionV2: provider } = require("../dist/index.js");

test("workspace envelopes bind recipient keys, application context and ciphertext", async () => {
  const identity = await provider.generateEncryption();
  const other = await provider.generateEncryption();
  assert.equal(identity.publicKey.length, 1216);
  assert.deepEqual(await provider.encryptionPublicKey(identity.privateKey),identity.publicKey);
  const aad = new TextEncoder().encode("workspace/device");
  const plaintext = crypto.getRandomValues(new Uint8Array(4720));
  const { encapsulatedKey, wrappedKey } = await provider.seal(identity.publicKey, aad, plaintext);
  assert.equal(encapsulatedKey.length, 1120);
  assert.deepEqual(await provider.open(identity,aad,encapsulatedKey,wrappedKey),plaintext);
  await assert.rejects(provider.open(other,aad,encapsulatedKey,wrappedKey));
  await assert.rejects(provider.open({...identity,publicKey:other.publicKey},aad,encapsulatedKey,wrappedKey));
  await assert.rejects(provider.open(identity,aad.slice(1),encapsulatedKey,wrappedKey));
  await assert.rejects(provider.open(identity,aad,encapsulatedKey.slice(1),wrappedKey));
  wrappedKey[0] ^= 1;
  await assert.rejects(provider.open(identity,aad,encapsulatedKey,wrappedKey));
});

test("workspace authentication requires both components and the workspace context", async () => {
  const key = await provider.generateSigning();
  const payload = new TextEncoder().encode('{"type":"workspace.device.proof"}');
  const signature = await provider.sign(key.privateKey,payload);
  assert.ok(await provider.verify(key.publicKey,payload,signature));
  await assert.rejects(provider.exportSigning(key.privateKey));
  assert.equal(await provider.verify(key.publicKey,payload.slice(1),signature),false);
  for (const index of [0, signature.length-1]) {
    const changed = signature.slice();
    changed[index] ^= 1;
    assert.equal(await provider.verify(key.publicKey,payload,changed),false);
  }
  assert.equal(await provider.verify(key.publicKey,payload,signature.slice(0,3309)),false);
});
