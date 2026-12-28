// See LICENSE file in the project root for license information.

import type { WebTTYSigningIdentity } from "./auth-proof";
import type { WebTTYE2EIdentity } from "./e2e-crypto";
import { webTTYFIPSCompatibleKeyEnvelopeSuite } from "./e2e-crypto";
import { webTTYHybridKeyEnvelopeSuite } from "./hybrid-profile";
import { signingAlgorithm } from "./proof-codec";
import { signWebTTYProofTranscript } from "./proof-codec";
import { webTTYSigningKeyID } from "./auth-proof";
import { createWebTTYE2EClientPayloadCrypto } from "./e2e-crypto";
import { createWebTTYE2EServerPayloadCrypto } from "./e2e-crypto";
import { decodeWebTTYE2EKeyMaterial } from "./e2e-crypto";
import { encodeWebTTYE2EKeyMaterial } from "./e2e-crypto";
import { webTTYE2EKeyID } from "./e2e-crypto";
import { xWingPublicKeySize } from "./hybrid-profile";
import { be32 } from "./proof-codec";
import { concat } from "./proof-codec";
import { lengthPrefixed } from "./proof-codec";
import { sha256 } from "./proof-codec";
import { utf8 } from "./proof-codec";
import { verifyWebTTYProofTranscript } from "./proof-codec";

export type WebTTYIdentityUsage =
  "webtty" | "workspace-device" | "workspace-service" | "workspace";

export interface WebTTYGenerationKey {
  readonly algorithm: number;
  readonly id: string;
  readonly public: string;
}

export interface WebTTYKeyGeneration {
  readonly generation: number;
  readonly not_before: number;
  readonly not_after: number;
  readonly revoked: boolean;
  readonly revoked_id?: string;
  readonly encryption: readonly WebTTYGenerationKey[];
  readonly signing: readonly WebTTYGenerationKey[];
  readonly proof?: string;
  readonly secondary_proof?: string;
  readonly tertiary_proof?: string;
  readonly authorization?: string;
}

export interface WebTTYPublicKeyring {
  readonly id: string;
  readonly usage: WebTTYIdentityUsage;
  readonly fingerprint: string;
  readonly history: readonly WebTTYKeyGeneration[];
}

const decode = decodeWebTTYE2EKeyMaterial;
const encode = encodeWebTTYE2EKeyMaterial;

function invalid(): never {
  throw new Error("invalid WebTTY public keyring");
}

function record(
  value: unknown,
  fields: string[],
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.keys(value).every((key) => fields.includes(key))
  );
}

function integer(value: unknown, max = 253402300799): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= max
  );
}

function material(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    encode(decode(value)) === value
  );
}

function keyList(keys: unknown): keys is WebTTYGenerationKey[] {
  return (
    Array.isArray(keys) &&
    keys.length <= 3 &&
    keys.every(
      (key: unknown) =>
        record(key, ["algorithm", "id", "public"]) &&
        integer(key.algorithm, 0xffffffff) &&
        material(key.id) &&
        material(key.public),
    )
  );
}

function generation(value: unknown): value is WebTTYKeyGeneration {
  return (
    record(value, [
      "generation",
      "not_before",
      "not_after",
      "revoked",
      "revoked_id",
      "encryption",
      "signing",
      "proof",
      "secondary_proof",
      "tertiary_proof",
      "authorization",
    ]) &&
    integer(value.generation, 128) &&
    integer(value.not_before) &&
    value.not_before > 0 &&
    integer(value.not_after) &&
    typeof value.revoked === "boolean" &&
    (value.revoked_id === undefined ||
      (!value.revoked && material(value.revoked_id))) &&
    keyList(value.encryption) &&
    keyList(value.signing) &&
    (value.secondary_proof === undefined || material(value.secondary_proof)) &&
    (value.tertiary_proof === undefined || material(value.tertiary_proof)) &&
    (value.proof === undefined || material(value.proof)) &&
    (value.authorization === undefined || material(value.authorization))
  );
}

