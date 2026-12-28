// See LICENSE file in the project root for license information.

import * as WebTTYProto from "../.generated/protobuf/webtty";
import { proofHash } from "./proof-codec";
import { be32 } from "./proof-codec";
import { concat } from "./proof-codec";
import { lengthPrefixed } from "./proof-codec";
import { sha256 } from "./proof-codec";
import type { WebTTYSigningPrivateKey } from "./composite-signature";
import { webTTYSigningKeyID } from "./proof-bytes";
export { webTTYSigningKeyID } from "./proof-bytes";
import { signWebTTYProofTranscript } from "./proof-codec";
import { utf8 } from "./proof-codec";
import { verifyWebTTYProofTranscript } from "./proof-codec";
import type { WebTTYKeyEnvelopeSuite } from "./webtty";
import type { WebTTYPayloadCipherSuite } from "./webtty";

const clientAuthTranscriptDomain = "rstream-webtty-client-auth-v1";
const serverAuthTranscriptDomain = "rstream-webtty-server-auth-v1";

export type WebTTYSignatureSuite =
  "ecdsa-p256-sha256" | "ecdsa-p384-sha384" | "mldsa65-ecdsa-p384-sha512";
export type WebTTYAuthRequirement = "none" | "client-proof";

export interface WebTTYClientProofTranscript {
  clientDeviceId?: string;
  clientBrowserId?: string;
  attachGrantHash?: Uint8Array;
  authRequirement?: WebTTYAuthRequirement;
  clientCredentialHash?: Uint8Array;
  clientPrincipalId?: string;
  clientSigningKeyId?: Uint8Array;
  commandConfigHash?: Uint8Array;
  expiresAt?: string;
  issuedAt?: string;
  keyEnvelopeSuite?: WebTTYKeyEnvelopeSuite;
  payloadSuite?: WebTTYPayloadCipherSuite;
  projectId?: string;
  protocolVersion?: "webtty-1" | "webtty-2";
  negotiationHash?: Uint8Array;
  requestedRole?: string;
  serverEncryptionKeyId?: Uint8Array;
  serverId?: string;
  serverNonce?: Uint8Array;
  serverSigningKeyId?: Uint8Array;
  sessionId?: string;
  sessionKeyGrantHash?: Uint8Array;
  transport?: string;
  workspaceId?: string;
}

export interface WebTTYServerProofTranscript {
  authRequirement?: WebTTYAuthRequirement;
  keyEnvelopeSuites?: WebTTYKeyEnvelopeSuite[];
  payloadSuites?: WebTTYPayloadCipherSuite[];
  projectId?: string;
  protocolVersion?: "webtty-1" | "webtty-2";
  negotiationHash?: Uint8Array;
  serverEncryptionKeyId?: Uint8Array;
  serverId?: string;
  serverNonce?: Uint8Array;
  serverSigningKeyId?: Uint8Array;
  sessionId?: string;
  signatureSuites?: WebTTYSignatureSuite[];
  transport?: string;
  workspaceId?: string;
}

export interface WebTTYSigningIdentity {
  keyId: Uint8Array;
  privateKey: WebTTYSigningPrivateKey;
  publicKey: Uint8Array;
}

export interface WebTTYProofSignature {
  signature: Uint8Array;
  transcriptHash: Uint8Array;
}

