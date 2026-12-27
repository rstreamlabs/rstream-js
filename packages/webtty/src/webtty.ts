// See LICENSE file in the project root for license information.

import { webTTYCryptoSuites } from "./crypto-policy";
import { validateWebTTYCryptoPolicy } from "./crypto-policy";
import { selectWebTTYCryptoSuite } from "./crypto-policy";
import type { WebTTYCryptoPolicy } from "./crypto-policy";
import type { WebTTYCryptoSuite } from "./crypto-policy";
import type { WebTTYClientKeyrings } from "./negotiation";
import { clientCryptoOffer } from "./negotiation";
import { keyringSuites } from "./negotiation";
import { selectKeyringEndpoints } from "./negotiation";
import { keyringGrant } from "./negotiation";
import { verifyCryptoSelection } from "./negotiation";
import { webTTYHybridKeyEnvelopeSuite } from "./hybrid-profile";
import { xWingPublicKeySize } from "./hybrid-profile";
import { hashWebTTYAttachGrant } from "./auth-proof";
import { hashWebTTYClientCredential } from "./auth-proof";
import { hashWebTTYConfig } from "./auth-proof";
import { hashWebTTYServerProofTranscript } from "./auth-proof";
import { hashWebTTYSessionKeyGrant } from "./auth-proof";
import { signWebTTYClientProofTranscript } from "./auth-proof";
import { verifyWebTTYServerProofTranscript } from "./auth-proof";
import { WebTTYFrameDecoder } from "./transport-frames";
import { getErrorMessage } from "./transport-diagnostics";
import { redactEndpointCredentials } from "./transport-diagnostics";
import { signingAlgorithm } from "./proof-codec";
import * as WebTTYProto from "../.generated/protobuf/webtty";
import { webTTYSigningKeyID } from "./auth-proof";
import type { WebTTYSignatureSuite } from "./auth-proof";
import type { WebTTYSigningIdentity } from "./auth-proof";
import { copyManagedSessionConfig } from "./managed";
import { managedSessionIdentity } from "./managed";
import { managedSessionURL } from "./managed";
import { managedTerminationSupported } from "./managed";
import type { WebTTYManagedSessionConfig } from "./managed";

function getWebSocketPayload(
  payload: Uint8Array<ArrayBufferLike>,
): Uint8Array<ArrayBuffer> {
  return new Uint8Array(payload);
}

function getFramePayload(
  payload: Uint8Array<ArrayBufferLike>,
): Uint8Array<ArrayBuffer> {
  const frame = new Uint8Array(4 + payload.byteLength);
  const view = new DataView(frame.buffer);
  view.setUint32(0, payload.byteLength, false);
  frame.set(payload, 4);
  return frame;
}

type MaybePromise<T> = T | Promise<T>;

function isPromiseLike<T>(value: MaybePromise<T>): value is Promise<T> {
  return (
    typeof value === "object" &&
    value !== null &&
    "then" in value &&
    typeof value.then === "function"
  );
}

function messagePayloadBytes(payload: unknown): Uint8Array {
  if (payload instanceof Uint8Array) return payload;
  if (payload instanceof ArrayBuffer) return new Uint8Array(payload);
  if (ArrayBuffer.isView(payload)) {
    return new Uint8Array(
      payload.buffer.slice(
        payload.byteOffset,
        payload.byteOffset + payload.byteLength,
      ),
    );
  }
  const tag = Object.prototype.toString.call(payload);
  throw new TypeError(
    `Unsupported WebTTY message payload type ${tag}; expected binary ArrayBuffer or Uint8Array.`,
  );
}

/**
 * Client-level configuration for WebTTY.
 */
export interface WebTTYClientConfig {
  /** Mandatory restrictions for opening a new encrypted session. */
  cryptoPolicy?: WebTTYCryptoPolicy;
  /** Pinned keyrings for authenticated negotiation and per-session wrapping. */
  keyrings?: WebTTYClientKeyrings;
  /**
   * The remote WebTTY endpoint.
   */
  url: string | URL;

  /**
   * Transport used to carry WebTTY protobuf messages.
   *
   * @default "websocket"
   */
  transport?: WebTTYClientTransport;

  /** Maximum encoded message size in bytes; defaults to 1 MiB. */
  maxMessageSize?: number;

  /** Per-client WebSocket implementation; use nodeWebSocketFactory in Node.js. */
  webSocketFactory?: WebTTYWebSocketFactory;

  /**
   * Browser WebTransport constructor options.
   *
   * Useful for local development and tests that rely on pinned certificate
   * hashes. Production endpoints should normally use publicly trusted TLS
   * certificates and leave this unset.
   */
  webTransportOptions?: WebTTYWebTransportOptions;

  /**
   * Attach to an existing engine-managed WebTTY session instead of opening a
   * new remote process. The Engine API issues the attach grant.
   * Terminal bytes flow through the WebTTY protobuf stream.
   */
  attach?: WebTTYAttachConfig;

  /** Engine capabilities and optional detached execution budget. */
  managed?: WebTTYManagedSessionConfig;

  /**
   * Whether to send heartbeats to keep the session alive.
   *
   * @default true
   */
  sendHeartbeat?: boolean;

  /**
   * Heartbeat interval in milliseconds.
   *
   * @default 5000
   */
  heartbeatIntervalMs?: number;

  /**
   * Local endpoint identity used to sign a client proof when the server
   * requires authenticated WebTTY endpoints.
   */
  endpointIdentity?: WebTTYClientEndpointIdentity;

  /**
   * Signed workspace credential bound into the client proof.
   */
  clientCredential?: Uint8Array;

  /**
   * Expected server identity. When set, the client waits for ServerHello,
   * verifies the server proof, and only then sends Open.
   */
  expectedServerIdentity?: WebTTYExpectedServerIdentity;

  /**
   * Principal metadata bound into client proofs.
   */
  clientPrincipalId?: string;
  clientDeviceId?: string;
  clientBrowserId?: string;
}

export type WebTTYClientTransport = "websocket" | "webtransport";

export interface WebTTYWebSocketEvents {
  close: object;
  error: object;
  message: { readonly data: unknown };
  open: object;
}

export interface WebTTYWebSocket {
  readonly bufferedAmount: number;
  send(data: Uint8Array<ArrayBuffer>): void;
  close(): void;
  addEventListener<K extends keyof WebTTYWebSocketEvents>(
    type: K,
    listener: (event: WebTTYWebSocketEvents[K]) => void,
  ): void;
  removeEventListener<K extends keyof WebTTYWebSocketEvents>(
    type: K,
    listener: (event: WebTTYWebSocketEvents[K]) => void,
  ): void;
}

export type WebTTYWebSocketFactory = (
  url: string,
  options: { maxMessageSize: number },
) => WebTTYWebSocket;

export interface WebTTYClientEndpointIdentity {
  /** Suite profile bound into client proof transcripts. */
  keyEnvelopeSuite?: WebTTYKeyEnvelopeSuite;
  signing: WebTTYSigningIdentity;
}

export interface WebTTYExpectedServerIdentity {
  /** Expected server encryption suite; inferred from the public key when omitted. */
  keyEnvelopeSuite?: WebTTYKeyEnvelopeSuite;
  encryptionKeyId: Uint8Array;
  encryptionPublicKey: Uint8Array;
  signingKeyId: Uint8Array;
  signingPublicKey: Uint8Array;
}

export type WebTTYAttachRole = "spectator" | "controller";

export type WebTTYAttachCapability =
  "read_stream" | "request_control" | "receive_control";

export interface WebTTYAttachConfig {
  attachGrant: Uint8Array;
  browserId?: string;
  capabilities?: WebTTYAttachCapability[];
  deviceId?: string;
  participantId: string;
  projectId?: string;
  requestedRole?: WebTTYAttachRole;
  serverId?: string;
  sessionId: string;
  transport?: WebTTYClientTransport;
  workspaceId?: string;
}

export interface WebTTYWebTransportCertificateHash {
  algorithm: string;
  value: BufferSource;
}

export interface WebTTYWebTransportOptions {
  serverCertificateHashes?: WebTTYWebTransportCertificateHash[];
}

export type WebTTYOpenCapability = "encrypted-payload" | "session-crypto";

export type WebTTYPayloadCipherSuite =
  "aes-256-gcm" | "chacha20-poly1305" | "aes-256-gcm-random-nonce";

export type WebTTYKeyEnvelopeSuite =
  | typeof webTTYHybridKeyEnvelopeSuite
  | "hpke-x25519-hkdf-sha256-aes-256-gcm"
  | "hpke-x25519-hkdf-sha256-chacha20-poly1305"
  | "p256-hkdf-sha256-aes-256-gcm-random-nonce";

export type WebTTYE2EPayloadCipherSuite =
  "aes-256-gcm" | "aes-256-gcm-random-nonce";

export type WebTTYE2EKeyEnvelopeSuite =
  | typeof webTTYHybridKeyEnvelopeSuite
  | "hpke-x25519-hkdf-sha256-aes-256-gcm"
  | "p256-hkdf-sha256-aes-256-gcm-random-nonce";

export interface WebTTYKeyEnvelope {
  encapsulatedKey?: Uint8Array;
  recipientKeyId?: Uint8Array;
  wrappedKey?: Uint8Array;
}

export interface WebTTYSessionKeyGrant {
  keyContext?: Uint8Array;
  keyEnvelopes?: WebTTYKeyEnvelope[];
  keyEnvelopeSuite?: WebTTYKeyEnvelopeSuite;
  payloadKeyId?: Uint8Array;
  payloadSuite?: WebTTYPayloadCipherSuite;
}

export interface WebTTYPayloadCryptoMetadata {
  aadContext?: Uint8Array;
  nonce?: Uint8Array;
  payloadKeyId?: Uint8Array;
  payloadSuite?: WebTTYPayloadCipherSuite;
}

/**
 * Human-readable crypto suite information for UI surfaces and tooling.
 */
export interface WebTTYPayloadCryptoInfo {
  /**
   * End-to-end terminal stream encryption is active.
   */
  mode: "end-to-end";

  /**
   * Cipher used for stdin, stdout, and stderr payloads.
   */
  payloadCipher: "AES-256-GCM";

  /**
   * Authenticated encryption tag length in bits.
   */
  payloadTagBits: 128;

  /**
   * Per-message nonce length in bits.
   */
  payloadNonceBits: 96;

  /**
   * Non-secret session payload key identifier.
   */
  payloadKeyId?: Uint8Array;

  /**
   * Key encapsulation mechanism used to grant access to the payload key.
   */
  keyAgreement: "HPKE X-Wing" | "HPKE X25519" | "ECDH P-256";

  /**
   * Key derivation function used by HPKE.
   */
  keyDerivation: "HKDF-SHA256";

