// See LICENSE file in the project root for license information.

import type { WebTTYSigningIdentity } from "./auth-proof";
import { webCryptoECDSADERToRawSignature } from "./ecdsa-codec";
import { webCryptoECDSARawSignatureToDER } from "./ecdsa-codec";
import { concat } from "./proof-bytes";
import { utf8 } from "./proof-bytes";
import { webTTYSigningKeyID } from "./proof-bytes";

const prefix = utf8("CompositeAlgorithmSignatures2025");
const label = utf8("COMPSIG-MLDSA65-ECDSA-P384-SHA512");
const webTTYContext = utf8("rstream-webtty-v1");
const workspaceContext = utf8("rstream-workspace-v2");
const pq = { name: "ML-DSA-65" };
const pqSignature = { ...pq, context: new Uint8Array(label) };
const ec = { name: "ECDSA", namedCurve: "P-384" };
const ecSignature = { name: "ECDSA", hash: "SHA-384" };
const pqPublicSize = 1952;
const pqSignatureSize = 3309;
const pqSPKI = octets("308207b2300b0609608648016503040312038207a100");
const pqPKCS8 = octets("3034020100300b060960864801650304031204228020");
const ecPKCS8 = octets("3057020100301006072a8648ce3d020106052b810400220440");
const ecHeader = octets("303e0201010430");
const ecCurve = octets("a00706052b81040022");

export interface WebTTYCompositePrivateKey {
  readonly mlDSA: CryptoKey;
  readonly ecdsa: CryptoKey;
  readonly keyId: Uint8Array;
}

type CompositeIdentity = WebTTYSigningIdentity & {
  privateKey: WebTTYCompositePrivateKey;
};

export type WebTTYSigningPrivateKey =
  CryptoKey | Uint8Array | WebTTYCompositePrivateKey;

function octets(hex: string) {
  return Uint8Array.from(hex.match(/../g) ?? [], (pair) =>
    Number.parseInt(pair, 16),
  );
}

function starts(value: Uint8Array, header: Uint8Array) {
  return header.every((b, i) => value[i] === b);
}

function bytes(value: Uint8Array) {
  return new Uint8Array(value);
}

async function pair(algorithm: Algorithm, extractable: boolean) {
  const result = await globalThis.crypto.subtle.generateKey(
    algorithm,
    extractable,
    ["sign", "verify"],
  );
  if (!("privateKey" in result))
    throw new Error("WebTTY requires an asymmetric signing key pair");
  return result;
}

async function identity(
  publicKey: Uint8Array,
  mlDSA: CryptoKey,
  ecdsa: CryptoKey,
): Promise<CompositeIdentity> {
  const keyId = await webTTYSigningKeyID(publicKey);
  return {
    keyId,
    publicKey,
    privateKey: { mlDSA, ecdsa, keyId: bytes(keyId) },
  };
}

// Generate non-extractable WebCrypto signing keys unless an explicit export is needed.
export async function generateWebTTYCompositeSigningIdentity(
  options: { extractable?: boolean } = {},
): Promise<CompositeIdentity> {
  const extractable = options.extractable ?? false;
  const [first, second] = await Promise.all([
    pair(pq, extractable),
    pair(ec, extractable),
  ]);
  const spki = new Uint8Array(
    await globalThis.crypto.subtle.exportKey("spki", first.publicKey),
  );
  const point = new Uint8Array(
    await globalThis.crypto.subtle.exportKey("raw", second.publicKey),
  );
  if (
    spki.length !== pqSPKI.length + pqPublicSize ||
    !starts(spki, pqSPKI) ||
    point.length !== 97 ||
    point[0] !== 4
  )
    throw new Error("Unexpected WebTTY composite public key encoding");
  return identity(
    concat(spki.subarray(pqSPKI.length), point),
    first.privateKey,
    second.privateKey,
  );
}

// Serialize an extractable identity in the raw RFC 10073 private key format.
export async function exportWebTTYCompositeSigningKey(
  key: WebTTYSigningPrivateKey,
): Promise<Uint8Array> {
  if (!("mlDSA" in key) || !key.mlDSA.extractable || !key.ecdsa.extractable)
    throw new Error("WebTTY composite signing key is not exportable");
  const pkcs8 = new Uint8Array(
    await globalThis.crypto.subtle.exportKey("pkcs8", key.mlDSA),
  );
  try {
    const jwk = await globalThis.crypto.subtle.exportKey("jwk", key.ecdsa);
    if (
      !jwk.d ||
      jwk.crv !== "P-384" ||
      jwk.d.length !== 64 ||
      pkcs8.length !== pqPKCS8.length + 32 ||
      !starts(pkcs8, pqPKCS8)
    )
      throw new Error("Unexpected WebTTY composite private key encoding");
    const scalar = Uint8Array.from(
      atob(jwk.d.replace(/-/g, "+").replace(/_/g, "/")),
      (char) => char.charCodeAt(0),
    );
    const out = concat(
      pkcs8.subarray(pqPKCS8.length),
      ecHeader,
      scalar,
      ecCurve,
    );
    scalar.fill(0);
    return out;
  } finally {
    pkcs8.fill(0);
  }
}

