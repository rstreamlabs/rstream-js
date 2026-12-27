// See LICENSE file in the project root for license information.

const assert = require("node:assert/strict");
const test = require("node:test");
const sdk = require("../dist/index.js");
const go = require("./fixtures/hybrid-go.json");

test("WebCrypto verifies the composite enrollment and revocation signed by Go", async () => {
  const ring = await sdk.parseWebTTYPublicKeyring(JSON.stringify(go));
  assert.equal(ring.fingerprint, "OFZeDI_LacvwcopiFQiHpoTf1BGd2IZZbLJy96Rtyv8");
  assert.equal(ring.history[1].revoked, true);
  for (const field of ["proof", "secondary_proof"]) {
    const next = structuredClone(go);
    delete next.history[0][field];
    await assert.rejects(sdk.parseWebTTYPublicKeyring(JSON.stringify(next)));
  }
});

test("WebTTY requires both non-extractable signing handles", async () => {
  const signing = await sdk.generateWebTTYCompositeSigningIdentity();
  assert.equal(signing.privateKey.mlDSA.extractable, false);
  assert.equal(signing.privateKey.ecdsa.extractable, false);
  await assert.rejects(sdk.exportWebTTYCompositeSigningKey(signing.privateKey));
  const transcript = {
    sessionId: "session",
    serverSigningKeyId: signing.keyId,
    signatureSuites: ["mldsa65-ecdsa-p384-sha512"],
  };
  const proof = await sdk.signWebTTYServerProofTranscript(
    signing.privateKey,
    transcript,
  );
  const verify = (signature) =>
    sdk.verifyWebTTYServerProofTranscript(
      signing.publicKey,
      transcript,
      signature,
    );
  assert.equal(await verify(proof.signature), true);
  for (const index of [0, 3308, proof.signature.length - 1]) {
    const signature = proof.signature.slice();
    signature[index] ^= 1;
    assert.equal(await verify(signature), false);
  }
  assert.equal(await verify(proof.signature.slice(0, 3309)), false);
  assert.equal(await verify(proof.signature.slice(3309)), false);
  assert.equal(
    await sdk.verifyWebTTYClientProofTranscript(
      signing.publicKey,
      transcript,
      proof.signature,
    ),
    false,
  );
});

test("Composite key export requires opt-in and import validates both public components", async () => {
  const first = await sdk.generateWebTTYCompositeSigningIdentity({
    extractable: true,
  });
  const raw = await sdk.exportWebTTYCompositeSigningKey(first.privateKey);
  const imported = await sdk.importWebTTYCompositeSigningIdentity(
    first.publicKey,
    raw,
  );
  assert.deepEqual(imported.keyId, first.keyId);
  assert.equal(imported.privateKey.ecdsa.extractable, false);
  const second = await sdk.generateWebTTYCompositeSigningIdentity();
  for (const [from, to] of [
    [0, 1952],
    [1952, 2049],
  ]) {
    const changed = first.publicKey.slice();
    changed.set(second.publicKey.slice(from, to), from);
    await assert.rejects(
      sdk.importWebTTYCompositeSigningIdentity(changed, raw),
    );
  }
  await assert.rejects(
    sdk.importWebTTYCompositeSigningIdentity(first.publicKey, raw.slice(0, -1)),
  );
});

test("new endpoints choose independent algorithms and keep signing handles private", async () => {
  for (const [policy, id] of [
    [{}, 4],
    [{ authentication: "disabled" }, 7],
    [{ suites: [3] }, 3],
    [{ suites: [8] }, 8],
    [{ suites: [9] }, 9],
    [{ keyExchange: "disabled" }, 5],
    [{ suites: [1] }, 1],
    [{ suites: [2] }, 2],
  ]) {
    const endpoint = await sdk.generateWebTTYEndpointIdentity({ policy });
    assert.equal(endpoint.suite.id, id);
    const key = endpoint.signing.privateKey;
    assert.equal((key.ecdsa ?? key).extractable, false);
    assert.equal(
      endpoint.encryption.keyEnvelopeSuite,
      endpoint.keyEnvelopeSuite,
    );
  }
  await assert.rejects(
    sdk.generateWebTTYEndpointIdentity({
      policy: { authentication: "required", suites: [1, 3] },
    }),
  );
});

function interceptMLDSA(t, method, index, handler) {
  const subtle = globalThis.crypto.subtle;
  const original = subtle[method].bind(subtle);
  t.mock.method(subtle, method, (...args) =>
    args[index]?.name === "ML-DSA-65" ? handler() : original(...args),
  );
}

test("a verifier without native ML-DSA authenticates both components of Go histories", async (t) => {
  const unsupported = () => {
    throw new DOMException("Unsupported algorithm", "NotSupportedError");
  };
  interceptMLDSA(t, "importKey", 2, unsupported);
  interceptMLDSA(t, "generateKey", 0, unsupported);
  const parse = (data) => sdk.parseWebTTYPublicKeyring(JSON.stringify(data));
  const ring = await parse(go);
  assert.equal(ring.fingerprint, "OFZeDI_LacvwcopiFQiHpoTf1BGd2IZZbLJy96Rtyv8");
  for (const [generation, field] of [
    [0, "proof"],
    [1, "authorization"],
  ]) {
    for (const offset of [0, 3308, -1]) {
      const altered = structuredClone(go);
      const entry = altered.history[generation];
      const signature = Buffer.from(entry[field], "base64url");
      signature[offset < 0 ? signature.length - 1 : offset] ^= 1;
      entry[field] = signature.toString("base64url");
      await assert.rejects(parse(altered));
    }
  }
  const endpoint = await sdk.generateWebTTYEndpointIdentity();
  assert.equal(endpoint.suite.id, 7);
  await assert.rejects(
    sdk.generateWebTTYEndpointIdentity({
      policy: { authentication: "required" },
    }),
    { name: "NotSupportedError" },
  );
});