export function webTTYClientProofTranscriptBytes(
  transcript: WebTTYClientProofTranscript,
): Uint8Array {
  return concat(
    lengthPrefixed(utf8(clientAuthTranscriptDomain)),
    be32(protocolVersionCode(transcript.protocolVersion)),
    lengthPrefixedString(transcript.transport),
    lengthPrefixedString(transcript.workspaceId),
    lengthPrefixedString(transcript.projectId),
    lengthPrefixedString(transcript.serverId),
    lengthPrefixedString(transcript.sessionId),
    lengthPrefixed(transcript.serverSigningKeyId),
    lengthPrefixed(transcript.serverEncryptionKeyId),
    lengthPrefixed(transcript.serverNonce),
    be32(authRequirementCode(transcript.authRequirement)),
    be32(payloadSuiteCode(transcript.payloadSuite)),
    be32(keyEnvelopeSuiteCode(transcript.keyEnvelopeSuite)),
    lengthPrefixed(transcript.sessionKeyGrantHash),
    lengthPrefixed(transcript.commandConfigHash),
    lengthPrefixed(transcript.attachGrantHash),
    lengthPrefixedString(transcript.requestedRole),
    lengthPrefixedString(transcript.clientPrincipalId),
    lengthPrefixed(transcript.clientSigningKeyId),
    lengthPrefixed(transcript.clientCredentialHash),
    lengthPrefixedString(transcript.issuedAt),
    lengthPrefixedString(transcript.expiresAt),
    ...(transcript.protocolVersion === "webtty-2"
      ? [
          lengthPrefixed(transcript.negotiationHash),
          lengthPrefixedString(transcript.clientDeviceId),
          lengthPrefixedString(transcript.clientBrowserId),
        ]
      : []),
  );
}

export async function hashWebTTYClientProofTranscript(
  transcript: WebTTYClientProofTranscript,
  signature?: WebTTYSignatureSuite,
): Promise<Uint8Array> {
  if (signatureSuiteCode(signature) === 0)
    throw new Error("Unsupported WebTTY signature suite.");
  return proofHash(
    webTTYClientProofTranscriptBytes(transcript),
    signature === "ecdsa-p384-sha384",
  );
}

export async function hashWebTTYClientCredential(
  credential?: Uint8Array,
): Promise<Uint8Array> {
  return sha256(credential ?? new Uint8Array());
}

export async function hashWebTTYAttachGrant(
  grant?: Uint8Array,
): Promise<Uint8Array> {
  return sha256(grant ?? new Uint8Array());
}

export async function generateWebTTYSigningIdentity(
  options: {
    extractable?: boolean;
    signature?: "ecdsa-p256-sha256" | "ecdsa-p384-sha384";
  } = {},
): Promise<WebTTYSigningIdentity> {
  const signature = options.signature ?? "ecdsa-p256-sha256";
  if (signature !== "ecdsa-p256-sha256" && signature !== "ecdsa-p384-sha384")
    throw new Error("Unsupported WebTTY signing algorithm.");
  const pair = await globalThis.crypto.subtle.generateKey(
    {
      name: "ECDSA",
      namedCurve: signature === "ecdsa-p384-sha384" ? "P-384" : "P-256",
    },
    options.extractable ?? true,
    ["sign", "verify"],
  );
  const publicKey = new Uint8Array(
    await globalThis.crypto.subtle.exportKey("spki", pair.publicKey),
  );
  const privateKey = pair.privateKey.extractable
    ? new Uint8Array(
        await globalThis.crypto.subtle.exportKey("pkcs8", pair.privateKey),
      )
    : pair.privateKey;
  return {
    keyId: await webTTYSigningKeyID(publicKey),
    privateKey,
    publicKey,
  };
}

export async function signWebTTYClientProofTranscript(
  privateKey: WebTTYSigningPrivateKey,
  transcript: WebTTYClientProofTranscript,
): Promise<WebTTYProofSignature> {
  const transcriptBytes = webTTYClientProofTranscriptBytes(transcript);
  return signWebTTYProofTranscript(privateKey, transcriptBytes);
}

export async function verifyWebTTYClientProofTranscript(
  publicKey: Uint8Array,
  transcript: WebTTYClientProofTranscript,
  signature: Uint8Array,
): Promise<boolean> {
  return verifyWebTTYProofTranscript(
    publicKey,
    webTTYClientProofTranscriptBytes(transcript),
    signature,
  );
}