function be64(value: number) {
  const out = new Uint8Array(8);
  new DataView(out.buffer).setBigUint64(0, BigInt(value), false);
  return out;
}

function keyBytes(keys: readonly WebTTYGenerationKey[]) {
  return concat(
    be32(keys.length),
    ...keys.map((k) =>
      concat(
        be32(k.algorithm),
        lengthPrefixed(decode(k.id)),
        lengthPrefixed(decode(k.public)),
      ),
    ),
  );
}

function generationDigest(
  usage: WebTTYIdentityUsage,
  id: string,
  previous: Uint8Array | undefined,
  g: WebTTYKeyGeneration,
) {
  return sha256(
    concat(
      lengthPrefixed(utf8("rstream-identity-generation-v2")),
      lengthPrefixed(utf8(usage)),
      lengthPrefixed(decode(id)),
      lengthPrefixed(previous),
      be32(g.generation),
      be64(g.not_before),
      be64(g.not_after),
      new Uint8Array([Number(g.revoked)]),
      keyBytes(g.encryption),
      keyBytes(g.signing),
      g.revoked_id ? lengthPrefixed(decode(g.revoked_id)) : new Uint8Array(),
    ),
  );
}

function generationTranscript(
  purpose:
    | "possession"
    | "secondary-possession"
    | "tertiary-possession"
    | "transition",
  digest: Uint8Array,
) {
  return concat(
    lengthPrefixed(utf8("rstream-identity-" + purpose + "-v2")),
    lengthPrefixed(digest),
  );
}

function checkContinuity(
  g: WebTTYKeyGeneration,
  previous: WebTTYKeyGeneration | undefined,
  seen: Set<string>,
  revoked: Set<string>,
) {
  if (g.revoked_id) {
    if (
      !seen.has(g.revoked_id) ||
      revoked.has(g.revoked_id) ||
      (decode(g.revoked_id).length !== 16 &&
        !previous?.signing.slice(1).some((k) => k.id === g.revoked_id))
    )
      invalid();
    revoked.add(g.revoked_id);
  }
  for (const key of [...g.signing, ...g.encryption]) {
    if (revoked.has(key.id)) invalid();
    if (seen.has(key.id)) {
      if (
        !previous ||
        g.not_after > previous.not_after ||
        ![...previous.signing, ...previous.encryption].some(
          (prior) =>
            prior.id === key.id &&
            prior.public === key.public &&
            prior.algorithm === key.algorithm,
        )
      )
        invalid();
    }
    seen.add(key.id);
  }
}

// Both public encodings end with the same uncompressed P-384 point when
// the underlying ECDSA key is reused. Their key identifiers are different.
function checkSigningRoles(history: readonly WebTTYKeyGeneration[]) {
  const roles = new Map<string, number>();
  for (const generation of history) {
    for (const key of generation.signing) {
      if (key.algorithm !== 2 && key.algorithm !== 3) continue;
      const point = encode(decode(key.public).subarray(-97));
      const previous = roles.get(point);
      if (previous !== undefined && previous !== key.algorithm) {
        throw new Error("WebTTY signing keys must be independent.");
      }
      roles.set(point, key.algorithm);
    }
  }
}

