// See LICENSE file in the project root for license information.

export async function xWingSuite() {
  const hpke = await import("@hpke/core");
  const { XWing } = await import("@hpke/hybridkem-x-wing");
  const kem = new XWing();
  return {
    kem,
    suite: new hpke.CipherSuite({
      kem,
      kdf: new hpke.HkdfSha256(),
      aead: new hpke.Aes256Gcm(),
    }),
  };
}

export async function xWingSeal(
  publicKey: Uint8Array,
  info: Uint8Array,
  aad: Uint8Array,
  plaintext: Uint8Array,
) {
  const { kem, suite } = await xWingSuite();
  const recipientPublicKey = await kem.deserializePublicKey(publicKey);
  const sender = await suite.createSenderContext({ recipientPublicKey, info });
  return {
    encapsulatedKey: new Uint8Array(sender.enc),
    wrappedKey: new Uint8Array(await sender.seal(plaintext, aad)),
  };
}

export async function xWingOpen(
  identity: { privateKey: Uint8Array; publicKey: Uint8Array },
  encapsulatedKey: Uint8Array,
  info: Uint8Array,
  aad: Uint8Array,
  wrappedKey: Uint8Array,
): Promise<Uint8Array> {
  const { kem, suite } = await xWingSuite();
  if (
    encapsulatedKey.byteLength !== kem.encSize ||
    wrappedKey.byteLength < 16 ||
    identity.privateKey.byteLength !== 32
  ) {
    throw new Error("Invalid WebTTY X-Wing envelope length");
  }
  const pair = await kem.generateKeyPairDerand(
    new Uint8Array(identity.privateKey),
  );
  const publicKey = new Uint8Array(
    await kem.serializePublicKey(pair.publicKey),
  );
  if (
    publicKey.length !== identity.publicKey.length ||
    !publicKey.every((b, i) => b === identity.publicKey[i])
  ) {
    throw new Error("WebTTY X-Wing identity keys do not match");
  }
  const recipient = await suite.createRecipientContext({
    recipientKey: pair.privateKey,
    enc: encapsulatedKey,
    info,
  });
  return new Uint8Array(await recipient.open(wrappedKey, aad));
}