  /**
   * AEAD used by HPKE to wrap the payload key.
   */
  keyEncryption: "AES-256-GCM";

  keyEnvelopeSuite: WebTTYKeyEnvelopeSuite;
  payloadSuite: WebTTYPayloadCipherSuite;
}

/**
 * Encrypted payload exchanged through WebTTY Data messages.
 */
export interface WebTTYEncryptedPayload {
  ciphertext: Uint8Array;
  payloadCrypto?: WebTTYPayloadCryptoMetadata;
  plaintextLength: number;
}

/**
 * Optional payload crypto hooks for managed WebTTY sessions.
 */
export interface WebTTYPayloadCrypto {
  capabilities?: WebTTYOpenCapability[];
  cryptoInfo?: WebTTYPayloadCryptoInfo;
  decryptStderr?: (payload: WebTTYEncryptedPayload) => MaybePromise<Uint8Array>;
  decryptStdout?: (payload: WebTTYEncryptedPayload) => MaybePromise<Uint8Array>;
  encryptStdin?: (chunk: Uint8Array) => MaybePromise<WebTTYEncryptedPayload>;
  sessionKeyGrant?: WebTTYSessionKeyGrant;
}

/**
 * Execution-level configuration for WebTTY.
 */
export interface WebTTYExecutionConfig {
  /**
   * Command arguments to run on the remote side.
   */
  cmdArgs?: string[];

  /**
   * Environment variables to set for the remote session.
   */
  envVars?: Array<{ key: string; value: string }>;

  /**
   * Whether the server should allocate a TTY.
   *
   * @default true
   */
  allocateTty?: boolean;

  /**
   * Whether the session is interactive.
   *
   * @default true
   */
  interactive?: boolean;

  /**
   * Optional username (by name or ID).
   */
  username?: string | number;

  /**
   * Optional working directory for the remote process.
   */
  workdir?: string;

  /**
   * Optional end-to-end payload crypto hooks. When configured, protocol
   * metadata remains visible to the WebTTY server while stdin/stdout/stderr
   * bytes can be carried as encrypted payloads.
   */
  payloadCrypto?: WebTTYPayloadCrypto;
}

/**
 * WebTTY events for handling session state and data streams.
 */
export interface WebTTYEvents {
  /**
   * Called whenever the server sends data on STDOUT.
   */
  onStdout?: (chunk: Uint8Array) => void;

  /**
   * Called whenever STDOUT reaches end-of-stream.
   */
  onStdoutEos?: () => void;

  /**
   * Called whenever the server sends data on STDERR.
   */
  onStderr?: (chunk: Uint8Array) => void;

  /**
   * Called whenever STDERR reaches end-of-stream.
   */
  onStderrEos?: () => void;

  /**
   * Called when the connection is established.
   */
  onConnect?: () => void;

  /**
   * Called when the remote process exits, providing the exit code.
   */
  onComplete?: (exitCode: number) => void;

  /**
   * Called when the server or connection encounters an error.
   */
  onError?: (errMsg: string) => void;
}

/**
 * Possible internal states of the WebTTY's connection lifecycle.
 */
type ConnectionState = "preparing" | "connecting" | "connected" | "closed";
type ResolvedWebTTYClientConfig = Omit<
  WebTTYClientConfig,
  "attach" | "transport"
> & {
  attach?: ResolvedWebTTYAttachConfig;
  heartbeatIntervalMs: number;
  sendHeartbeat: boolean;
  maxMessageSize: number;
  transport: WebTTYClientTransport;
};
type ResolvedWebTTYExecutionConfig = WebTTYExecutionConfig & {
  allocateTty: boolean;
  envVars: Array<{ key: string; value: string }>;
  interactive: boolean;
};

type ResolvedWebTTYAttachConfig = Required<
  Pick<
    WebTTYAttachConfig,
    | "attachGrant"
    | "capabilities"
    | "participantId"
    | "requestedRole"
    | "sessionId"
    | "transport"
  >
> &
  Pick<
    WebTTYAttachConfig,
    "browserId" | "deviceId" | "projectId" | "serverId" | "workspaceId"
  >;

interface WebTTYMessageConnection {
  close(): void;
  send(payload: Uint8Array<ArrayBufferLike>): void;
}

interface WebTransportLike {
  close(closeInfo?: { closeCode?: number; reason?: string }): void;
  closed: Promise<unknown>;
  createBidirectionalStream(): Promise<WebTransportBidirectionalStreamLike>;
  ready: Promise<unknown>;
}

interface WebTransportBidirectionalStreamLike {
  readable: ReadableStream<Uint8Array>;
  writable: WritableStream<Uint8Array>;
}

type WebTransportConstructorLike = new (
  url: string,
  options?: WebTTYWebTransportOptions,
) => WebTransportLike;

function capabilityToProto(
  capability: WebTTYOpenCapability,
): WebTTYProto.rstream.webtty.protobuf.OpenCapability {
  switch (capability) {
    case "encrypted-payload":
      return WebTTYProto.rstream.webtty.protobuf.OpenCapability
        .OPEN_CAPABILITY_ENCRYPTED_PAYLOAD;
    case "session-crypto":
      return WebTTYProto.rstream.webtty.protobuf.OpenCapability
        .OPEN_CAPABILITY_SESSION_CRYPTO;
  }
}

function payloadCipherSuiteToProto(
  suite: WebTTYPayloadCipherSuite | undefined,
): WebTTYProto.rstream.webtty.protobuf.PayloadCipherSuite {
  switch (suite) {
    case "aes-256-gcm":
      return WebTTYProto.rstream.webtty.protobuf.PayloadCipherSuite
        .PAYLOAD_CIPHER_SUITE_AES_256_GCM;
    case "chacha20-poly1305":
      return WebTTYProto.rstream.webtty.protobuf.PayloadCipherSuite
        .PAYLOAD_CIPHER_SUITE_CHACHA20_POLY1305;
    case "aes-256-gcm-random-nonce":
      return WebTTYProto.rstream.webtty.protobuf.PayloadCipherSuite
        .PAYLOAD_CIPHER_SUITE_AES_256_GCM_RANDOM_NONCE;
    default:
      return WebTTYProto.rstream.webtty.protobuf.PayloadCipherSuite
        .PAYLOAD_CIPHER_SUITE_UNSPECIFIED;
  }
}

function payloadCipherSuiteFromProto(
  suite:
    WebTTYProto.rstream.webtty.protobuf.PayloadCipherSuite | null | undefined,
): WebTTYPayloadCipherSuite | undefined {
  switch (suite) {
    case WebTTYProto.rstream.webtty.protobuf.PayloadCipherSuite
      .PAYLOAD_CIPHER_SUITE_AES_256_GCM:
      return "aes-256-gcm";
    case WebTTYProto.rstream.webtty.protobuf.PayloadCipherSuite
      .PAYLOAD_CIPHER_SUITE_CHACHA20_POLY1305:
      return "chacha20-poly1305";
    case WebTTYProto.rstream.webtty.protobuf.PayloadCipherSuite
      .PAYLOAD_CIPHER_SUITE_AES_256_GCM_RANDOM_NONCE:
      return "aes-256-gcm-random-nonce";
    default:
      return undefined;
  }
}

function keyEnvelopeSuiteToProto(
  suite: WebTTYKeyEnvelopeSuite | undefined,
): WebTTYProto.rstream.webtty.protobuf.KeyEnvelopeSuite {
  switch (suite) {
    case webTTYHybridKeyEnvelopeSuite:
      return WebTTYProto.rstream.webtty.protobuf.KeyEnvelopeSuite
        .KEY_ENVELOPE_SUITE_HPKE_XWING_HKDF_SHA256_AES_256_GCM;
    case "hpke-x25519-hkdf-sha256-aes-256-gcm":
      return WebTTYProto.rstream.webtty.protobuf.KeyEnvelopeSuite
        .KEY_ENVELOPE_SUITE_HPKE_X25519_HKDF_SHA256_AES_256_GCM;
    case "hpke-x25519-hkdf-sha256-chacha20-poly1305":
      return WebTTYProto.rstream.webtty.protobuf.KeyEnvelopeSuite
        .KEY_ENVELOPE_SUITE_HPKE_X25519_HKDF_SHA256_CHACHA20_POLY1305;
    case "p256-hkdf-sha256-aes-256-gcm-random-nonce":
      return WebTTYProto.rstream.webtty.protobuf.KeyEnvelopeSuite
        .KEY_ENVELOPE_SUITE_P256_HKDF_SHA256_AES_256_GCM_RANDOM_NONCE;
    default:
      return WebTTYProto.rstream.webtty.protobuf.KeyEnvelopeSuite
        .KEY_ENVELOPE_SUITE_UNSPECIFIED;
  }
}

function keyEnvelopeSuiteFromProto(
  suite:
    WebTTYProto.rstream.webtty.protobuf.KeyEnvelopeSuite | null | undefined,
): WebTTYKeyEnvelopeSuite | undefined {
  switch (suite) {
    case WebTTYProto.rstream.webtty.protobuf.KeyEnvelopeSuite
      .KEY_ENVELOPE_SUITE_HPKE_XWING_HKDF_SHA256_AES_256_GCM:
      return webTTYHybridKeyEnvelopeSuite;
    case WebTTYProto.rstream.webtty.protobuf.KeyEnvelopeSuite
      .KEY_ENVELOPE_SUITE_HPKE_X25519_HKDF_SHA256_AES_256_GCM:
      return "hpke-x25519-hkdf-sha256-aes-256-gcm";
    case WebTTYProto.rstream.webtty.protobuf.KeyEnvelopeSuite
      .KEY_ENVELOPE_SUITE_HPKE_X25519_HKDF_SHA256_CHACHA20_POLY1305:
      return "hpke-x25519-hkdf-sha256-chacha20-poly1305";
    case WebTTYProto.rstream.webtty.protobuf.KeyEnvelopeSuite
      .KEY_ENVELOPE_SUITE_P256_HKDF_SHA256_AES_256_GCM_RANDOM_NONCE:
      return "p256-hkdf-sha256-aes-256-gcm-random-nonce";
    default:
      return undefined;
  }
}

const defaultE2EPayloadSuite: WebTTYE2EPayloadCipherSuite = "aes-256-gcm";
const defaultE2EKeyEnvelopeSuite: WebTTYE2EKeyEnvelopeSuite =
  "hpke-x25519-hkdf-sha256-aes-256-gcm";
const fipsCompatibleE2EPayloadSuite: WebTTYE2EPayloadCipherSuite =
  "aes-256-gcm-random-nonce";
const fipsCompatibleE2EKeyEnvelopeSuite: WebTTYE2EKeyEnvelopeSuite =
  "p256-hkdf-sha256-aes-256-gcm-random-nonce";