export async function signWebTTYServerProofTranscript(
  privateKey: WebTTYSigningPrivateKey,
  transcript: WebTTYServerProofTranscript,
): Promise<WebTTYProofSignature> {
  const transcriptBytes = webTTYServerProofTranscriptBytes(transcript);
  return signWebTTYProofTranscript(privateKey, transcriptBytes);
}

export async function verifyWebTTYServerProofTranscript(
  publicKey: Uint8Array,
  transcript: WebTTYServerProofTranscript,
  signature: Uint8Array,
): Promise<boolean> {
  return verifyWebTTYProofTranscript(
    publicKey,
    webTTYServerProofTranscriptBytes(transcript),
    signature,
  );
}

export async function hashWebTTYConfig(
  config?: WebTTYProto.rstream.webtty.protobuf.Config.$Properties,
): Promise<Uint8Array> {
  if (config === undefined) return sha256(new Uint8Array());
  return sha256(
    WebTTYProto.rstream.webtty.protobuf.Config.encode(
      normalizeConfig(config),
    ).finish(),
  );
}

export async function hashWebTTYSessionKeyGrant(
  grant?: WebTTYProto.rstream.webtty.protobuf.SessionKeyGrant.$Properties,
): Promise<Uint8Array> {
  if (grant === undefined) return sha256(new Uint8Array());
  return sha256(
    WebTTYProto.rstream.webtty.protobuf.SessionKeyGrant.encode(
      normalizeSessionKeyGrant(grant),
    ).finish(),
  );
}

export function webTTYServerProofTranscriptBytes(
  transcript: WebTTYServerProofTranscript,
): Uint8Array {
  return concat(
    lengthPrefixed(utf8(serverAuthTranscriptDomain)),
    be32(protocolVersionCode(transcript.protocolVersion)),
    lengthPrefixedString(transcript.transport),
    lengthPrefixedString(transcript.workspaceId),
    lengthPrefixedString(transcript.projectId),
    lengthPrefixedString(transcript.serverId),
    lengthPrefixedString(transcript.sessionId),
    lengthPrefixed(transcript.serverSigningKeyId),
    lengthPrefixed(transcript.serverEncryptionKeyId),
    lengthPrefixed(transcript.serverNonce),
    be32(authRequirementCode(transcript.authRequirement)),
    payloadSuitesBytes(transcript.payloadSuites),
    keyEnvelopeSuitesBytes(transcript.keyEnvelopeSuites),
    signatureSuitesBytes(transcript.signatureSuites),
    ...(transcript.protocolVersion === "webtty-2"
      ? [lengthPrefixed(transcript.negotiationHash)]
      : []),
  );
}

export async function hashWebTTYServerProofTranscript(
  transcript: WebTTYServerProofTranscript,
): Promise<Uint8Array> {
  return proofHash(
    webTTYServerProofTranscriptBytes(transcript),
    transcript.signatureSuites?.length === 1 &&
      transcript.signatureSuites[0] === "ecdsa-p384-sha384",
  );
}

function protocolVersionCode(
  value: "webtty-1" | "webtty-2" | undefined,
): number {
  if (value === "webtty-2") return 2;
  return value === "webtty-1" || value === undefined ? 1 : 0;
}

function authRequirementCode(value: WebTTYAuthRequirement | undefined): number {
  if (value === "none") return 1;
  if (value === "client-proof" || value === undefined) return 2;
  return 0;
}

function payloadSuiteCode(value: WebTTYPayloadCipherSuite | undefined): number {
  if (value === "aes-256-gcm" || value === undefined) return 1;
  if (value === "chacha20-poly1305") return 2;
  if (value === "aes-256-gcm-random-nonce") return 3;
  return 0;
}

function keyEnvelopeSuiteCode(
  value: WebTTYKeyEnvelopeSuite | undefined,
): number {
  if (value === "hpke-x25519-hkdf-sha256-aes-256-gcm" || value === undefined) {
    return 1;
  }
  if (value === "hpke-xwing-hkdf-sha256-aes-256-gcm") return 4;
  if (value === "hpke-x25519-hkdf-sha256-chacha20-poly1305") return 2;
  if (value === "p256-hkdf-sha256-aes-256-gcm-random-nonce") return 3;
  return 0;
}

