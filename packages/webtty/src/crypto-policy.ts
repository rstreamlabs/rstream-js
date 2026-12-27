// See LICENSE file in the project root for license information.

import type { WebTTYSignatureSuite } from "./auth-proof";
import { webTTYHybridKeyEnvelopeSuite } from "./hybrid-profile";
import type { WebTTYE2EKeyEnvelopeSuite } from "./webtty";
import type { WebTTYE2EPayloadCipherSuite } from "./webtty";

export type WebTTYPostQuantumPolicy = "preferred" | "required" | "disabled";

export interface WebTTYCryptoPolicy {
  authentication?: WebTTYPostQuantumPolicy;
  keyExchange?: WebTTYPostQuantumPolicy;
  suites?: readonly number[];
}

export interface WebTTYCryptoSuite {
  readonly id: number;
  readonly keyEnvelope: WebTTYE2EKeyEnvelopeSuite;
  readonly signature: WebTTYSignatureSuite;
  readonly payload: WebTTYE2EPayloadCipherSuite;
  readonly hybridKeyExchange: boolean;
  readonly hybridAuthentication: boolean;
}

export const webTTYCryptoSuites: readonly WebTTYCryptoSuite[] = Object.freeze([
  Object.freeze({
    id: 4,
    keyEnvelope: webTTYHybridKeyEnvelopeSuite,
    signature: "mldsa65-ecdsa-p384-sha512",
    payload: "aes-256-gcm",
    hybridKeyExchange: true,
    hybridAuthentication: true,
  }),
  Object.freeze({
    id: 5,
    keyEnvelope: "hpke-x25519-hkdf-sha256-aes-256-gcm",
    signature: "mldsa65-ecdsa-p384-sha512",
    payload: "aes-256-gcm",
    hybridKeyExchange: false,
    hybridAuthentication: true,
  }),
  Object.freeze({
    id: 6,
    keyEnvelope: "p256-hkdf-sha256-aes-256-gcm-random-nonce",
    signature: "mldsa65-ecdsa-p384-sha512",
    payload: "aes-256-gcm-random-nonce",
    hybridKeyExchange: false,
    hybridAuthentication: true,
  }),
  Object.freeze({
    id: 7,
    keyEnvelope: webTTYHybridKeyEnvelopeSuite,
    signature: "ecdsa-p384-sha384",
    payload: "aes-256-gcm",
    hybridKeyExchange: true,
    hybridAuthentication: false,
  }),
  Object.freeze({
    id: 8,
    keyEnvelope: "hpke-x25519-hkdf-sha256-aes-256-gcm",
    signature: "ecdsa-p384-sha384",
    payload: "aes-256-gcm",
    hybridKeyExchange: false,
    hybridAuthentication: false,
  }),
  Object.freeze({
    id: 9,
    keyEnvelope: "p256-hkdf-sha256-aes-256-gcm-random-nonce",
    signature: "ecdsa-p384-sha384",
    payload: "aes-256-gcm-random-nonce",
    hybridKeyExchange: false,
    hybridAuthentication: false,
  }),
  Object.freeze({
    id: 3,
    keyEnvelope: webTTYHybridKeyEnvelopeSuite,
    signature: "ecdsa-p256-sha256",
    payload: "aes-256-gcm",
    hybridKeyExchange: true,
    hybridAuthentication: false,
  }),
  Object.freeze({
    id: 1,
    keyEnvelope: "hpke-x25519-hkdf-sha256-aes-256-gcm",
    signature: "ecdsa-p256-sha256",
    payload: "aes-256-gcm",
    hybridKeyExchange: false,
    hybridAuthentication: false,
  }),
  Object.freeze({
    id: 2,
    keyEnvelope: "p256-hkdf-sha256-aes-256-gcm-random-nonce",
    signature: "ecdsa-p256-sha256",
    payload: "aes-256-gcm-random-nonce",
    hybridKeyExchange: false,
    hybridAuthentication: false,
  }),
]);

function validateIDs(ids: readonly number[]) {
  if (
    !Array.isArray(ids) ||
    !ids.length ||
    ids.length > webTTYCryptoSuites.length ||
    new Set(ids).size !== ids.length ||
    !Array.from(ids).every((id) => webTTYCryptoSuites.some((s) => s.id === id))
  ) {
    throw new Error("invalid WebTTY crypto policy or offer");
  }
}

function allows(rule: WebTTYPostQuantumPolicy | undefined, hybrid: boolean) {
  switch (rule) {
    case undefined:
    case "preferred":
      return true;
    case "disabled":
      return !hybrid;
    case "required":
      return hybrid;
    default:
      throw new Error("invalid WebTTY crypto policy or offer");
  }
}

export function webTTYCryptoPolicyAllows(
  policy: WebTTYCryptoPolicy,
  suite: WebTTYCryptoSuite,
) {
  return (
    allows(policy.keyExchange, suite.hybridKeyExchange) &&
    allows(policy.authentication, suite.hybridAuthentication) &&
    (policy.suites === undefined || policy.suites.includes(suite.id))
  );
}

function rank(suite: WebTTYCryptoSuite) {
  return (
    Number(suite.hybridKeyExchange) * 4 +
    Number(suite.hybridAuthentication) * 2 +
    Number(suite.signature === "ecdsa-p384-sha384")
  );
}

export function validateWebTTYCryptoPolicy(policy: WebTTYCryptoPolicy) {
  allows(policy.keyExchange, false);
  allows(policy.authentication, false);
  if (policy.suites !== undefined) validateIDs(policy.suites);
}

export function selectWebTTYCryptoSuite(
  server: readonly number[],
  client: readonly number[],
  ...policies: WebTTYCryptoPolicy[]
): WebTTYCryptoSuite {
  validateIDs(server);
  validateIDs(client);
  policies.forEach(validateWebTTYCryptoPolicy);
  const selected = server.reduce<WebTTYCryptoSuite | undefined>((best, id) => {
    const suite = webTTYCryptoSuites.find((s) => s.id === id);
    if (!suite || !client.includes(id) || (best && rank(best) >= rank(suite))) {
      return best;
    }
    return policies.every((p) => webTTYCryptoPolicyAllows(p, suite))
      ? suite
      : best;
  }, undefined);
  if (!selected) throw new Error("no compatible WebTTY crypto suite");
  return selected;
}