async function verifyKeys(g: WebTTYKeyGeneration) {
  const signer = g.signing[0];
  if (
    !signer ||
    g.signing.length > 3 ||
    new Set(g.signing.map((k) => k.algorithm)).size !== g.signing.length ||
    signer.algorithm !== signingAlgorithm(decode(signer.public)) ||
    (g.signing.length > 1 && signer.algorithm !== 2) ||
    g.signing.length >= 2 !== (g.secondary_proof !== undefined) ||
    (g.signing.length === 3) !== (g.tertiary_proof !== undefined) ||
    signer.id !== encode(await webTTYSigningKeyID(decode(signer.public))) ||
    g.encryption.length === 0 ||
    new Set(g.encryption.map((k) => k.algorithm)).size !== g.encryption.length
  )
    invalid();
  for (const key of g.encryption) {
    const bytes = decode(key.public);
    const length =
      key.algorithm === 4
        ? xWingPublicKeySize
        : key.algorithm === 1
          ? 32
          : key.algorithm === 3
            ? 65
            : 0;
    if (
      !length ||
      bytes.length !== length ||
      key.id !== encode(await webTTYE2EKeyID(bytes))
    )
      invalid();
    if (key.algorithm === 4) {
      const { XWing } = await import("@hpke/hybridkem-x-wing");
      await new XWing().deserializePublicKey(bytes);
    }
    if (key.algorithm === 3) {
      await globalThis.crypto.subtle.importKey(
        "raw",
        new Uint8Array(bytes),
        { name: "ECDH", namedCurve: "P-256" },
        false,
        [],
      );
    }
  }
  return decode(signer.public);
}

async function verifyRevision(
  g: WebTTYKeyGeneration,
  previous: WebTTYKeyGeneration | undefined,
  digest: Uint8Array,
) {
  if (previous) {
    const signer = previous.signing[0];
    if (
      previous.revoked ||
      !signer ||
      !g.authorization ||
      g.not_before < previous.not_before ||
      g.not_before >= previous.not_after ||
      !(await verifyWebTTYProofTranscript(
        decode(signer.public),
        generationTranscript("transition", digest),
        decode(g.authorization),
      ))
    )
      invalid();
  } else if (g.revoked || g.authorization !== undefined) invalid();
  if (g.revoked) {
    if (
      g.not_after !== 0 ||
      g.encryption.length ||
      g.signing.length ||
      g.secondary_proof !== undefined ||
      g.tertiary_proof !== undefined ||
      g.proof !== undefined
    )
      invalid();
    return;
  }
  if (g.not_after <= g.not_before || !g.proof) invalid();
  const signer = await verifyKeys(g);
  for (const [key, purpose, proof] of [
    [g.signing[1], "secondary-possession", g.secondary_proof],
    [g.signing[2], "tertiary-possession", g.tertiary_proof],
  ] as const) {
    if (!key) continue;
    const publicKey = decode(key.public);
    if (
      key.algorithm !== signingAlgorithm(publicKey) ||
      key.id !== encode(await webTTYSigningKeyID(publicKey)) ||
      !proof ||
      !(await verifyWebTTYProofTranscript(
        publicKey,
        generationTranscript(purpose, digest),
        decode(proof),
      ))
    )
      invalid();
  }
  if (
    !(await verifyWebTTYProofTranscript(
      signer,
      generationTranscript("possession", digest),
      decode(g.proof),
    ))
  )
    invalid();
}

function freezeGeneration(g: WebTTYKeyGeneration) {
  g.encryption.forEach(Object.freeze);
  g.signing.forEach(Object.freeze);
  Object.freeze(g.encryption);
  Object.freeze(g.signing);
  return Object.freeze(g);
}

