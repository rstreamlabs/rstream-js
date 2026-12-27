// See LICENSE file in the project root for license information.

import { exportWebTTYCompositeSigningKey } from "./composite-signature";
import { generateWebTTYCompositeSigningIdentity } from "./composite-signature";
import { importWebTTYCompositeSigningIdentity } from "./composite-signature";
import { signWorkspace } from "./composite-signature";
import { verifyWorkspace } from "./composite-signature";
import { utf8 } from "./proof-bytes";
import { xWingOpen } from "./xwing";
import { xWingSeal } from "./xwing";
import { xWingSuite } from "./xwing";

const info = utf8("rstream.workspace_key_envelope.v2");

async function generateEncryption() {
  const { kem } = await xWingSuite();
  const pair = await kem.generateKeyPair();
  return {
    privateKey: new Uint8Array(await kem.serializePrivateKey(pair.privateKey)),
    publicKey: new Uint8Array(await kem.serializePublicKey(pair.publicKey)),
  };
}

async function encryptionPublicKey(privateKey: Uint8Array) {
  if (privateKey.length !== 32)
    throw new Error("Invalid workspace X-Wing seed.");
  const { kem } = await xWingSuite();
  const pair = await kem.generateKeyPairDerand(new Uint8Array(privateKey));
  return new Uint8Array(await kem.serializePublicKey(pair.publicKey));
}

async function seal(
  publicKey: Uint8Array,
  binding: Uint8Array,
  plaintext: Uint8Array,
) {
  if (publicKey.length !== 1216 || !binding.length || !plaintext.length)
    throw new Error("Invalid workspace envelope input.");
  return xWingSeal(publicKey, info, binding, plaintext);
}

async function open(
  identity: { privateKey: Uint8Array; publicKey: Uint8Array },
  binding: Uint8Array,
  encapsulatedKey: Uint8Array,
  ciphertext: Uint8Array,
) {
  if (!binding.length || ciphertext.length <= 16)
    throw new Error("Invalid workspace envelope.");
  return xWingOpen(identity, encapsulatedKey, info, binding, ciphertext);
}

// V2 protects workspace bundles separately from WebTTY session keys and proofs.
export const workspaceProtectionV2 = Object.freeze({
  generateEncryption,
  encryptionPublicKey,
  seal,
  open,
  generateSigning: generateWebTTYCompositeSigningIdentity,
  importSigning: importWebTTYCompositeSigningIdentity,
  exportSigning: exportWebTTYCompositeSigningKey,
  sign: signWorkspace,
  verify: verifyWorkspace,
});
