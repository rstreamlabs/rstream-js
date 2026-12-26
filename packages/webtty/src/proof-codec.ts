// See LICENSE file in the project root for license information.

import type { WebTTYProofSignature } from "./auth-proof";

export function lengthPrefixed(value: Uint8Array | undefined): Uint8Array {
  const data = value === undefined ? new Uint8Array() : new Uint8Array(value);
  return concat(be32(data.byteLength), data);
}

export function be32(value: number): Uint8Array {
  const out = new Uint8Array(4);
  new DataView(out.buffer).setUint32(0, value, false);
  return out;
}

export function concat(...chunks: Uint8Array[]): Uint8Array {
  const length = chunks.reduce((acc, chunk) => acc + chunk.byteLength, 0);
  const out = new Uint8Array(length);
  chunks.reduce((offset, chunk) => {
    out.set(chunk, offset);
    return offset + chunk.byteLength;
  }, 0);
  return out;
}

export function utf8(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

export async function sha256(value: Uint8Array): Promise<Uint8Array> {
  if (globalThis.crypto?.subtle === undefined) {
    throw new Error("WebCrypto subtle is not available in this runtime");
  }
  const data = new Uint8Array(value.byteLength);
  data.set(value);
  return new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", data));
}

export async function signWebTTYProofTranscript(
  privateKey: CryptoKey | Uint8Array,
  transcriptBytes: Uint8Array,
  transcriptHash: Uint8Array,
): Promise<WebTTYProofSignature> {
  if (transcriptHash.byteLength !== 32) {
    throw new Error("WebTTY proof transcript hash must be 32 bytes");
  }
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

function webCryptoECDSARawSignatureToDER(signature: Uint8Array): Uint8Array {
  if (signature.byteLength !== 64) {
    throw new Error("WebTTY ECDSA P-256 raw signature must be 64 bytes");
  }
  const r = derInteger(signature.subarray(0, 32));
  const s = derInteger(signature.subarray(32, 64));
  const body = concat(r, s);
  return concat(new Uint8Array([0x30, body.byteLength]), body);
}

function webCryptoECDSADERToRawSignature(signature: Uint8Array): Uint8Array {
  if (signature.byteLength < 8 || signature[0] !== 0x30) {
    throw new Error("WebTTY ECDSA signature is not a DER sequence");
  }
  const sequenceLength = signature[1] ?? 0;
  if (sequenceLength + 2 !== signature.byteLength) {
    throw new Error(
      "WebTTY ECDSA signature has an invalid DER sequence length",
    );
  }
  const r = readDERInteger(signature, 2);
  const s = readDERInteger(signature, r.nextOffset);
  if (s.nextOffset !== signature.byteLength) {
    throw new Error("WebTTY ECDSA signature has trailing DER data");
  }
  return concat(leftPad32(r.value), leftPad32(s.value));
}

function derInteger(value: Uint8Array): Uint8Array {
  const firstNonZeroOffset = value.findIndex((byte) => byte !== 0);
  const offset =
    firstNonZeroOffset === -1
      ? Math.max(0, value.byteLength - 1)
      : firstNonZeroOffset;
  const unsignedInteger = value.subarray(offset);
  const integer =
    ((unsignedInteger[0] ?? 0) & 0x80) !== 0
      ? concat(new Uint8Array([0]), unsignedInteger)
      : unsignedInteger;
  return concat(new Uint8Array([0x02, integer.byteLength]), integer);
}

function readDERInteger(
  signature: Uint8Array,
  offset: number,
): { nextOffset: number; value: Uint8Array } {
  if (offset + 1 >= signature.byteLength || signature[offset] !== 0x02) {
    throw new Error("WebTTY ECDSA signature is missing a DER integer");
  }
  const length = signature[offset + 1] ?? 0;
  const start = offset + 2;
  const end = start + length;
  if (length === 0 || end > signature.byteLength) {
    throw new Error("WebTTY ECDSA signature has an invalid DER integer length");
  }
  const encodedValue = signature.subarray(start, end);
  const value =
    encodedValue.byteLength > 1 && encodedValue[0] === 0
      ? encodedValue.subarray(1)
      : encodedValue;
  if (value.byteLength > 32) {
    throw new Error("WebTTY ECDSA P-256 integer is too large");
  }
  return { nextOffset: end, value };
}

function leftPad32(value: Uint8Array): Uint8Array {
  if (value.byteLength > 32) {
    throw new Error("WebTTY ECDSA P-256 integer is too large");
  }
  const out = new Uint8Array(32);
  out.set(value, 32 - value.byteLength);
  return out;
}