function payloadSuiteForKeyEnvelopeSuite(
  suite: WebTTYKeyEnvelopeSuite,
): WebTTYE2EPayloadCipherSuite {
  switch (suite) {
    case webTTYHybridKeyEnvelopeSuite:
    case defaultE2EKeyEnvelopeSuite:
      return defaultE2EPayloadSuite;
    case fipsCompatibleE2EKeyEnvelopeSuite:
      return fipsCompatibleE2EPayloadSuite;
    default:
      throw new Error(`Unsupported WebTTY E2E key envelope suite ${suite}.`);
  }
}

function asE2EKeyEnvelopeSuite(
  suite: WebTTYKeyEnvelopeSuite,
): WebTTYE2EKeyEnvelopeSuite {
  if (
    suite === webTTYHybridKeyEnvelopeSuite ||
    suite === defaultE2EKeyEnvelopeSuite ||
    suite === fipsCompatibleE2EKeyEnvelopeSuite
  ) {
    return suite;
  }
  throw new Error(`Unsupported WebTTY E2E key envelope suite ${suite}.`);
}

function inferE2EKeyEnvelopeSuite(
  publicKey: Uint8Array | null | undefined,
): WebTTYE2EKeyEnvelopeSuite | undefined {
  if (publicKey?.byteLength === xWingPublicKeySize)
    return webTTYHybridKeyEnvelopeSuite;
  if (publicKey?.byteLength === 32) return defaultE2EKeyEnvelopeSuite;
  if (publicKey?.byteLength === 65 && publicKey[0] === 4) {
    return fipsCompatibleE2EKeyEnvelopeSuite;
  }
  return undefined;
}

function proofSuitesFromGrant(
  grant:
    | WebTTYProto.rstream.webtty.protobuf.SessionKeyGrant.$Properties
    | null
    | undefined,
): {
  keyEnvelopeSuite: WebTTYE2EKeyEnvelopeSuite;
  payloadSuite: WebTTYE2EPayloadCipherSuite;
} {
  const rawKeyEnvelopeSuite = keyEnvelopeSuiteFromProto(
    grant?.keyEnvelopeSuite,
  );
  const payloadSuite = payloadCipherSuiteFromProto(grant?.payloadSuite);
  if (grant == null) {
    return {
      keyEnvelopeSuite: defaultE2EKeyEnvelopeSuite,
      payloadSuite: defaultE2EPayloadSuite,
    };
  }
  if (rawKeyEnvelopeSuite === undefined || payloadSuite === undefined) {
    throw new Error("WebTTY session key grant uses an unsupported suite pair.");
  }
  const keyEnvelopeSuite = asE2EKeyEnvelopeSuite(rawKeyEnvelopeSuite);
  const expectedPayloadSuite =
    payloadSuiteForKeyEnvelopeSuite(keyEnvelopeSuite);
  if (expectedPayloadSuite !== payloadSuite) {
    throw new Error("WebTTY session key grant uses an unsupported suite pair.");
  }
  return { keyEnvelopeSuite, payloadSuite: expectedPayloadSuite };
}

function proofSuitesFromClientConfig(config: ResolvedWebTTYClientConfig): {
  keyEnvelopeSuite: WebTTYE2EKeyEnvelopeSuite;
  payloadSuite: WebTTYE2EPayloadCipherSuite;
} {
  const configured = config.endpointIdentity?.keyEnvelopeSuite;
  const expected = config.expectedServerIdentity;
  const expectedSuite =
    expected?.keyEnvelopeSuite ??
    inferE2EKeyEnvelopeSuite(expected?.encryptionPublicKey);
  const keyEnvelopeSuite = asE2EKeyEnvelopeSuite(
    configured ?? expectedSuite ?? defaultE2EKeyEnvelopeSuite,
  );
  return {
    keyEnvelopeSuite,
    payloadSuite: payloadSuiteForKeyEnvelopeSuite(keyEnvelopeSuite),
  };
}

function signatureSuiteFromProto(
  suite: WebTTYProto.rstream.webtty.protobuf.SignatureSuite | null | undefined,
): WebTTYSignatureSuite | undefined {
  switch (suite) {
    case WebTTYProto.rstream.webtty.protobuf.SignatureSuite
      .SIGNATURE_SUITE_ECDSA_P384_SHA384:
      return "ecdsa-p384-sha384";
    case WebTTYProto.rstream.webtty.protobuf.SignatureSuite
      .SIGNATURE_SUITE_ECDSA_P256_SHA256:
      return "ecdsa-p256-sha256";
    case WebTTYProto.rstream.webtty.protobuf.SignatureSuite
      .SIGNATURE_SUITE_MLDSA65_ECDSA_P384_SHA512:
      return "mldsa65-ecdsa-p384-sha512";
    default:
      return undefined;
  }
}

function signatureSuiteForKey(publicKey: Uint8Array) {
  if (signingAlgorithm(publicKey) === 3)
    return WebTTYProto.rstream.webtty.protobuf.SignatureSuite
      .SIGNATURE_SUITE_ECDSA_P384_SHA384;
  return publicKey.byteLength === 2049
    ? WebTTYProto.rstream.webtty.protobuf.SignatureSuite
        .SIGNATURE_SUITE_MLDSA65_ECDSA_P384_SHA512
    : WebTTYProto.rstream.webtty.protobuf.SignatureSuite
        .SIGNATURE_SUITE_ECDSA_P256_SHA256;
}

function authRequirementFromProto(
  value: WebTTYProto.rstream.webtty.protobuf.AuthRequirement | null | undefined,
): "none" | "client-proof" | undefined {
  switch (value) {
    case WebTTYProto.rstream.webtty.protobuf.AuthRequirement
      .AUTH_REQUIREMENT_NONE:
      return "none";
    case WebTTYProto.rstream.webtty.protobuf.AuthRequirement
      .AUTH_REQUIREMENT_CLIENT_PROOF:
      return "client-proof";
    default:
      return undefined;
  }
}

function bytesEqual(
  left: Uint8Array | null | undefined,
  right: Uint8Array | null | undefined,
): boolean {
  if (
    left === undefined ||
    left === null ||
    right === undefined ||
    right === null
  ) {
    return left === right;
  }
  if (left.byteLength !== right.byteLength) return false;
  return left.every((value, index) => value === right[index]);
}

function optionalString(
  value:
    | string
    | WebTTYProto.google.protobuf.StringValue.$Properties
    | null
    | undefined,
): string | undefined {
  if (value === undefined || value === null) return undefined;
  return typeof value === "string" ? value : (value.value ?? undefined);
}

function optionalBytes(
  value: Uint8Array | null | undefined,
): Uint8Array | undefined {
  return value === null ? undefined : value;
}

function stringValue(
  value: string | undefined,
): WebTTYProto.google.protobuf.StringValue.$Properties | undefined {
  const trimmed = trimOptional(value);
  return trimmed === undefined ? undefined : { value: trimmed };
}

function bytesValue(
  value: Uint8Array | undefined,
): WebTTYProto.google.protobuf.BytesValue.$Properties | undefined {
  return value === undefined || value.byteLength === 0 ? undefined : { value };
}

function keyEnvelopeToProto(
  envelope: WebTTYKeyEnvelope,
): WebTTYProto.rstream.webtty.protobuf.KeyEnvelope {
  return new WebTTYProto.rstream.webtty.protobuf.KeyEnvelope({
    encapsulatedKey: envelope.encapsulatedKey,
    recipientKeyId: envelope.recipientKeyId,
    wrappedKey: envelope.wrappedKey,
  });
}

function sessionKeyGrantToProto(
  crypto: WebTTYSessionKeyGrant | undefined,
): WebTTYProto.rstream.webtty.protobuf.SessionKeyGrant | undefined {
  if (crypto === undefined) return undefined;
  return new WebTTYProto.rstream.webtty.protobuf.SessionKeyGrant({
    keyContext: crypto.keyContext,
    keyEnvelopeSuite: keyEnvelopeSuiteToProto(crypto.keyEnvelopeSuite),
    keyEnvelopes: crypto.keyEnvelopes?.map(keyEnvelopeToProto),
    payloadKeyId: crypto.payloadKeyId,
    payloadSuite: payloadCipherSuiteToProto(crypto.payloadSuite),
  });
}

function payloadCryptoToProto(
  crypto: WebTTYPayloadCryptoMetadata | undefined,
): WebTTYProto.rstream.webtty.protobuf.PayloadCrypto | undefined {
  if (crypto === undefined) return undefined;
  return new WebTTYProto.rstream.webtty.protobuf.PayloadCrypto({
    aadContext: crypto.aadContext,
    nonce: crypto.nonce,
    payloadKeyId: crypto.payloadKeyId,
    payloadSuite: payloadCipherSuiteToProto(crypto.payloadSuite),
  });
}

function payloadCryptoFromProto(
  crypto:
    | WebTTYProto.rstream.webtty.protobuf.PayloadCrypto.$Properties
    | null
    | undefined,
): WebTTYPayloadCryptoMetadata | undefined {
  if (crypto === null || crypto === undefined) return undefined;
  return {
    aadContext: crypto.aadContext ?? undefined,
    nonce: crypto.nonce ?? undefined,
    payloadKeyId: crypto.payloadKeyId ?? undefined,
    payloadSuite: payloadCipherSuiteFromProto(crypto.payloadSuite),
  };
}

function encryptedPayloadToProto(
  payload: WebTTYEncryptedPayload,
): WebTTYProto.rstream.webtty.protobuf.EncryptedPayload {
  return new WebTTYProto.rstream.webtty.protobuf.EncryptedPayload({
    ciphertext: payload.ciphertext,
    payloadCrypto: payloadCryptoToProto(payload.payloadCrypto),
    plaintextLength: payload.plaintextLength,
  });
}

function encryptedPayloadFromProto(
  payload: WebTTYProto.rstream.webtty.protobuf.EncryptedPayload.$Properties,
): WebTTYEncryptedPayload {
  return {
    ciphertext: payload.ciphertext ?? new Uint8Array(),
    payloadCrypto: payloadCryptoFromProto(payload.payloadCrypto),
    plaintextLength: payload.plaintextLength ?? 0,
  };
}

function payloadCryptoCapabilities(
  payloadCrypto: WebTTYPayloadCrypto | undefined,
): WebTTYProto.rstream.webtty.protobuf.OpenCapability[] {
  if (payloadCrypto === undefined) return [];
  const configured = payloadCrypto.capabilities ?? [];
  const shouldAdvertiseEncryptedPayload =
    payloadCrypto.encryptStdin !== undefined ||
    payloadCrypto.decryptStdout !== undefined ||
    payloadCrypto.decryptStderr !== undefined ||
    payloadCrypto.sessionKeyGrant !== undefined;
  const capabilities: WebTTYOpenCapability[] = shouldAdvertiseEncryptedPayload
    ? ["encrypted-payload", ...configured]
    : configured;
  const seen = new Set<WebTTYOpenCapability>();
  return capabilities
    .filter((capability) => {
      if (seen.has(capability)) return false;
      seen.add(capability);
      return true;
    })
    .map(capabilityToProto);
}