async function verifyHistory(value: unknown, previous?: WebTTYPublicKeyring) {
  if (
    !record(value, ["version", "id", "usage", "history"]) ||
    value.version !== 2 ||
    !material(value.id) ||
    !Array.isArray(value.history) ||
    !value.history.length ||
    value.history.length > 128 ||
    !value.history.every(generation)
  )
    invalid();
  const { usage, id } = value;
  if (
    usage !== "webtty" &&
    usage !== "workspace-device" &&
    usage !== "workspace-service" &&
    usage !== "workspace"
  )
    invalid();
  const history = Object.freeze(value.history.map(freezeGeneration));
  if (
    history[0]?.signing[0]?.id !== id ||
    (previous &&
      (previous.id !== id ||
        previous.usage !== usage ||
        previous.history.length === 0 ||
        previous.history.length >= history.length))
  )
    invalid();
  checkSigningRoles(history);
  const seen = new Set<string>();
  const revoked = new Set<string>();
  const fingerprints: Uint8Array[] = [];
  for (const [index, g] of history.entries()) {
    if (g.generation !== index + 1) invalid();
    const digest = await generationDigest(
      usage,
      id,
      fingerprints[index - 1],
      g,
    );
    const prior = history[index - 1];
    if (
      previous &&
      index >= previous.history.length &&
      !g.revoked &&
      g.signing[0]?.algorithm !== prior?.signing[0]?.algorithm
    )
      invalid();
    checkContinuity(g, prior, seen, revoked);
    await verifyRevision(g, prior, digest);
    if (
      previous &&
      index + 1 === previous.history.length &&
      encode(digest) !== previous.fingerprint
    )
      invalid();
    fingerprints.push(digest);
  }
  const last = fingerprints.at(-1);
  if (!last) invalid();
  return Object.freeze({ id, usage, history, fingerprint: encode(last) });
}

function parseDocument(data: string): unknown {
  if (!data.length || data.length > 4 * 1024 * 1024) invalid();
  const value: unknown = JSON.parse(data);
  if (JSON.stringify(value) !== data.replace(/[ \n\t\r]/g, "")) invalid();
  return value;
}

export async function parseWebTTYPublicKeyring(
  data: string,
): Promise<WebTTYPublicKeyring> {
  return verifyHistory(parseDocument(data));
}

export function activeWebTTYKeyGeneration(
  ring: WebTTYPublicKeyring,
  now = new Date(),
): WebTTYKeyGeneration {
  const g = ring.history.at(-1);
  const seconds = Math.floor(now.getTime() / 1000);
  if (
    !g ||
    g.revoked ||
    !Number.isSafeInteger(seconds) ||
    seconds < g.not_before ||
    seconds >= g.not_after
  ) {
    throw new Error("no active WebTTY key generation");
  }
  return g;
}

export async function acceptWebTTYKeyringUpdate(
  previous: WebTTYPublicKeyring,
  data: string,
  now = new Date(),
): Promise<WebTTYPublicKeyring> {
  const next = await verifyHistory(parseDocument(data), previous);
  const last = next.history.at(-1);
  if (
    !last ||
    !Number.isFinite(now.getTime()) ||
    last.not_before > now.getTime() / 1000
  )
    invalid();
  if (!last.revoked) activeWebTTYKeyGeneration(next, now);
  return next;
}

export interface WebTTYKeyringRevision {
  encryption: readonly WebTTYE2EIdentity[];
  signing: WebTTYSigningIdentity;
  secondarySigning?: WebTTYSigningIdentity;
  tertiarySigning?: WebTTYSigningIdentity;
  revokedKeyId?: string;
  validFrom: Date;
  validUntil: Date;
}

export interface WebTTYKeyringAuthorization {
  keyring: WebTTYPublicKeyring;
  privateKey: WebTTYSigningIdentity["privateKey"];
}

function encryptionAlgorithm(key: WebTTYE2EIdentity) {
  switch (key.keyEnvelopeSuite) {
    case webTTYHybridKeyEnvelopeSuite:
      return 4;
    case webTTYFIPSCompatibleKeyEnvelopeSuite:
      return 3;
    case "hpke-x25519-hkdf-sha256-aes-256-gcm":
      return 1;
    default:
      return invalid();
  }
}

async function generationProof(
  key: WebTTYSigningIdentity["privateKey"],
  purpose:
    | "possession"
    | "secondary-possession"
    | "tertiary-possession"
    | "transition",
  digest: Uint8Array,
) {
  const transcript = generationTranscript(purpose, digest);
  const proof = await signWebTTYProofTranscript(key, transcript);
  return encode(proof.signature);
}

