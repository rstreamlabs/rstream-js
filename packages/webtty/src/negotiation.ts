// See LICENSE file in the project root for license information.

import * as WebTTYProto from "../.generated/protobuf/webtty";
import type { WebTTYSigningIdentity } from "./auth-proof";
import type { WebTTYPostQuantumPolicy } from "./crypto-policy";
import type { WebTTYCryptoPolicy } from "./crypto-policy";
import type { WebTTYCryptoSuite } from "./crypto-policy";
import { selectWebTTYCryptoSuite } from "./crypto-policy";
import { webTTYCryptoPolicyAllows } from "./crypto-policy";
import { webTTYCryptoSuites } from "./crypto-policy";
import { validateWebTTYCryptoPolicy } from "./crypto-policy";
import { createWebTTYE2EClientPayloadCrypto } from "./e2e-crypto";
import { decodeWebTTYE2EKeyMaterial } from "./e2e-crypto";
import { encodeWebTTYE2EKeyMaterial } from "./e2e-crypto";
import { activeWebTTYKeyGeneration } from "./keyring";
import type { WebTTYPublicKeyring } from "./keyring";
import { be32 } from "./proof-bytes";
import { concat } from "./proof-bytes";
import { lengthPrefixed } from "./proof-bytes";
import { sha256 } from "./proof-bytes";
import { utf8 } from "./proof-bytes";

type Offer = WebTTYProto.rstream.webtty.protobuf.CryptoOffer.$Properties;
type Greeting = WebTTYProto.rstream.webtty.protobuf.ServerHello.$Properties;

export interface WebTTYClientKeyrings {
  readonly identity: WebTTYPublicKeyring;
  readonly signing: readonly WebTTYSigningIdentity[];
  readonly server: WebTTYPublicKeyring;
  readonly includeClient?: boolean;
  readonly recipients?: readonly WebTTYPublicKeyring[];
  readonly keyContext?: Uint8Array | string;
}

function invalid(): never {
  throw new Error("Invalid WebTTY cryptographic negotiation.");
}

function list(ids: number[]) {
  return concat(be32(ids.length), ...ids.map(be32));
}

function offerBytes(offer: Offer) {
  return concat(
    list(offer.versions ?? []),
    list(offer.suites ?? []),
    lengthPrefixed(utf8(offer.keyExchange ?? "")),
    lengthPrefixed(utf8(offer.authentication ?? "")),
    lengthPrefixed(offer.challenge ?? undefined),
  );
}

function offerPolicy(offer: Offer, challengeSize: number) {
  if (
    offer.versions?.length !== 1 ||
    offer.versions[0] !== 2 ||
    (offer.challenge?.length ?? 0) !== challengeSize ||
    !offer.suites?.length ||
    offer.suites.length > webTTYCryptoSuites.length
  )
    invalid();
  const rule = (value?: string | null): WebTTYPostQuantumPolicy => {
    if (value === "preferred" || value === "required" || value === "disabled")
      return value;
    return invalid();
  };
  const policy = {
    authentication: rule(offer.authentication),
    keyExchange: rule(offer.keyExchange),
    suites: offer.suites,
  };
  validateWebTTYCryptoPolicy(policy);
  if (
    !offer.suites.every((id) =>
      webTTYCryptoSuites.some(
        (s) => s.id === id && webTTYCryptoPolicyAllows(policy, s),
      ),
    )
  )
    invalid();
  return policy;
}

export function clientCryptoOffer(
  candidates: readonly WebTTYCryptoSuite[],
  policy: WebTTYCryptoPolicy = {},
) {
  validateWebTTYCryptoPolicy(policy);
  const suites = candidates
    .filter((s) => webTTYCryptoPolicyAllows(policy, s))
    .map((s) => s.id);
  if (!suites.length) throw new Error("No compatible WebTTY crypto suite.");
  return {
    versions: [2],
    suites,
    keyExchange: policy.keyExchange ?? "preferred",
    authentication: policy.authentication ?? "preferred",
    challenge: globalThis.crypto.getRandomValues(new Uint8Array(32)),
  };
}