function normalizeAttachConfig(
  attach: WebTTYAttachConfig | undefined,
  transport: WebTTYClientTransport,
): ResolvedWebTTYAttachConfig | undefined {
  if (attach === undefined) return undefined;
  const sessionId = attach.sessionId.trim();
  if (sessionId === "") {
    throw new Error("WebTTY attach session ID is required.");
  }
  const participantId = attach.participantId.trim();
  if (participantId === "") {
    throw new Error("WebTTY attach participant ID is required.");
  }
  if (attach.attachGrant.byteLength === 0) {
    throw new Error("WebTTY attach grant is required.");
  }
  const resolvedTransport = attach.transport ?? transport;
  attachTransportToProto(resolvedTransport);
  attachRoleToProto(attach.requestedRole ?? "spectator");
  const capabilities = attach.capabilities ?? ["read_stream"];
  attachCapabilitiesToProto(capabilities);
  return {
    attachGrant: new Uint8Array(attach.attachGrant),
    browserId: trimOptional(attach.browserId),
    capabilities: [...capabilities],
    deviceId: trimOptional(attach.deviceId),
    participantId,
    projectId: trimOptional(attach.projectId),
    requestedRole: attach.requestedRole ?? "spectator",
    serverId: trimOptional(attach.serverId),
    sessionId,
    transport: resolvedTransport,
    workspaceId: trimOptional(attach.workspaceId),
  };
}

function trimOptional(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed === "" ? undefined : trimmed;
}

function attachRoleToProto(
  role: WebTTYAttachRole,
): WebTTYProto.rstream.webtty.protobuf.AttachRole {
  switch (role) {
    case "spectator":
      return WebTTYProto.rstream.webtty.protobuf.AttachRole
        .ATTACH_ROLE_SPECTATOR;
    case "controller":
      return WebTTYProto.rstream.webtty.protobuf.AttachRole
        .ATTACH_ROLE_CONTROLLER;
    default:
      throw new Error(`Invalid WebTTY attach role "${String(role)}".`);
  }
}

function attachRoleTranscriptValue(
  role: WebTTYProto.rstream.webtty.protobuf.AttachRole,
): WebTTYAttachRole {
  switch (role) {
    case WebTTYProto.rstream.webtty.protobuf.AttachRole.ATTACH_ROLE_CONTROLLER:
      return "controller";
    case WebTTYProto.rstream.webtty.protobuf.AttachRole.ATTACH_ROLE_SPECTATOR:
    case WebTTYProto.rstream.webtty.protobuf.AttachRole.ATTACH_ROLE_UNSPECIFIED:
      return "spectator";
    default:
      return "spectator";
  }
}

function attachTransportToProto(
  transport: WebTTYClientTransport,
): WebTTYProto.rstream.webtty.protobuf.AttachTransport {
  switch (transport) {
    case "websocket":
      return WebTTYProto.rstream.webtty.protobuf.AttachTransport
        .ATTACH_TRANSPORT_WEBSOCKET;
    case "webtransport":
      return WebTTYProto.rstream.webtty.protobuf.AttachTransport
        .ATTACH_TRANSPORT_WEBTRANSPORT;
    default:
      throw new Error(
        `Invalid WebTTY attach transport "${String(transport)}".`,
      );
  }
}

function attachCapabilitiesToProto(
  capabilities: WebTTYAttachCapability[],
): WebTTYProto.rstream.webtty.protobuf.AttachCapability[] {
  return capabilities.map((capability) => {
    switch (capability) {
      case "read_stream":
        return WebTTYProto.rstream.webtty.protobuf.AttachCapability
          .ATTACH_CAPABILITY_READ_STREAM;
      case "request_control":
        return WebTTYProto.rstream.webtty.protobuf.AttachCapability
          .ATTACH_CAPABILITY_REQUEST_CONTROL;
      case "receive_control":
        return WebTTYProto.rstream.webtty.protobuf.AttachCapability
          .ATTACH_CAPABILITY_RECEIVE_CONTROL;
      default:
        throw new Error(
          `Invalid WebTTY attach capability "${String(capability)}".`,
        );
    }
  });
}

function resolveWebTTYClientTransport(
  url: string | URL,
  transport: WebTTYClientTransport | undefined,
): WebTTYClientTransport {
  if (transport !== undefined) return transport;
  const protocol =
    typeof url === "string" && url.includes("://")
      ? parseEndpointURL(url).protocol
      : url instanceof URL
        ? url.protocol
        : "";
  switch (protocol.replace(":", "").toLowerCase()) {
    case "webtransport":
    case "wts":
      return "webtransport";
    default:
      return "websocket";
  }
}

function parseEndpointURL(url: string | URL): URL {
  try {
    return new URL(url);
  } catch {
    throw new TypeError("Invalid WebTTY endpoint URL.");
  }
}

function normalizeWebTransportURL(url: string | URL): string {
  const parsed = parseEndpointURL(url);
  switch (parsed.protocol) {
    case "https:":
      return parsed.toString();
    case "wss:":
    case "webtransport:":
    case "wts:":
      parsed.protocol = "https:";
      return parsed.toString();
    default:
      throw new Error(
        `Unsupported WebTransport WebTTY URL scheme "${parsed.protocol}".`,
      );
  }
}

function normalizeWebSocketURL(url: string | URL): string {
  const parsed = parseEndpointURL(url);
  switch (parsed.protocol) {
    case "ws:":
    case "wss:":
      return parsed.toString();
    case "http:":
      parsed.protocol = "ws:";
      return parsed.toString();
    case "https:":
      parsed.protocol = "wss:";
      return parsed.toString();
    default:
      throw new Error(
        `Unsupported WebSocket WebTTY URL scheme "${parsed.protocol}".`,
      );
  }
}

function resolveWebTransportConstructor(): WebTransportConstructorLike {
  const candidate = webTransportGlobal(globalThis)
    ? globalThis.WebTransport
    : undefined;
  if (candidate === undefined) {
    throw new Error("WebTransport is not available in this runtime.");
  }
  return candidate;
}

function webTransportGlobal(
  value: typeof globalThis,
): value is typeof globalThis & { WebTransport: WebTransportConstructorLike } {
  return "WebTransport" in value;
}

function browserWebSocket(url: string): WebTTYWebSocket {
  const socket = new WebSocket(url);
  socket.binaryType = "arraybuffer";
  return socket;
}

class WebSocketMessageConnection implements WebTTYMessageConnection {
  private readonly ws: WebTTYWebSocket;
  private readonly handlers: {
    close: () => void;
    error: () => void;
    message: (event: WebTTYWebSocketEvents["message"]) => void;
    open: () => void;
  };

  public constructor(
    url: string,
    handlers: {
      close: () => void;
      error: () => void;
      message: (data: unknown) => void;
      open: () => void;
    },
    private readonly maxBufferedBytes: number,
    factory: WebTTYWebSocketFactory | undefined,
    maxMessageSize: number,
  ) {
    this.ws = factory
      ? factory(url, { maxMessageSize })
      : browserWebSocket(url);
    this.handlers = {
      close: handlers.close,
      error: handlers.error,
      message: (event: WebTTYWebSocketEvents["message"]) =>
        handlers.message(event.data),
      open: handlers.open,
    };
    this.ws.addEventListener("open", this.handlers.open);
    this.ws.addEventListener("message", this.handlers.message);
    this.ws.addEventListener("error", this.handlers.error);
    this.ws.addEventListener("close", this.handlers.close);
  }

  public send(payload: Uint8Array<ArrayBufferLike>): void {
    if (this.ws.bufferedAmount + payload.byteLength > this.maxBufferedBytes) {
      throw new Error("WebSocket write buffer limit exceeded.");
    }
    this.ws.send(getWebSocketPayload(payload));
  }

  public close(): void {
    this.ws.removeEventListener("open", this.handlers.open);
    this.ws.removeEventListener("message", this.handlers.message);
    this.ws.removeEventListener("error", this.handlers.error);
    this.ws.removeEventListener("close", this.handlers.close);
    this.ws.close();
  }
}

class WebTransportMessageConnection implements WebTTYMessageConnection {
  private closed = false;
  private readonly decoder: WebTTYFrameDecoder;
  private readonly reader: ReadableStreamDefaultReader<Uint8Array>;
  private writeQueue: Array<Uint8Array | undefined> = [];
  private writeHead = 0;
  private bufferedBytes = 0;
  private writing = false;

  private constructor(
    private readonly transport: WebTransportLike,
    stream: WebTransportBidirectionalStreamLike,
    private readonly writer: WritableStreamDefaultWriter<Uint8Array>,
    private readonly maxMessageSize: number,
    private readonly handlers: {
      close: () => void;
      error: (message: string) => void;
      message: (data: Uint8Array) => void | Promise<void>;
    },
  ) {
    this.decoder = new WebTTYFrameDecoder(maxMessageSize);
    this.reader = stream.readable.getReader();
  }

  public static async open(
    url: string,
    options: WebTTYWebTransportOptions | undefined,
    signal: AbortSignal,
    maxMessageSize: number,
    handlers: {
      close: () => void;
      error: (message: string) => void;
      message: (data: Uint8Array) => void | Promise<void>;
    },
  ): Promise<WebTransportMessageConnection> {
    signal.throwIfAborted();
    const Transport = resolveWebTransportConstructor();
    const transport = new Transport(url, options);
    const opening = { complete: false };
    void transport.closed.then(
      () => {
        if (!opening.complete && !signal.aborted) {
          handlers.error("WebTransport closed before the session could open.");
        }
      },
      (error: unknown) => {
        if (!signal.aborted) {
          handlers.error(`WebTransport closed: ${getErrorMessage(error)}`);
        }
      },
    );
    try {
      await waitForWebTransportOpen(transport.ready, signal);
      signal.throwIfAborted();
      const stream = await waitForWebTransportOpen(
        transport.createBidirectionalStream(),
        signal,
        disposeWebTransportStream,
      );
      if (signal.aborted) disposeWebTransportStream(stream);
      signal.throwIfAborted();
      const writer = stream.writable.getWriter();
      const connection = new WebTransportMessageConnection(
        transport,
        stream,
        writer,
        maxMessageSize,
        handlers,
      );
      opening.complete = true;
      connection.startReadLoop();
      return connection;
    } catch (error: unknown) {
      transport.close({ closeCode: 0, reason: "open failed" });
      throw error;
    }
  }