async function issueGeneration(
  usage: WebTTYIdentityUsage,
  at: Date,
  revision?: WebTTYKeyringRevision,
  authority?: WebTTYKeyringAuthorization,
) {
  const previous = authority?.keyring;
  if (previous) activeWebTTYKeyGeneration(previous, at);
  const id =
    previous?.id ?? (revision ? encode(revision.signing.keyId) : invalid());
  const g: WebTTYKeyGeneration = {
    generation: (previous?.history.length ?? 0) + 1,
    not_before: Math.floor(at.getTime() / 1000),
    not_after: revision ? Math.floor(revision.validUntil.getTime() / 1000) : 0,
    revoked: !revision,
    ...(revision?.revokedKeyId === undefined
      ? {}
      : { revoked_id: revision.revokedKeyId }),
    encryption: revision
      ? revision.encryption.map((k) => ({
          algorithm: encryptionAlgorithm(k),
          id: encode(k.keyId),
          public: encode(k.publicKey),
        }))
      : [],
    signing: revision
      ? [
          {
            algorithm: signingAlgorithm(revision.signing.publicKey),
            id: encode(revision.signing.keyId),
            public: encode(revision.signing.publicKey),
          },
          ...[revision.secondarySigning, revision.tertiarySigning].flatMap(
            (key) =>
              key
                ? [
                    {
                      algorithm: signingAlgorithm(key.publicKey),
                      id: encode(key.keyId),
                      public: encode(key.publicKey),
                    },
                  ]
                : [],
          ),
        ]
      : [],
  };
  if (!generation(g) || (revision && g.not_after <= g.not_before)) invalid();
  checkSigningRoles([...(previous?.history ?? []), g]);
  for (const key of revision?.encryption ?? []) {
    const sender = await createWebTTYE2EClientPayloadCrypto({
      keyEnvelopeSuite: key.keyEnvelopeSuite,
      recipients: [
        {
          keyId: key.keyId,
          publicKey: key.publicKey,
          keyEnvelopeSuite: key.keyEnvelopeSuite,
        },
      ],
    });
    await createWebTTYE2EServerPayloadCrypto(sender.sessionKeyGrant, key);
  }
  const digest = await generationDigest(
    usage,
    id,
    previous ? decode(previous.fingerprint) : undefined,
    g,
  );
  const proof = revision
    ? await generationProof(revision.signing.privateKey, "possession", digest)
    : undefined;
  const secondaryProof = revision?.secondarySigning
    ? await generationProof(
        revision.secondarySigning.privateKey,
        "secondary-possession",
        digest,
      )
    : undefined;
  const tertiaryProof = revision?.tertiarySigning
    ? await generationProof(
        revision.tertiarySigning.privateKey,
        "tertiary-possession",
        digest,
      )
    : undefined;
  const authorization = authority
    ? await generationProof(authority.privateKey, "transition", digest)
    : undefined;
  const data = JSON.stringify({
    version: 2,
    usage,
    id,
    history: [
      ...(previous?.history ?? []),
      {
        ...g,
        proof,
        secondary_proof: secondaryProof,
        tertiary_proof: tertiaryProof,
        authorization,
      },
    ],
  });
  if (previous) await acceptWebTTYKeyringUpdate(previous, data, at);
  else await parseWebTTYPublicKeyring(data);
  return data;
}

export async function createWebTTYPublicKeyring(
  usage: WebTTYIdentityUsage,
  revision: WebTTYKeyringRevision,
) {
  return issueGeneration(usage, revision.validFrom, revision);
}

export async function rotateWebTTYPublicKeyring(
  authority: WebTTYKeyringAuthorization,
  revision: WebTTYKeyringRevision,
) {
  return issueGeneration(
    authority.keyring.usage,
    revision.validFrom,
    revision,
    authority,
  );
}

export async function revokeWebTTYPublicKeyring(
  authority: WebTTYKeyringAuthorization,
  at = new Date(),
) {
  return issueGeneration(authority.keyring.usage, at, undefined, authority);
}