function signatureSuiteCode(value: WebTTYSignatureSuite | undefined): number {
  if (value === "ecdsa-p384-sha384") return 3;
  if (value === "mldsa65-ecdsa-p384-sha512") return 2;
  if (value === "ecdsa-p256-sha256" || value === undefined) return 1;
  return 0;
}

function payloadSuitesBytes(values: WebTTYPayloadCipherSuite[] | undefined) {
  return counted(values?.map(payloadSuiteCode) ?? []);
}

function keyEnvelopeSuitesBytes(values: WebTTYKeyEnvelopeSuite[] | undefined) {
  return counted(values?.map(keyEnvelopeSuiteCode) ?? []);
}

function signatureSuitesBytes(values: WebTTYSignatureSuite[] | undefined) {
  return counted(values?.map(signatureSuiteCode) ?? []);
}

function counted(values: number[]): Uint8Array {
  return concat(be32(values.length), ...values.map(be32));
}

function lengthPrefixedString(value: string | undefined): Uint8Array {
  return lengthPrefixed(utf8(value?.trim() ?? ""));
}

function normalizeConfig(
  config: WebTTYProto.rstream.webtty.protobuf.Config.$Properties,
): WebTTYProto.rstream.webtty.protobuf.Config.$Properties {
  return {
    cmdArgs: config.cmdArgs,
    envVars: config.envVars?.map(normalizeEnvironment),
    options:
      config.options === undefined || config.options === null
        ? undefined
        : normalizeOptions(config.options),
    username:
      config.username === undefined || config.username === null
        ? undefined
        : normalizeUsername(config.username),
    workdir:
      config.workdir === undefined || config.workdir === null
        ? undefined
        : normalizeWorkdir(config.workdir),
  };
}

function normalizeOptions(
  options: WebTTYProto.rstream.webtty.protobuf.Options.$Properties,
): WebTTYProto.rstream.webtty.protobuf.Options.$Properties {
  return {
    allocateTty: options.allocateTty === true ? true : undefined,
    interactive: options.interactive === true ? true : undefined,
    sendHeartbeat: options.sendHeartbeat === true ? true : undefined,
  };
}

function normalizeEnvironment(
  environment: WebTTYProto.rstream.webtty.protobuf.Environment.$Properties,
): WebTTYProto.rstream.webtty.protobuf.Environment.$Properties {
  return {
    key: environment.key === "" ? undefined : environment.key,
    value: environment.value === "" ? undefined : environment.value,
  };
}

function normalizeWorkdir(
  workdir: WebTTYProto.rstream.webtty.protobuf.Workdir.$Properties,
): WebTTYProto.rstream.webtty.protobuf.Workdir.$Properties {
  return {
    value: workdir.value === "" ? undefined : workdir.value,
  };
}

function normalizeUsername(
  username: WebTTYProto.rstream.webtty.protobuf.Username.$Properties,
): WebTTYProto.rstream.webtty.protobuf.Username.$Properties {
  return {
    id: username.id === 0 ? undefined : username.id,
    name: username.name === "" ? undefined : username.name,
  };
}

function normalizeSessionKeyGrant(
  grant: WebTTYProto.rstream.webtty.protobuf.SessionKeyGrant.$Properties,
): WebTTYProto.rstream.webtty.protobuf.SessionKeyGrant.$Properties {
  return {
    keyContext:
      grant.keyContext !== undefined &&
      grant.keyContext !== null &&
      grant.keyContext.byteLength > 0
        ? grant.keyContext
        : undefined,
    keyEnvelopeSuite: grant.keyEnvelopeSuite,
    keyEnvelopes: grant.keyEnvelopes,
    payloadKeyId: grant.payloadKeyId,
    payloadSuite: grant.payloadSuite,
  };
}