  public send(payload: Uint8Array<ArrayBufferLike>): void {
    if (this.closed) return;
    if (payload.byteLength > this.maxMessageSize) {
      this.handlers.error(
        `WebTTY message exceeds the ${this.maxMessageSize} byte limit.`,
      );
      return;
    }
    if (
      this.bufferedBytes + payload.byteLength + 4 > this.maxMessageSize * 4 ||
      this.writeQueue.length - this.writeHead >= 1024
    ) {
      this.handlers.error("WebTransport write buffer limit exceeded.");
      return;
    }
    const frame = getFramePayload(payload);
    this.writeQueue.push(frame);
    this.bufferedBytes += frame.byteLength;
    if (!this.writing) {
      this.writing = true;
      void this.writeLoop();
    }
  }

  public close(): void {
    if (this.closed) return;
    this.closed = true;
    this.writeQueue = [];
    this.writeHead = 0;
    this.decoder.reset();
    void this.reader
      .cancel()
      .catch(() => undefined)
      .finally(() => this.reader.releaseLock());
    void this.writer
      .abort()
      .catch(() => undefined)
      .finally(() => this.writer.releaseLock());
    this.transport.close({ closeCode: 0, reason: "closed" });
  }

  private async writeLoop(): Promise<void> {
    try {
      while (!this.closed && this.writeHead < this.writeQueue.length) {
        const frame = this.writeQueue[this.writeHead];
        this.writeQueue[this.writeHead++] = undefined;
        if (
          this.writeHead === this.writeQueue.length ||
          this.writeHead >= 512
        ) {
          this.writeQueue = this.writeQueue.slice(this.writeHead);
          this.writeHead = 0;
        }
        if (frame === undefined) continue;
        await this.writer.write(frame);
        this.bufferedBytes -= frame.byteLength;
      }
    } catch (error: unknown) {
      if (!this.closed)
        this.handlers.error(
          `WebTransport write failed: ${getErrorMessage(error)}`,
        );
    } finally {
      this.writing = false;
    }
  }

  private startReadLoop(): void {
    void this.readLoop().catch((error: unknown) => {
      if (!this.closed) {
        this.handlers.error(
          `WebTransport read failed: ${getErrorMessage(error)}`,
        );
      }
    });
  }

  private async readLoop(): Promise<void> {
    try {
      for (;;) {
        const result = await this.reader.read();
        if (this.closed) return;
        if (result.done) {
          if (this.decoder.incomplete)
            throw new Error("Incomplete WebTTY frame at end of stream.");
          this.handlers.close();
          return;
        }
        for (const payload of this.decoder.push(result.value)) {
          if (this.closed) return;
          await this.handlers.message(payload);
          if (this.closed) return;
        }
      }
    } finally {
      this.reader.releaseLock();
    }
  }
}

function disposeWebTransportStream(
  stream: WebTransportBidirectionalStreamLike,
) {
  void stream.readable.cancel().catch(() => undefined);
  void stream.writable.abort().catch(() => undefined);
}

function waitForWebTransportOpen<T>(
  pending: Promise<T>,
  signal: AbortSignal,
  dispose?: (value: T) => void,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => reject(new Error("WebTransport connection cancelled."));
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) abort();
    pending.then(
      (value) => {
        signal.removeEventListener("abort", abort);
        if (signal.aborted) {
          dispose?.(value);
          return;
        }
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener("abort", abort);
        reject(error);
      },
    );
  });
}

/**
 * WebTTY client for managing remote execution sessions.
 */
export class WebTTY {
  private offer?: ReturnType<typeof clientCryptoOffer>;
  private negotiationHash?: Uint8Array;
  private helloReceived = false;
  private openSent = false;
  private selectedSuite?: WebTTYCryptoSuite;
  private readonly connectionAbort = new AbortController();
  private connection: WebTTYMessageConnection | null = null;
  private connectionState: ConnectionState = "preparing";
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private readonly clientConfig: ResolvedWebTTYClientConfig;
  private readonly execConfig: ResolvedWebTTYExecutionConfig;
  private readonly events: WebTTYEvents;
  private receiveQueue: Promise<void> | null = null;
  private receivedBytes = 0;
  private receivedMessages = 0;
  private stdinClosed = false;
  private stderrClosed = false;
  private stdoutClosed = false;
  private terminationSupported = false;
  private terminationRequested = false;
  private confirmedManagedSessionId: string | undefined;

  /**
   * Creates a new WebTTY instance.
   *
   * @param clientConfig - WebTTY connection configuration.
   * @param execConfig - Execution parameters.
   * @param events - Event callbacks for the session.
   */
  constructor(
    clientConfig: WebTTYClientConfig,
    execConfig?: WebTTYExecutionConfig,
    events?: WebTTYEvents,
  ) {
    const maxMessageSize = clientConfig.maxMessageSize ?? 1024 * 1024;
    if (
      !Number.isSafeInteger(maxMessageSize) ||
      maxMessageSize < 1 ||
      maxMessageSize > 0xffffffff
    ) {
      throw new Error(
        "WebTTY maxMessageSize must be a positive 32-bit integer.",
      );
    }
    const transport = resolveWebTTYClientTransport(
      clientConfig.url,
      clientConfig.transport,
    );
    if (
      clientConfig.attach === undefined &&
      execConfig?.payloadCrypto?.sessionKeyGrant !== undefined
    ) {
      if (clientConfig.expectedServerIdentity === undefined) {
        throw new Error(
          "WebTTY E2E requires a known server endpoint identity.",
        );
      }
      if (clientConfig.endpointIdentity === undefined) {
        throw new Error("WebTTY E2E requires a client endpoint identity.");
      }
    }
    if (
      clientConfig.keyrings &&
      (clientConfig.attach ||
        clientConfig.endpointIdentity ||
        clientConfig.expectedServerIdentity ||
        execConfig?.payloadCrypto)
    )
      throw new Error(
        "WebTTY keyrings cannot be combined with fixed identities, prebuilt grants or attachment.",
      );
    if (clientConfig.cryptoPolicy) {
      validateWebTTYCryptoPolicy(clientConfig.cryptoPolicy);
      if (!clientConfig.keyrings && !clientConfig.expectedServerIdentity)
        throw new Error(
          "WebTTY cryptographic policy requires a trusted server.",
        );
    }
    this.clientConfig = {
      keyrings: clientConfig.keyrings,
      cryptoPolicy: clientConfig.cryptoPolicy
        ? {
            ...clientConfig.cryptoPolicy,
            suites: clientConfig.cryptoPolicy.suites?.slice(),
          }
        : undefined,
      attach: normalizeAttachConfig(clientConfig.attach, transport),
      managed: copyManagedSessionConfig(clientConfig.managed),
      clientBrowserId: clientConfig.clientBrowserId,
      clientCredential: clientConfig.clientCredential,
      clientDeviceId: clientConfig.clientDeviceId,
      clientPrincipalId: clientConfig.clientPrincipalId,
      endpointIdentity: clientConfig.endpointIdentity,
      expectedServerIdentity: clientConfig.expectedServerIdentity,
      heartbeatIntervalMs: clientConfig.heartbeatIntervalMs ?? 5000,
      maxMessageSize,
      sendHeartbeat: clientConfig.sendHeartbeat ?? true,
      transport,
      url: managedSessionURL(
        clientConfig,
        transport,
        execConfig?.interactive ?? true,
        execConfig?.allocateTty ?? true,
      ),
      webSocketFactory: clientConfig.webSocketFactory,
      webTransportOptions: clientConfig.webTransportOptions,
    };
    this.execConfig = {
      allocateTty: execConfig?.allocateTty ?? true,
      cmdArgs: execConfig?.cmdArgs,
      envVars: execConfig?.envVars ?? [],
      interactive: execConfig?.interactive ?? true,
      payloadCrypto: execConfig?.payloadCrypto,
      username: execConfig?.username,
      workdir: execConfig?.workdir,
    };
    this.events = events || {};
  }

  /**
   * Connects to the WebTTY server and starts the session.
   */
  public connect(): void {
    if (this.connectionState !== "preparing") {
      throw new Error("Invalid state for connect().");
    }
    this.connectionState = "connecting";
    const url =
      this.clientConfig.transport === "webtransport"
        ? normalizeWebTransportURL(this.clientConfig.url)
        : normalizeWebSocketURL(this.clientConfig.url);
    try {
      if (this.clientConfig.transport === "webtransport") {
        void this.connectWebTransport(url);
        return;
      }
      this.connection = new WebSocketMessageConnection(
        url,
        {
          close: this.handleClose,
          error: this.handleError,
          message: this.handleConnectionMessage,
          open: this.handleOpen,
        },
        this.clientConfig.maxMessageSize * 4,
        this.clientConfig.webSocketFactory,
        this.clientConfig.maxMessageSize,
      );
    } catch (error) {
      this.close(
        `${this.clientConfig.transport} connection failed: ${getErrorMessage(error)}`,
      );
    }
  }

  /**
   * Sends data to the remote server's STDIN.
   *
   * @param data - The data to send.
   */
  public writeStdin(data: Uint8Array): void {
    this.assertCanWriteStdin();
    const encrypt = this.execConfig.payloadCrypto?.encryptStdin;
    if (encrypt === undefined) {
      this.sendStdinPayload({ data });
      return;
    }
    const encrypted = encrypt(data);
    if (isPromiseLike(encrypted)) {
      encrypted.catch(() => undefined);
      throw new Error(
        "Async WebTTY payload crypto requires writeStdinAsync().",
      );
    }
    this.sendStdinPayload({
      encryptedData: encryptedPayloadToProto(encrypted),
    });
  }

  /**
   * Sends data to STDIN and awaits asynchronous payload crypto hooks when configured.
   *
   * @param data - The data to send.
   */
  public async writeStdinAsync(data: Uint8Array): Promise<void> {
    this.assertCanWriteStdin();
    const encrypt = this.execConfig.payloadCrypto?.encryptStdin;
    if (encrypt === undefined) {
      this.sendStdinPayload({ data });
      return;
    }
    const encrypted = await encrypt(data);
    // Encryption hooks may yield while another caller closes stdin. Recheck
    // after the await so an encrypted payload can never overtake EOF.
    this.assertCanWriteStdin();
    this.sendStdinPayload({
      encryptedData: encryptedPayloadToProto(encrypted),
    });
  }

  private assertCanWriteStdin(): void {
    if (this.connectionState !== "connected" || !this.connection) {
      throw new Error("Invalid state for writeStdin().");
    }
    if (this.execConfig.interactive === false) {
      throw new Error("STDIN is unavailable in non-interactive mode.");
    }
    if (this.stdinClosed) {
      throw new Error("WebTTY STDIN is already closed.");
    }
  }

