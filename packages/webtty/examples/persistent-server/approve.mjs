// See LICENSE file in the project root for license information.

import { readFile } from "node:fs/promises";
import {
  activeWebTTYKeyGeneration,
  parseWebTTYPublicKeyring,
} from "@rstreamlabs/webtty";

const args = process.argv.slice(2);
if (args.length !== 4)
  throw new Error(
    "Provide two public files, each followed by its browser fingerprint.",
  );

async function approve(path, fingerprint) {
  const json = await readFile(path, "utf8");
  const ring = await parseWebTTYPublicKeyring(json);
  if (ring.usage !== "webtty" || fingerprint !== ring.fingerprint)
    throw new Error("Browser identity mismatch.");
  const generation = activeWebTTYKeyGeneration(ring);
  if (generation.signing.length !== 1)
    throw new Error("Expected one browser signing key.");
  return {
    keyring: JSON.parse(json),
    authentication:
      generation.signing[0].algorithm === 2 ? "required" : "disabled",
  };
}

const first = await approve(args[0], args[1]);
const second = await approve(args[2], args[3]);
if (first.keyring.id === second.keyring.id)
  throw new Error("Use two distinct browser identities.");
console.log(JSON.stringify([first, second]));