// Validate both components before returning non-extractable signing handles.
export async function importWebTTYCompositeSigningIdentity(
  publicKey: Uint8Array,
  privateKey: Uint8Array,
): Promise<CompositeIdentity> {
  const pinned = bytes(publicKey);
  if (
    pinned.length !== 2049 ||
    pinned[pqPublicSize] !== 4 ||
    privateKey.length !== 96 ||
    !starts(privateKey.subarray(32), ecHeader) ||
    !starts(privateKey.subarray(87), ecCurve)
  )
    throw new Error("Invalid WebTTY composite key format");
  const first = bytes(concat(pqPKCS8, privateKey.subarray(0, 32)));
  const second = bytes(concat(ecPKCS8, privateKey.subarray(32)));
  try {
    const [mlDSA, ecdsa] = await Promise.all([
      globalThis.crypto.subtle.importKey("pkcs8", first, pq, false, ["sign"]),
      globalThis.crypto.subtle.importKey("pkcs8", second, ec, false, ["sign"]),
    ]);
    const result = await identity(pinned, mlDSA, ecdsa);
    const challenge = globalThis.crypto.getRandomValues(new Uint8Array(32));
    const signature = await signComposite(
      { mlDSA, ecdsa, keyId: result.keyId },
      challenge,
    );
    if (!(await verifyComposite(pinned, challenge, signature)))
      throw new Error("WebTTY composite signing key pair does not match");
    return result;
  } finally {
    first.fill(0);
    second.fill(0);
  }
}

async function representative(id: Uint8Array, digest: Uint8Array) {
  if (id.length !== 32 || digest.length !== 32)
    throw new Error("Invalid WebTTY signing key ID or transcript digest");
  return compositeInput(webTTYContext, concat(id, digest));
}

async function compositeInput(context: Uint8Array, message: Uint8Array) {
  const hash = await globalThis.crypto.subtle.digest("SHA-512", bytes(message));
  return bytes(
    concat(
      prefix,
      label,
      new Uint8Array([context.length]),
      context,
      new Uint8Array(hash),
    ),
  );
}

export async function signComposite(
  key: WebTTYCompositePrivateKey,
  digest: Uint8Array,
) {
  return signInput(key, await representative(key.keyId, digest));
}

export async function signWorkspace(
  key: WebTTYCompositePrivateKey,
  canonicalPayload: Uint8Array,
) {
  return signInput(
    key,
    await compositeInput(workspaceContext, canonicalPayload),
  );
}

async function signInput(
  key: WebTTYCompositePrivateKey,
  input: Uint8Array<ArrayBuffer>,
) {
  const [first, second] = await Promise.all([
    globalThis.crypto.subtle.sign(pqSignature, key.mlDSA, input),
    globalThis.crypto.subtle.sign(ecSignature, key.ecdsa, input),
  ]);
  if (first.byteLength !== pqSignatureSize)
    throw new Error("Invalid ML-DSA-65 signature size");
  return concat(
    new Uint8Array(first),
    webCryptoECDSARawSignatureToDER(new Uint8Array(second), 48),
  );
}

export async function verifyComposite(
  publicKey: Uint8Array,
  digest: Uint8Array,
  signature: Uint8Array,
) {
  const id = await webTTYSigningKeyID(publicKey);
  return verifyInput(publicKey, await representative(id, digest), signature);
}

export async function verifyWorkspace(
  publicKey: Uint8Array,
  canonicalPayload: Uint8Array,
  signature: Uint8Array,
) {
  return verifyInput(
    publicKey,
    await compositeInput(workspaceContext, canonicalPayload),
    signature,
  );
}

async function verifyInput(
  publicKey: Uint8Array,
  input: Uint8Array<ArrayBuffer>,
  signature: Uint8Array,
) {
  if (
    publicKey.length !== 2049 ||
    publicKey[pqPublicSize] !== 4 ||
    signature.length < pqSignatureSize + 8 ||
    signature.length > pqSignatureSize + 104
  )
    return false;
  const pqBytes = bytes(publicKey.subarray(0, pqPublicSize));
  const ecBytes = bytes(publicKey.subarray(pqPublicSize));
  const first = bytes(signature.subarray(0, pqSignatureSize));
  const second = bytes(
    webCryptoECDSADERToRawSignature(signature.subarray(pqSignatureSize), 48),
  );
  const subtle = globalThis.crypto.subtle;
  const ecdsa = await subtle.importKey("raw", ecBytes, ec, false, ["verify"]);
  if (!(await subtle.verify(ecSignature, ecdsa, second, input))) return false;
  const mlDSA = await importVerifier(pqBytes);
  if (mlDSA) return subtle.verify(pqSignature, mlDSA, first, input);
  const { ml_dsa65 } = await import("@noble/post-quantum/ml-dsa.js");
  return ml_dsa65.verify(first, input, pqBytes, { context: label });
}

async function importVerifier(publicKey: Uint8Array) {
  try {
    return await globalThis.crypto.subtle.importKey(
      "spki",
      bytes(concat(pqSPKI, publicKey)),
      pq,
      false,
      ["verify"],
    );
  } catch (error) {
    if (error instanceof DOMException && error.name === "NotSupportedError")
      return undefined;
    throw error;
  }
}