  private sendStdinPayload(
    payload:
      | { data: Uint8Array; encryptedData?: never }
      | {
          data?: never;
          encryptedData: WebTTYProto.rstream.webtty.protobuf.EncryptedPayload;
        },
  ): void {
    this.send(
      new WebTTYProto.rstream.webtty.protobuf.Message({
        data: new WebTTYProto.rstream.webtty.protobuf.Data({
          type: WebTTYProto.rstream.webtty.protobuf.Data.Type.TYPE_STDIN,
          ...payload,
        }),
      }),
    );
  }

  /**
   * Closes the remote STDIN stream (EOF).
   */
  public closeStdin(): void {
    if (this.connectionState !== "connected" || !this.connection) {
      throw new Error("Invalid state for closeStdin().");
    }
    if (this.execConfig.interactive === false) {
      throw new Error("STDIN is unavailable in non-interactive mode.");
    }
    if (this.stdinClosed) return;
    this.stdinClosed = true;
    this.send(
      new WebTTYProto.rstream.webtty.protobuf.Message({
        data: new WebTTYProto.rstream.webtty.protobuf.Data({
          type: WebTTYProto.rstream.webtty.protobuf.Data.Type.TYPE_STDIN,
          eos: new WebTTYProto.rstream.webtty.protobuf.EndOfStream(),
        }),
      }),
    );
  }

  /**
   * Sends a "resize" request to the remote TTY with the provided rows and columns (and optional pixel sizes).
   */
  public resize(rows: number, cols: number, xpixel = 0, ypixel = 0): void {
    if (this.connectionState !== "connected" || !this.connection) {
      throw new Error("Invalid state for resize().");
    }
    if (this.execConfig.allocateTty === false) {
      throw new Error("Resize is unavailable in non-TTY mode.");
    }
    const parameter = new WebTTYProto.rstream.webtty.protobuf.TerminalSize({
      row: rows,
      col: cols,
      xpixel,
      ypixel,
    });
    const payload = new WebTTYProto.rstream.webtty.protobuf.Parameter({
      terminalSize: parameter,
    });
    const msg = new WebTTYProto.rstream.webtty.protobuf.Message({
      parameter: payload,
    });
    this.send(msg);
  }

  /**
   * Disconnects this reader. Managed detached execution continues remotely.
   */
  public disconnect(): void {
    this.close("Session disconnected by client; remote result is unknown.");
  }

  public get managedSessionId(): string | undefined {
    return this.confirmedManagedSessionId;
  }

  public canTerminate(): boolean {
    return this.terminationSupported;
  }

  public requestTermination(): void {
    if (this.connectionState !== "connected" || !this.connection) {
      throw new Error("Invalid state for requestTermination().");
    }
    if (!this.terminationSupported) {
      throw new Error("WebTTY server does not support explicit termination.");
    }
    if (this.terminationRequested) return;
    const message = new WebTTYProto.rstream.webtty.protobuf.Message({
      terminate: new WebTTYProto.rstream.webtty.protobuf.Terminate(),
    });
    const buffer =
      WebTTYProto.rstream.webtty.protobuf.Message.encode(message).finish();
    if (buffer.byteLength > this.clientConfig.maxMessageSize) {
      throw new Error("WebTTY termination request exceeds the message limit.");
    }
    this.connection.send(buffer);
    this.terminationRequested = true;
  }

  // ---------------------------------------------------------------------------------------------
  // Internal Handlers
  // ---------------------------------------------------------------------------------------------

  private handleOpen = (): void => {
    if (this.connectionState !== "connecting") {
      return;
    }
    if (
      this.clientConfig.expectedServerIdentity ||
      this.clientConfig.keyrings
    ) {
      try {
        this.prepareOffer();
        if (this.offer || this.clientConfig.transport === "webtransport")
          this.sendClientHello();
      } catch (error) {
        this.close(getErrorMessage(error));
      }
      return;
    }
    if (this.clientConfig.attach !== undefined) {
      void this.sendAttach();
      return;
    }
    this.sendOpen();
  };

  /** The verified suite becomes visible only after the open acknowledgement. */
  public get cryptoSuite(): WebTTYCryptoSuite | undefined {
    return this.connectionState === "connected"
      ? this.selectedSuite
      : undefined;
  }

  /** Public identifier for the acknowledged session key. */
  public get payloadKeyId(): Uint8Array | undefined {
    return this.cryptoSuite
      ? this.execConfig.payloadCrypto?.sessionKeyGrant?.payloadKeyId?.slice()
      : undefined;
  }

  private prepareOffer(): void {
    const {
      keyrings,
      cryptoPolicy,
      expectedServerIdentity: expected,
    } = this.clientConfig;
    if (keyrings) {
      this.offer = clientCryptoOffer(keyringSuites(keyrings), cryptoPolicy);
      return;
    }
    if (!expected) return;
    const envelope =
      expected.keyEnvelopeSuite ??
      inferE2EKeyEnvelopeSuite(expected.encryptionPublicKey);
    const signature = signatureSuiteFromProto(
      signatureSuiteForKey(expected.signingPublicKey),
    );
    const suite = webTTYCryptoSuites.find(
      (s) => s.keyEnvelope === envelope && s.signature === signature,
    );
    if (!suite) throw new Error("Unsupported WebTTY endpoint algorithms.");
    if (cryptoPolicy)
      selectWebTTYCryptoSuite([suite.id], [suite.id], cryptoPolicy);
    if (
      (suite.hybridKeyExchange && suite.hybridAuthentication) ||
      suite.signature === "ecdsa-p384-sha384"
    )
      this.offer = clientCryptoOffer([suite], cryptoPolicy);
  }

  private sendClientHello(): void {
    this.send(
      new WebTTYProto.rstream.webtty.protobuf.Message({
        clientHello: new WebTTYProto.rstream.webtty.protobuf.ClientHello({
          protocolVersion: this.offer ? 2 : 1,
          offer: this.offer,
        }),
      }),
    );
  }

  private async sendAttach(): Promise<void> {
    const attach = this.clientConfig.attach;
    if (attach === undefined) {
      throw new Error("WebTTY attach config is required.");
    }
    const message = new WebTTYProto.rstream.webtty.protobuf.Attach({
      attachGrant: attach.attachGrant,
      browserId: stringValue(attach.browserId),
      capabilities: attachCapabilitiesToProto(attach.capabilities),
      deviceId: stringValue(attach.deviceId),
      participantId: attach.participantId,
      requestedRole: attachRoleToProto(attach.requestedRole),
      sessionId: attach.sessionId,
      transport: attachTransportToProto(attach.transport),
    });
    try {
      message.clientProof = await this.clientProofForAttach(message);
      this.openSent = true;
    } catch (error: unknown) {
      this.close(`Failed to attach session: ${getErrorMessage(error)}`);
      return;
    }
    this.send(
      new WebTTYProto.rstream.webtty.protobuf.Message({
        attach: message,
      }),
    );
  }

  private sendOpen(
    serverHello?: WebTTYProto.rstream.webtty.protobuf.ServerHello.$Properties,
  ): void {
    const opts = new WebTTYProto.rstream.webtty.protobuf.Options({
      interactive: this.execConfig.interactive,
      allocateTty: this.execConfig.allocateTty,
      sendHeartbeat: this.clientConfig.sendHeartbeat,
    });
    const config = new WebTTYProto.rstream.webtty.protobuf.Config({
      options: opts,
      cmdArgs: this.execConfig.cmdArgs,
      envVars: this.execConfig.envVars.map(
        (e) =>
          new WebTTYProto.rstream.webtty.protobuf.Environment({
            key: e.key,
            value: e.value,
          }),
      ),
      workdir: this.execConfig.workdir
        ? new WebTTYProto.rstream.webtty.protobuf.Workdir({
            value: this.execConfig.workdir,
          })
        : undefined,
      username:
        typeof this.execConfig.username === "string"
          ? new WebTTYProto.rstream.webtty.protobuf.Username({
              name: this.execConfig.username,
            })
          : this.execConfig.username !== undefined
            ? new WebTTYProto.rstream.webtty.protobuf.Username({
                id: this.execConfig.username,
              })
            : undefined,
    });
    const open = new WebTTYProto.rstream.webtty.protobuf.Open({
      capabilities: payloadCryptoCapabilities(this.execConfig.payloadCrypto),
      config,
      sessionKeyGrant: sessionKeyGrantToProto(
        this.execConfig.payloadCrypto?.sessionKeyGrant,
      ),
    });
    if (
      serverHello?.authRequirement ===
      WebTTYProto.rstream.webtty.protobuf.AuthRequirement
        .AUTH_REQUIREMENT_CLIENT_PROOF
    ) {
      void this.clientProofForOpen(open, serverHello)
        .then((clientProof) => {
          open.clientProof = clientProof;
          this.sendOpenMessage(open);
        })
        .catch((error: unknown) => {
          this.close(`Failed to open session: ${getErrorMessage(error)}`);
        });
      return;
    }
    this.sendOpenMessage(open);
  }

  private sendOpenMessage(
    open: WebTTYProto.rstream.webtty.protobuf.Open,
  ): void {
    if (this.connectionState !== "connecting" || this.openSent) return;
    this.openSent = true;
    this.send(
      new WebTTYProto.rstream.webtty.protobuf.Message({
        open,
      }),
    );
  }

  private async processServerHello(
    serverHello: WebTTYProto.rstream.webtty.protobuf.ServerHello.$Properties,
  ): Promise<void> {
    if (
      !this.clientConfig.expectedServerIdentity &&
      !this.clientConfig.keyrings
    ) {
      this.close(
        "WebTTY server requires authenticated E2E; configure a known server endpoint identity and a client endpoint identity before opening the session.",
      );
      return;
    }
    if (this.helloReceived || this.openSent) {
      this.close("Unexpected WebTTY server hello.");
      return;
    }
    this.helloReceived = true;
    if (
      this.clientConfig.cryptoPolicy &&
      authRequirementFromProto(serverHello.authRequirement) !== "client-proof"
    )
      throw new Error("WebTTY policy requires mutual endpoint authentication.");
    const negotiated = await verifyCryptoSelection(serverHello, this.offer);
    this.negotiationHash = negotiated?.hash;
    const rings = this.clientConfig.keyrings;
    if (rings) {
      if (!negotiated) throw new Error("WebTTY negotiation required.");
      const endpoints = selectKeyringEndpoints(rings, negotiated.suite);
      this.clientConfig.endpointIdentity = endpoints.endpointIdentity;
      this.clientConfig.expectedServerIdentity =
        endpoints.expectedServerIdentity;
    }
    if (this.clientConfig.expectedServerIdentity === undefined)
      throw new Error("Missing WebTTY server pin.");
    if (this.clientConfig.attach !== undefined) {
      this.close("Server hello is not supported for attach sessions yet.");
      return;
    }
    const ok = await this.verifyServerHello(serverHello);
    if (!ok) {
      this.close("WebTTY server proof verification failed.");
      return;
    }
    const expected = this.clientConfig.expectedServerIdentity;
    const suite = webTTYCryptoSuites.find(
      (s) =>
        s.keyEnvelope ===
          keyEnvelopeSuiteFromProto(
            serverHello.serverIdentity?.keyEnvelopeSuite,
          ) &&
        s.signature ===
          signatureSuiteFromProto(serverHello.serverProof?.signatureSuite),
    );
    if (!suite || (negotiated && negotiated.suite.id !== suite.id))
      throw new Error("WebTTY server identity and selection do not match.");
    if (rings) this.execConfig.payloadCrypto = await keyringGrant(rings, suite);
    const grant = this.execConfig.payloadCrypto?.sessionKeyGrant;
    if (
      (this.offer || this.clientConfig.cryptoPolicy || grant) &&
      (!grant ||
        grant.keyEnvelopeSuite !== suite.keyEnvelope ||
        grant.payloadSuite !== suite.payload ||
        !grant.keyEnvelopes?.some((e) =>
          bytesEqual(e.recipientKeyId, expected.encryptionKeyId),
        ))
    )
      throw new Error("WebTTY grant does not match the negotiated suite.");
    if (
      grant &&
      authRequirementFromProto(serverHello.authRequirement) === "client-proof"
    )
      this.selectedSuite = suite;
    this.sendOpen(serverHello);
  }