export async function verifyCryptoSelection(hello: Greeting, sent?: Offer) {
  if (!sent) {
    if (hello.protocolVersion !== 1 || hello.selection) invalid();
    return undefined;
  }
  const selection = hello.selection;
  if (
    hello.protocolVersion !== 2 ||
    hello.authRequirement !== 2 ||
    !selection?.client ||
    !selection.server
  )
    invalid();
  const client = offerPolicy(selection.client, 32);
  const server = offerPolicy(selection.server, 0);
  const actual = offerBytes(selection.client);
  const expected = offerBytes(sent);
  if (
    actual.length !== expected.length ||
    !actual.every((v, i) => v === expected[i])
  )
    invalid();
  const suite = selectWebTTYCryptoSuite(
    server.suites,
    client.suites,
    server,
    client,
  );
  if (suite.id !== selection.suite) invalid();
  const hash = await sha256(
    concat(
      lengthPrefixed(utf8("rstream-webtty-negotiation-v2")),
      actual,
      offerBytes(selection.server),
      be32(suite.id),
    ),
  );
  return { hash, suite };
}

function recipient(ring: WebTTYPublicKeyring, suite: WebTTYCryptoSuite) {
  const algorithm = suite.hybridKeyExchange
    ? 4
    : suite.payload === "aes-256-gcm-random-nonce"
      ? 3
      : 1;
  return activeWebTTYKeyGeneration(ring).encryption.find(
    (k) => k.algorithm === algorithm,
  );
}

function signer(ring: WebTTYPublicKeyring, suite: WebTTYCryptoSuite) {
  if (ring.usage !== "webtty") invalid();
  return activeWebTTYKeyGeneration(ring).signing.find(
    (k) =>
      k.algorithm ===
      (suite.hybridAuthentication
        ? 2
        : suite.signature === "ecdsa-p384-sha384"
          ? 3
          : 1),
  );
}

function localSigner(rings: WebTTYClientKeyrings, suite: WebTTYCryptoSuite) {
  const key = signer(rings.identity, suite);
  return rings.signing.find(
    (s) =>
      key &&
      encodeWebTTYE2EKeyMaterial(s.keyId) === key.id &&
      encodeWebTTYE2EKeyMaterial(s.publicKey) === key.public,
  );
}

function recipients(rings: WebTTYClientKeyrings) {
  return [
    rings.server,
    ...(rings.recipients ?? []),
    ...(rings.includeClient ? [rings.identity] : []),
  ];
}

export function keyringSuites(rings: WebTTYClientKeyrings) {
  return webTTYCryptoSuites.filter(
    (suite) =>
      signer(rings.server, suite) &&
      localSigner(rings, suite) &&
      recipient(rings.identity, suite) &&
      recipients(rings).every((ring) => recipient(ring, suite)),
  );
}

export function selectKeyringEndpoints(
  rings: WebTTYClientKeyrings,
  suite: WebTTYCryptoSuite,
) {
  const encryption = recipient(rings.server, suite);
  const signature = signer(rings.server, suite);
  const signing = localSigner(rings, suite);
  if (!encryption || !signature || !signing) invalid();
  return {
    endpointIdentity: { signing, keyEnvelopeSuite: suite.keyEnvelope },
    expectedServerIdentity: {
      keyEnvelopeSuite: suite.keyEnvelope,
      encryptionKeyId: decodeWebTTYE2EKeyMaterial(encryption.id),
      encryptionPublicKey: decodeWebTTYE2EKeyMaterial(encryption.public),
      signingKeyId: decodeWebTTYE2EKeyMaterial(signature.id),
      signingPublicKey: decodeWebTTYE2EKeyMaterial(signature.public),
    },
  };
}

export async function keyringGrant(
  rings: WebTTYClientKeyrings,
  suite: WebTTYCryptoSuite,
) {
  if (!localSigner(rings, suite)) invalid();
  return createWebTTYE2EClientPayloadCrypto({
    keyEnvelopeSuite: suite.keyEnvelope,
    payloadSuite: suite.payload,
    keyContext: rings.keyContext,
    recipients: recipients(rings).map((ring) => {
      const key = recipient(ring, suite);
      if (!key) invalid();
      return {
        keyEnvelopeSuite: suite.keyEnvelope,
        keyId: key.id,
        publicKey: key.public,
      };
    }),
  });
}
