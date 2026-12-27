// See LICENSE file in the project root for license information.

import type { WebTTYProofSignature } from "./auth-proof";

import type { WebTTYSigningPrivateKey } from "./composite-signature";
import { signComposite } from "./composite-signature";
import { verifyComposite } from "./composite-signature";
import { webCryptoECDSARawSignatureToDER } from "./ecdsa-codec";
import { webCryptoECDSADERToRawSignature } from "./ecdsa-codec";
import { sha256 } from "./proof-bytes";

export * from "./proof-bytes";

export async function signWebTTYProofTranscript(
  privateKey: WebTTYSigningPrivateKey,
  transcriptBytes: Uint8Array,
  transcriptHash: Uint8Array,
): Promise<WebTTYProofSignature> {
  if (transcriptHash.byteLength !== 32) {
    throw new Error("WebTTY proof transcript hash must be 32 bytes");
  }
  if ("mlDSA" in privateKey)
    return {
      signature: await signComposite(privateKey, transcriptHash),
      transcriptHash,
    };
  const key = isCryptoKey(privateKey)
    ? privateKey
    : await globalThis.crypto.subtle.importKey(
        "pkcs8",
        copyBufferSource(privateKey),
        { name: "ECDSA", namedCurve: "P-256" },
        false,
        ["sign"],
      );
  const rawSignature = new Uint8Array(
    await globalThis.crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      copyBufferSource(transcriptBytes),
    ),
  );
  return {
    signature: webCryptoECDSARawSignatureToDER(rawSignature),
    transcriptHash,
  };
}

function isCryptoKey(value: CryptoKey | Uint8Array): value is CryptoKey {
  return typeof CryptoKey !== "undefined" && value instanceof CryptoKey;
}

export async function verifyWebTTYProofTranscript(
  publicKey: Uint8Array,
  transcriptBytes: Uint8Array,
  signature: Uint8Array,
): Promise<boolean> {
  if (publicKey.byteLength === 2049)
    return verifyComposite(publicKey, await sha256(transcriptBytes), signature);
  const key = await globalThis.crypto.subtle.importKey(
    "spki",
    copyBufferSource(publicKey),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["verify"],
  );
  return globalThis.crypto.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    copyBufferSource(webCryptoECDSADERToRawSignature(signature)),
    copyBufferSource(transcriptBytes),
  );
}

function copyBufferSource(value: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(value.byteLength);
  copy.set(value);
  return copy.buffer;
}