  private async verifyServerHello(
    serverHello: WebTTYProto.rstream.webtty.protobuf.ServerHello.$Properties,
  ): Promise<boolean> {
    const expected = this.clientConfig.expectedServerIdentity;
    if (expected === undefined) return true;
    const actual = serverHello.serverIdentity;
    const proof = serverHello.serverProof;
    if (
      actual === undefined ||
      actual === null ||
      proof === undefined ||
      proof === null
    ) {
      return false;
    }
    if (
      !bytesEqual(actual.signingKeyId, expected.signingKeyId) ||
      !bytesEqual(actual.signingPublicKey, expected.signingPublicKey) ||
      !bytesEqual(actual.encryptionKeyId, expected.encryptionKeyId) ||
      !bytesEqual(actual.encryptionPublicKey, expected.encryptionPublicKey)
    ) {
      return false;
    }
    const expectedKeyEnvelopeSuite =
      expected.keyEnvelopeSuite ??
      inferE2EKeyEnvelopeSuite(expected.encryptionPublicKey) ??
      defaultE2EKeyEnvelopeSuite;
    const payloadSuite = payloadSuiteForKeyEnvelopeSuite(
      expectedKeyEnvelopeSuite,
    );
    const signatureSuite = signatureSuiteFromProto(proof.signatureSuite);
    if (
      serverHello.protocolVersion !== (this.offer ? 2 : 1) ||
      actual.signatureSuite !== proof.signatureSuite ||
      serverHello.sessionNonce?.length !== 32 ||
      authRequirementFromProto(serverHello.authRequirement) === undefined ||
      proof.signatureSuite !==
        signatureSuiteForKey(expected.signingPublicKey) ||
      !bytesEqual(
        expected.signingKeyId,
        await webTTYSigningKeyID(expected.signingPublicKey),
      ) ||
      serverHello.keyEnvelopeSuites?.length !== 1 ||
      serverHello.payloadSuites?.length !== 1 ||
      serverHello.signatureSuites?.length !== 1 ||
      keyEnvelopeSuiteFromProto(actual.keyEnvelopeSuite) !==
        expectedKeyEnvelopeSuite ||
      keyEnvelopeSuiteFromProto(serverHello.keyEnvelopeSuites[0]) !==
        expectedKeyEnvelopeSuite ||
      payloadCipherSuiteFromProto(serverHello.payloadSuites[0]) !==
        payloadSuite ||
      signatureSuite === undefined ||
      signatureSuiteFromProto(serverHello.signatureSuites[0]) !==
        signatureSuite ||
      signatureSuiteFromProto(actual.signatureSuite) !== signatureSuite ||
      !bytesEqual(proof.signingKeyId, expected.signingKeyId)
    ) {
      return false;
    }
    const transcript = {
      authRequirement: authRequirementFromProto(serverHello.authRequirement),
      keyEnvelopeSuites: [expectedKeyEnvelopeSuite],
      payloadSuites: [payloadSuite],
      projectId: optionalString(serverHello.projectId),
      protocolVersion: this.offer
        ? ("webtty-2" as const)
        : ("webtty-1" as const),
      negotiationHash: this.negotiationHash,
      serverEncryptionKeyId: optionalBytes(actual.encryptionKeyId),
      serverId: optionalString(serverHello.serverId),
      serverNonce: optionalBytes(serverHello.sessionNonce),
      serverSigningKeyId: optionalBytes(actual.signingKeyId),
      sessionId: optionalString(serverHello.sessionId),
      signatureSuites: [signatureSuite],
      transport: this.clientConfig.transport,
      workspaceId: optionalString(serverHello.workspaceId),
    };
    if (
      !bytesEqual(
        proof.transcriptHash,
        await hashWebTTYServerProofTranscript(transcript),
      )
    ) {
      return false;
    }
    return verifyWebTTYServerProofTranscript(
      actual.signingPublicKey ?? new Uint8Array(),
      transcript,
      proof.signature ?? new Uint8Array(),
    );
  }

  private async clientProofForOpen(
    open: WebTTYProto.rstream.webtty.protobuf.Open,
    serverHello:
      WebTTYProto.rstream.webtty.protobuf.ServerHello.$Properties | undefined,
  ): Promise<WebTTYProto.rstream.webtty.protobuf.ClientProof | undefined> {
    if (
      serverHello?.authRequirement !==
      WebTTYProto.rstream.webtty.protobuf.AuthRequirement
        .AUTH_REQUIREMENT_CLIENT_PROOF
    ) {
      return undefined;
    }
    if (this.clientConfig.endpointIdentity === undefined) {
      throw new Error(
        "WebTTY server requires a client proof, but no client endpoint identity is configured.",
      );
    }
    const signing = this.clientConfig.endpointIdentity.signing;
    const issuedAt = new Date();
    issuedAt.setMilliseconds(0);
    const expiresAt = new Date(issuedAt.getTime() + 30_000);
    const sessionKeyGrantHash = await hashWebTTYSessionKeyGrant(
      open.sessionKeyGrant ?? undefined,
    );
    const commandConfigHash = await hashWebTTYConfig(open.config ?? undefined);
    const serverIdentity = serverHello.serverIdentity;
    if (serverIdentity === undefined || serverIdentity === null) {
      throw new Error("WebTTY server hello is missing server identity.");
    }
    if (
      serverIdentity.signatureSuite !== signatureSuiteForKey(signing.publicKey)
    )
      throw new Error("WebTTY endpoint signature suites do not match.");
    const clientPrincipalId = trimOptional(this.clientConfig.clientPrincipalId);
    const clientCredential = this.clientConfig.clientCredential;
    const proofSuites = proofSuitesFromGrant(open.sessionKeyGrant);
    if (
      proofSuites.keyEnvelopeSuite !==
      keyEnvelopeSuiteFromProto(serverIdentity.keyEnvelopeSuite)
    ) {
      throw new Error("WebTTY grant and endpoint key envelope suites differ.");
    }
    const transcript = {
      authRequirement: "client-proof" as const,
      clientCredentialHash: await hashWebTTYClientCredential(clientCredential),
      clientDeviceId: trimOptional(this.clientConfig.clientDeviceId),
      clientBrowserId: trimOptional(this.clientConfig.clientBrowserId),
      clientPrincipalId,
      clientSigningKeyId: signing.keyId,
      commandConfigHash,
      expiresAt: expiresAt.toISOString().replace(".000Z", "Z"),
      issuedAt: issuedAt.toISOString().replace(".000Z", "Z"),
      keyEnvelopeSuite: proofSuites.keyEnvelopeSuite,
      payloadSuite: proofSuites.payloadSuite,
      projectId: optionalString(serverHello.projectId),
      protocolVersion: this.offer
        ? ("webtty-2" as const)
        : ("webtty-1" as const),
      negotiationHash: this.negotiationHash,
      serverEncryptionKeyId: optionalBytes(serverIdentity.encryptionKeyId),
      serverId: optionalString(serverHello.serverId),
      serverNonce: optionalBytes(serverHello.sessionNonce),
      serverSigningKeyId: optionalBytes(serverIdentity.signingKeyId),
      sessionId: optionalString(serverHello.sessionId),
      sessionKeyGrantHash,
      transport: this.clientConfig.transport,
      workspaceId: optionalString(serverHello.workspaceId),
    };
    const proof = await signWebTTYClientProofTranscript(
      signing.privateKey,
      transcript,
    );
    return new WebTTYProto.rstream.webtty.protobuf.ClientProof({
      browserId: stringValue(this.clientConfig.clientBrowserId),
      credential: bytesValue(clientCredential),
      deviceId: stringValue(this.clientConfig.clientDeviceId),
      expiresAt: transcript.expiresAt,
      issuedAt: transcript.issuedAt,
      principalId: stringValue(clientPrincipalId),
      signature: proof.signature,
      signatureSuite: signatureSuiteForKey(signing.publicKey),
      signingKeyId: signing.keyId,
      signingPublicKey: signing.publicKey,
      transcriptHash: proof.transcriptHash,
    });
  }

