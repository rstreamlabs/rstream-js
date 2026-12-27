// See LICENSE file in the project root for license information.

import type { WebTTYProofSignature } from "./auth-proof";

import type { WebTTYSigningPrivateKey } from "./composite-signature";
import { signComposite } from "./composite-signature";
import { verifyComposite } from "./composite-signature";
import { webCryptoECDSARawSignatureToDER } from "./ecdsa-codec";
import { webCryptoECDSADERToRawSignature } from "./ecdsa-codec";
import { sha256 } from "./proof-bytes";

export * from "./proof-bytes";

// WebTTY uses canonical, uncompressed SPKI for classical public keys.
// The matching named curve is enforced on import before any verification.
export function signingAlgorithm(publicKey: Uint8Array) {
  switch (publicKey.byteLength) {
    case 91:
      return 1;
    case 2049:
      return 2;
    case 120:
      return 3;
    default:
      throw new Error("Unsupported WebTTY signing public key.");
  }
}

export async function proofHash(message: Uint8Array, p384: boolean) {
  if (!p384) return sha256(message);
  return new Uint8Array(
    await globalThis.crypto.subtle.digest("SHA-384", copyBufferSource(message)),
  );
}

async function importSigningKey(key: CryptoKey | Uint8Array) {
  if (!(key instanceof Uint8Array)) return key;
  // PKCS#8 carries the curve. Import checks it before the signing operation.
  const bytes = copyBufferSource(key);
  for (const namedCurve of ["P-384", "P-256"]) {
    try {
      return await globalThis.crypto.subtle.importKey(
        "pkcs8",
        bytes,
        { name: "ECDSA", namedCurve },
        false,
        ["sign"],
      );
    } catch (error) {
      if (!(error instanceof DOMException) || error.name !== "DataError")
        throw error;
    }
  }
  throw new Error("Unsupported WebTTY signing private key.");
}

export async function signWebTTYProofTranscript(
  privateKey: WebTTYSigningPrivateKey,
  transcriptBytes: Uint8Array,
): Promise<WebTTYProofSignature> {
  if ("mlDSA" in privateKey) {
    const transcriptHash = await sha256(transcriptBytes);
    return {
      signature: await signComposite(privateKey, transcriptHash),
      transcriptHash,
    };
  }
  const key = await importSigningKey(privateKey);
  const { name, namedCurve } = key.algorithm as EcKeyAlgorithm;
  if (name !== "ECDSA" || (namedCurve !== "P-256" && namedCurve !== "P-384"))
    throw new Error("Unsupported WebTTY signing private key.");
  const p384 = namedCurve === "P-384";
  const rawSignature = new Uint8Array(
    await globalThis.crypto.subtle.sign(
      { name: "ECDSA", hash: p384 ? "SHA-384" : "SHA-256" },
      key,
      copyBufferSource(transcriptBytes),
    ),
  );
  return {
    signature: webCryptoECDSARawSignatureToDER(rawSignature, p384 ? 48 : 32),
    transcriptHash: await proofHash(transcriptBytes, p384),
  };
}

export async function verifyWebTTYProofTranscript(
  publicKey: Uint8Array,
  transcriptBytes: Uint8Array,
  signature: Uint8Array,
): Promise<boolean> {
  if (publicKey.byteLength === 2049)
    return verifyComposite(publicKey, await sha256(transcriptBytes), signature);
  const p384 = signingAlgorithm(publicKey) === 3;
  const key = await globalThis.crypto.subtle.importKey(
    "spki",
    copyBufferSource(publicKey),
    { name: "ECDSA", namedCurve: p384 ? "P-384" : "P-256" },
    false,
    ["verify"],
  );
  return globalThis.crypto.subtle.verify(
    { name: "ECDSA", hash: p384 ? "SHA-384" : "SHA-256" },
    key,
    copyBufferSource(
      webCryptoECDSADERToRawSignature(signature, p384 ? 48 : 32),
    ),
    copyBufferSource(transcriptBytes),
  );
}

function copyBufferSource(value: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(value.byteLength);
  copy.set(value);
  return copy.buffer;
}
