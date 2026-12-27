// See LICENSE file in the project root for license information.

import {
  createWebTTYPublicKeyring,
  generateWebTTYEndpointIdentity,
  parseWebTTYPublicKeyring,
  WebTTY,
} from "@rstreamlabs/webtty";

const field = (id) => document.getElementById(id);
const status = (message) => (field("status").textContent = message);

async function enroll() {
  const { signing, encryption, suite } = await generateWebTTYEndpointIdentity({
    policy: { keyExchange: "required" },
  });
  const exported = await createWebTTYPublicKeyring("webtty", {
    signing,
    encryption: [encryption],
    validFrom: new Date(Date.now() - 10000),
    validUntil: new Date(Date.now() + 3600000),
  });
  encryption.privateKey.fill(0);
  const identity = await parseWebTTYPublicKeyring(exported);
  field("signing").textContent = suite.hybridAuthentication
    ? "ML-DSA-65 + ECDSA P-384"
    : suite.signature === "ecdsa-p384-sha384"
      ? "ECDSA P-384"
      : "ECDSA P-256";
  field("browser").textContent = identity.fingerprint;
  field("save").onclick = () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([exported], { type: "application/json" }),
    );
    link.download = "browser.pub.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  field("save").disabled = false;
  return { identity, signing: [signing], includeClient: true };
}

async function run(browser) {
  const file = field("file").files[0];
  const pin = field("pin").value.trim();
  const authentication = field("required").checked ? "required" : "preferred";
  if (!file || file.size > 4 * 1024 * 1024 || !pin)
    throw new Error(
      "Provide the server public history and its trusted fingerprint.",
    );
  const server = await parseWebTTYPublicKeyring(await file.text());
  if (server.fingerprint !== pin)
    throw new Error("Server fingerprint mismatch.");
  const output = [];
  const lifetime = new AbortController();
  return new Promise((resolve, reject) => {
    const terminal = new WebTTY(
      {
        url: "ws://127.0.0.1:8080",
        clientPrincipalId: browser.identity.id,
        keyrings: { ...browser, server },
        cryptoPolicy: { keyExchange: "required", authentication },
      },
      {
        cmdArgs: ["/bin/sh", "-c", "sleep 2; printf ok"],
        allocateTty: false,
        interactive: false,
      },
      {
        onConnect() {
          const suite = terminal.cryptoSuite;
          if (!suite?.hybridKeyExchange) {
            reject(new Error("Missing verified X-Wing session."));
            terminal.disconnect();
            return;
          }
          const result = document.createElement("li");
          const proof = suite.hybridAuthentication
            ? "Hybrid authentication (ML-DSA-65 + ECDSA P-384)"
            : suite.signature === "ecdsa-p384-sha384"
              ? "Classical authentication (ECDSA P-384)"
              : "Classical authentication (ECDSA P-256)";
          result.textContent =
            "Verified server " +
            server.id +
            " · X-Wing · " +
            proof +
            " · AES-256-GCM";
          field("results").prepend(result);
        },
        onStdout(chunk) {
          output.push(new TextDecoder().decode(chunk));
        },
        onComplete(code) {
          if (code === 0 && output.join("") === "ok") resolve();
          else reject(new Error("Test command failed."));
        },
        onError(message) {
          reject(new Error(String(message)));
        },
      },
    );
    const timeout = setTimeout(() => {
      reject(new Error("Session timed out."));
      terminal.disconnect();
    }, 15000);
    lifetime.signal.addEventListener("abort", () => clearTimeout(timeout));
    terminal.connect();
  }).finally(() => lifetime.abort());
}

enroll()
  .then((browser) => {
    const button = field("connect");
    status("Ready for server enrollment.");
    button.disabled = false;
    button.onclick = async () => {
      button.disabled = true;
      status("Verifying the session…");
      try {
        await run(browser);
        status("Command completed.");
      } catch (error) {
        status(error.message);
      } finally {
        button.disabled = false;
      }
    };
  })
  .catch((error) => status(error.message));