  private async clientProofForAttach(
    attach: WebTTYProto.rstream.webtty.protobuf.Attach,
  ): Promise<WebTTYProto.rstream.webtty.protobuf.ClientProof | undefined> {
    const clientCredential = this.clientConfig.clientCredential;
    if (
      clientCredential === undefined &&
      this.clientConfig.endpointIdentity === undefined
    ) {
      return undefined;
    }
    if (this.clientConfig.endpointIdentity === undefined) {
      throw new Error(
        "WebTTY attach client proof requires a client endpoint identity.",
      );
    }
    const attachConfig = this.clientConfig.attach;
    if (attachConfig === undefined) {
      throw new Error("WebTTY attach config is required.");
    }
    const signing = this.clientConfig.endpointIdentity.signing;
    const issuedAt = new Date();
    issuedAt.setMilliseconds(0);
    const expiresAt = new Date(issuedAt.getTime() + 30_000);
    const clientPrincipalId = trimOptional(this.clientConfig.clientPrincipalId);
    const proofSuites = proofSuitesFromClientConfig(this.clientConfig);
    const transcript = {
      attachGrantHash: await hashWebTTYAttachGrant(attach.attachGrant),
      authRequirement: "client-proof" as const,
      clientCredentialHash: await hashWebTTYClientCredential(clientCredential),
      clientPrincipalId,
      clientSigningKeyId: signing.keyId,
      expiresAt: expiresAt.toISOString().replace(".000Z", "Z"),
      issuedAt: issuedAt.toISOString().replace(".000Z", "Z"),
      keyEnvelopeSuite: proofSuites.keyEnvelopeSuite,
      payloadSuite: proofSuites.payloadSuite,
      projectId: attachConfig.projectId,
      protocolVersion: "webtty-1" as const,
      requestedRole: attachRoleTranscriptValue(attach.requestedRole),
      serverId: attachConfig.serverId,
      sessionId: attach.sessionId,
      transport: attachConfig.transport,
      workspaceId: attachConfig.workspaceId,
    };
    const proof = await signWebTTYClientProofTranscript(
      signing.privateKey,
      transcript,
    );
    return new WebTTYProto.rstream.webtty.protobuf.ClientProof({
      browserId: stringValue(this.clientConfig.clientBrowserId),
      credential: bytesValue(clientCredential),
      deviceId: stringValue(this.clientConfig.clientDeviceId),
      expiresAt: transcript.expiresAt,
      issuedAt: transcript.issuedAt,
      principalId: stringValue(clientPrincipalId),
      signature: proof.signature,
      signatureSuite: signatureSuiteForKey(signing.publicKey),
      signingKeyId: signing.keyId,
      signingPublicKey: signing.publicKey,
      transcriptHash: proof.transcriptHash,
    });
  }

  private async connectWebTransport(url: string): Promise<void> {
    try {
      const connection = await WebTransportMessageConnection.open(
        url,
        this.clientConfig.webTransportOptions,
        this.connectionAbort.signal,
        this.clientConfig.maxMessageSize,
        {
          close: this.handleClose,
          error: this.handleTransportError,
          message: this.handleConnectionMessage,
        },
      );
      if (this.connectionState !== "connecting") {
        connection.close();
        return;
      }
      this.connection = connection;
      this.handleOpen();
    } catch (error) {
      this.close(`WebTransport connection failed: ${getErrorMessage(error)}`);
    }
  }

  private handleConnectionMessage = (data: unknown): void | Promise<void> => {
    if (this.connectionState === "closed") return;
    const payload = this.boundedMessagePayload(data);
    if (payload === null) return;
    this.receivedBytes += payload.byteLength;
    this.receivedMessages += 1;
    const run = () => this.processMessage(payload);
    const release = () => {
      this.receivedBytes -= payload.byteLength;
      this.receivedMessages -= 1;
    };
    if (this.receiveQueue) {
      return this.trackReceiveQueue(
        this.receiveQueue.then(run, run).finally(release),
      );
    }
    const result = run();
    if (isPromiseLike(result)) {
      return this.trackReceiveQueue(result.finally(release));
    }
    release();
  };

  private boundedMessagePayload(data: unknown): Uint8Array | null {
    try {
      const payload = messagePayloadBytes(data);
      if (payload.byteLength > this.clientConfig.maxMessageSize) {
        this.close(
          `WebTTY message exceeds the ${this.clientConfig.maxMessageSize} byte limit.`,
        );
        return null;
      }
      if (
        this.receivedBytes + payload.byteLength >
          this.clientConfig.maxMessageSize * 4 ||
        this.receivedMessages >= 1024
      ) {
        this.close("WebTTY receive buffer limit exceeded.");
        return null;
      }
      return payload;
    } catch (error: unknown) {
      this.close(`Failed to decode message: ${getErrorMessage(error)}`);
      return null;
    }
  }

  private trackReceiveQueue(promise: Promise<void>): Promise<void> {
    const queued = promise
      .catch((error: unknown) => {
        this.close(`Failed to decode message: ${getErrorMessage(error)}`);
      })
      .finally(() => {
        if (this.receiveQueue === queued) this.receiveQueue = null;
      });
    this.receiveQueue = queued;
    return queued;
  }

  private processMessage(data: unknown): void | Promise<void> {
    if (!data) return;
    if (
      this.connectionState === "preparing" ||
      this.connectionState === "closed"
    )
      return;
    try {
      const message = WebTTYProto.rstream.webtty.protobuf.Message.decode(
        messagePayloadBytes(data),
      );
      if (message.error) {
        this.close(`Server error (${message.error.msg})`);
      } else if (message.ack) {
        if (this.connectionState === "connecting" && this.openSent) {
          this.confirmedManagedSessionId = managedSessionIdentity(
            this.clientConfig,
            message.ack.managedSessionId,
          );
          this.terminationSupported =
            managedTerminationSupported(this.clientConfig) &&
            (message.ack.capabilities?.includes(
              WebTTYProto.rstream.webtty.protobuf.SessionCapability
                .SESSION_CAPABILITY_TERMINATE,
            ) ??
              false);
          this.connectionState = "connected";
          this.events.onConnect?.();
          if (this.clientConfig.sendHeartbeat) {
            this.heartbeatTimer = setInterval(
              () => this.sendHeartbeat(),
              this.clientConfig.heartbeatIntervalMs,
            );
          }
        } else {
          this.close("Unexpected ACK message.");
        }
      } else if (message.close) {
        this.close(message.close.returnCode ?? 0);
      } else if (message.data) {
        if (this.connectionState !== "connected") {
          this.close("Unexpected data message.");
          return;
        }
        return this.processDataMessage(message.data);
      } else if (message.attach) {
        this.close("Unexpected attach message.");
      } else if (message.serverHello) {
        if (this.connectionState !== "connecting") {
          this.close("Unexpected server hello message.");
          return;
        }
        return this.processServerHello(message.serverHello);
      } else if (message.protocolError) {
        this.close(`Protocol error (${message.protocolError.msg})`);
      }
    } catch (error) {
      this.close(`Failed to decode message: ${getErrorMessage(error)}`);
    }
  }

  private processDataMessage(
    data: WebTTYProto.rstream.webtty.protobuf.Data.$Properties,
  ): void | Promise<void> {
    const stream =
      data.type === WebTTYProto.rstream.webtty.protobuf.Data.Type.TYPE_STDOUT
        ? "stdout"
        : data.type ===
            WebTTYProto.rstream.webtty.protobuf.Data.Type.TYPE_STDERR
          ? "stderr"
          : null;
    if (stream === null) {
      this.close(`Unexpected WebTTY data stream type ${String(data.type)}.`);
      return;
    }
    const hasData = data.data !== undefined && data.data !== null;
    const hasEncryptedData =
      data.encryptedData !== undefined && data.encryptedData !== null;
    const hasEos = data.eos !== undefined && data.eos !== null;
    if (Number(hasData) + Number(hasEncryptedData) + Number(hasEos) !== 1) {
      this.close(`Unexpected WebTTY ${stream} payload.`);
      return;
    }
    const streamClosed =
      stream === "stdout" ? this.stdoutClosed : this.stderrClosed;
    if (streamClosed) {
      this.close(
        hasEos
          ? `Duplicate WebTTY ${stream} end of stream.`
          : `WebTTY ${stream} data received after end of stream.`,
      );
      return;
    }
    if (hasEos) {
      if (stream === "stdout") {
        this.stdoutClosed = true;
        this.events.onStdoutEos?.();
      } else {
        this.stderrClosed = true;
        this.events.onStderrEos?.();
      }
      return;
    }
    const emit =
      stream === "stdout" ? this.events.onStdout : this.events.onStderr;
    if (hasData) {
      emit?.(data.data!);
      return;
    }
    const decrypted = this.decryptData(stream, data.encryptedData!);
    if (isPromiseLike(decrypted)) {
      return decrypted.then((chunk) => {
        if (chunk !== null && this.connectionState !== "closed") emit?.(chunk);
      });
    }
    if (decrypted !== null) emit?.(decrypted);
  }

  private decryptData(
    stream: "stderr" | "stdout",
    payload: WebTTYProto.rstream.webtty.protobuf.EncryptedPayload.$Properties,
  ): MaybePromise<Uint8Array | null> {
    const decrypt =
      stream === "stdout"
        ? this.execConfig.payloadCrypto?.decryptStdout
        : this.execConfig.payloadCrypto?.decryptStderr;
    if (decrypt === undefined) {
      this.close(`Encrypted WebTTY ${stream} payload requires a decrypt hook.`);
      return null;
    }
    return decrypt(encryptedPayloadFromProto(payload));
  }

  private handleClose = (): void => {
    if (this.connectionState !== "closed") {
      const message = `${this.clientConfig.transport} was closed unexpectedly.`;
      if (this.receiveQueue) {
        this.trackReceiveQueue(
          this.receiveQueue.then(
            () => {
              if (this.connectionState !== "closed") this.close(message);
            },
            () => {
              if (this.connectionState !== "closed") this.close(message);
            },
          ),
        );
        return;
      }
      this.close(message);
    }
  };

  private handleError = (): void => {
    if (this.connectionState !== "closed") {
      this.close(`${this.clientConfig.transport} encountered an error.`);
    }
  };

  private handleTransportError = (message: string): void => {
    if (this.connectionState !== "closed") {
      this.close(message);
    }
  };

  private sendHeartbeat(): void {
    this.send(
      new WebTTYProto.rstream.webtty.protobuf.Message({
        heartbeat: new WebTTYProto.rstream.webtty.protobuf.Heartbeat(),
      }),
    );
  }

  private send(message: WebTTYProto.rstream.webtty.protobuf.Message): void {
    if (!this.connection) return;
    if (
      this.connectionState === "preparing" ||
      this.connectionState === "closed"
    )
      return;
    const buffer =
      WebTTYProto.rstream.webtty.protobuf.Message.encode(message).finish();
    if (buffer.byteLength > this.clientConfig.maxMessageSize) {
      this.close(
        `WebTTY message exceeds the ${this.clientConfig.maxMessageSize} byte limit.`,
      );
      return;
    }
    try {
      this.connection.send(buffer);
    } catch (error: unknown) {
      this.close(
        `${this.clientConfig.transport} write failed: ${getErrorMessage(error)}`,
      );
    }
  }

  /**
   * Closes the WebTTY session and fires exactly one of:
   *   - onComplete(exitCode)       // if a number is passed
   *   - onError(errorMessage)      // if a string is passed
   * If no argument is given, treat as an unknown error scenario.
   */
  private close(result?: number | string): void {
    if (this.connectionState === "closed") {
      return;
    }
    this.connectionState = "closed";
    this.connectionAbort.abort();
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.connection) {
      this.connection.close();
      this.connection = null;
    }
    if (typeof result === "number") {
      this.events.onComplete?.(result);
    } else if (typeof result === "string") {
      this.events.onError?.(
        redactEndpointCredentials(result, this.clientConfig.url),
      );
    } else {
      this.events.onError?.("Connection closed without a known reason.");
    }
  }
}
