// See LICENSE file in the project root for license information.

import { concat } from "./proof-bytes";

export function webCryptoECDSARawSignatureToDER(
  signature: Uint8Array,
  width = 32,
): Uint8Array {
  if (signature.byteLength !== 2 * width) {
    throw new Error("invalid WebTTY ECDSA raw signature length");
  }
  const r = derInteger(signature.subarray(0, width));
  const s = derInteger(signature.subarray(width));
  const body = concat(r, s);
  return concat(new Uint8Array([0x30, body.byteLength]), body);
}

export function webCryptoECDSADERToRawSignature(
  signature: Uint8Array,
  width = 32,
): Uint8Array {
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
  return concat(leftPad(r.value, width), leftPad(s.value, width));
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
  if (
    ((encodedValue[0] ?? 0) & 0x80) !== 0 ||
    (encodedValue[0] === 0 &&
      (encodedValue.byteLength === 1 || ((encodedValue[1] ?? 0) & 0x80) === 0))
  )
    throw new Error(
      "WebTTY ECDSA signature integer is not positive canonical DER",
    );
  const value =
    encodedValue.byteLength > 1 && encodedValue[0] === 0
      ? encodedValue.subarray(1)
      : encodedValue;
  return { nextOffset: end, value };
}

function leftPad(value: Uint8Array, width: number): Uint8Array {
  if (value.byteLength > width) {
    throw new Error("WebTTY ECDSA integer is too large");
  }
  const out = new Uint8Array(width);
  out.set(value, width - value.byteLength);
  return out;
}
