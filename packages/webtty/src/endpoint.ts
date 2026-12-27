// See LICENSE file in the project root for license information.

import { generateWebTTYSigningIdentity } from "./auth-proof";
import { generateWebTTYCompositeSigningIdentity } from "./composite-signature";
import type { WebTTYCryptoPolicy } from "./crypto-policy";
import { selectWebTTYCryptoSuite } from "./crypto-policy";
import { webTTYCryptoSuites } from "./crypto-policy";
import { generateWebTTYE2EIdentity } from "./e2e-crypto";

// Choose capabilities before enrollment. Failure to use an enrolled key
// or verify a remote proof never causes a retry with a different suite.
export async function generateWebTTYEndpointIdentity(
  options: {
    policy?: WebTTYCryptoPolicy;
    extractable?: boolean;
  } = {},
) {
  const available = webTTYCryptoSuites.map((s) => s.id);
  const policy = options.policy ?? {};
  const preferred = selectWebTTYCryptoSuite(available, available, policy);
  const selectSigning = async () => {
    if (preferred.hybridAuthentication) {
      try {
        return {
          suite: preferred,
          signing: await generateWebTTYCompositeSigningIdentity(options),
        };
      } catch (error) {
        if (
          !(error instanceof DOMException) ||
          error.name !== "NotSupportedError" ||
          policy.authentication === "required"
        )
          throw error;
      }
    }
    const supported = webTTYCryptoSuites
      .filter((s) => !s.hybridAuthentication)
      .map((s) => s.id);
    const suite = selectWebTTYCryptoSuite(supported, supported, policy);
    if (suite.signature === "mldsa65-ecdsa-p384-sha512")
      throw new Error("No classical WebTTY signing algorithm.");
    return {
      suite,
      signing: await generateWebTTYSigningIdentity({
        signature: suite.signature,
        extractable: options.extractable ?? false,
      }),
    };
  };
  const { suite, signing } = await selectSigning();
  const encryption = await generateWebTTYE2EIdentity(suite.keyEnvelope);
  return { suite, encryption, keyEnvelopeSuite: suite.keyEnvelope, signing };
}