test("native import errors never trigger a second verification", async (t) => {
  interceptMLDSA(t, "importKey", 2, () => {
    throw new DOMException("Invalid key", "DataError");
  });
  await assert.rejects(sdk.parseWebTTYPublicKeyring(JSON.stringify(go)), {
    name: "DataError",
  });
});

test("a negative native verification is final", async (t) => {
  interceptMLDSA(t, "verify", 0, () => false);
  await assert.rejects(sdk.parseWebTTYPublicKeyring(JSON.stringify(go)));
});

test("Go histories require proof of possession from all three independent signers", async () => {
  const fixture = require("./fixtures/three-signers-go.json");
  const parse = (data) => sdk.parseWebTTYPublicKeyring(JSON.stringify(data));
  const ring = await parse(fixture);
  assert.deepEqual(
    ring.history[0].signing.map((key) => key.algorithm),
    [2, 3, 1],
  );
  for (const field of ["proof", "secondary_proof", "tertiary_proof"]) {
    const data = structuredClone(fixture);
    const entry = data.history[0];
    const bytes = Buffer.from(entry[field], "base64url");
    bytes[bytes.length - 1] ^= 1;
    entry[field] = bytes.toString("base64url");
    await assert.rejects(parse(data));
    delete entry[field];
    await assert.rejects(parse(data));
  }
  const relabelled = structuredClone(fixture);
  relabelled.history[0].signing[1].algorithm = 1;
  await assert.rejects(parse(relabelled));
});

test("classical proofs preserve the curve and the digest across PKCS#8 and non-extractable handles", async () => {
  for (const [signature, width] of [
    ["ecdsa-p256-sha256", 32],
    ["ecdsa-p384-sha384", 48],
  ]) {
    for (const extractable of [true, false]) {
      const { publicKey, privateKey, keyId } =
        await sdk.generateWebTTYSigningIdentity({ signature, extractable });
      const transcript = {
        sessionId: "session",
        serverSigningKeyId: keyId,
        signatureSuites: [signature],
      };
      const server = await sdk.signWebTTYServerProofTranscript(
        privateKey,
        transcript,
      );
      assert.equal(server.transcriptHash.length, width);
      assert.deepEqual(
        server.transcriptHash,
        await sdk.hashWebTTYServerProofTranscript(transcript),
      );
      assert.equal(
        await sdk.verifyWebTTYServerProofTranscript(
          publicKey,
          transcript,
          server.signature,
        ),
        true,
      );
      assert.equal(
        await sdk.verifyWebTTYServerProofTranscript(
          publicKey,
          { ...transcript, sessionId: "other" },
          server.signature,
        ),
        false,
      );
      const client = await sdk.signWebTTYClientProofTranscript(
        privateKey,
        transcript,
      );
      assert.equal(client.transcriptHash.length, width);
      assert.deepEqual(
        client.transcriptHash,
        await sdk.hashWebTTYClientProofTranscript(transcript, signature),
      );
      assert.equal(
        await sdk.verifyWebTTYClientProofTranscript(
          publicKey,
          transcript,
          client.signature,
        ),
        true,
      );
      const wrongCurve = new Uint8Array(width === 32 ? 120 : 91);
      wrongCurve.set(publicKey.subarray(0, wrongCurve.length));
      await assert.rejects(
        sdk.verifyWebTTYClientProofTranscript(
          wrongCurve,
          transcript,
          client.signature,
        ),
      );
    }
  }
  await assert.rejects(
    sdk.generateWebTTYSigningIdentity({ signature: "ecdsa-p521-sha512" }),
  );
});

test("P-384 component reuse is refused before signing or accepting a keyring", async () => {
  const ring = structuredClone(require("./fixtures/three-signers-go.json"));
  const [hybrid, classical] = ring.history[0].signing;
  const composite = Buffer.from(hybrid.public, "base64url");
  const reused = Buffer.from(classical.public, "base64url");
  reused.set(composite.subarray(-97), reused.length - 97);
  classical.public = reused.toString("base64url");
  await assert.rejects(
    sdk.parseWebTTYPublicKeyring(JSON.stringify(ring)),
    /must be independent/,
  );
  const primary = await sdk.generateWebTTYCompositeSigningIdentity();
  const signing = await sdk.generateWebTTYSigningIdentity({
    signature: "ecdsa-p384-sha384",
  });
  signing.publicKey.set(
    primary.publicKey.subarray(-97),
    signing.publicKey.length - 97,
  );
  await assert.rejects(
    sdk.createWebTTYPublicKeyring("webtty", {
      signing: primary,
      secondarySigning: signing,
      encryption: [
        await sdk.generateWebTTYE2EIdentity(sdk.webTTYHybridKeyEnvelopeSuite),
      ],
      validFrom: new Date(),
      validUntil: new Date(Date.now() + 3600000),
    }),
    /must be independent/,
  );
  await assert.rejects(
    sdk.hashWebTTYClientProofTranscript({}, "unknown"),
    /Unsupported/,
  );
});
