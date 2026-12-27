// See LICENSE file in the project root for license information.

const signingKeyIDDomain = "rstream-webtty-signing-key-id-v1";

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

export async function webTTYSigningKeyID(
  publicKey: Uint8Array,
): Promise<Uint8Array> {
  return sha256(concat(utf8(signingKeyIDDomain), publicKey));
}
