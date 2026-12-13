// See LICENSE file in the project root for license information.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { posix } from "node:path";
import test from "node:test";

test("WebTTY examples include setup files and resolve local links in the npm archive", () => {
  const directory = "packages/webtty";
  const [archive] = JSON.parse(
    execFileSync(
      "npm",
      ["pack", "./" + directory, "--ignore-scripts", "--dry-run", "--json"],
      { encoding: "utf8" },
    ),
  );
  const files = new Set(archive.files.map((file) => file.path));
  for (const example of ["filesystem-sidecar", "remote-command"]) {
    const base = `examples/${example}`;
    for (const name of [
      "README.md",
      ".env.local.example",
      "package.json",
      "src/main.ts",
    ]) {
      assert.ok(files.has(`${base}/${name}`), `Missing ${base}/${name}`);
    }
    const instructions = readFileSync(`${directory}/${base}/README.md`, "utf8");
    for (const [, target] of instructions.matchAll(/\]\((\.\.?\/[^)#\s]+)/g)) {
      assert.ok(
        files.has(posix.join(base, target)),
        `Missing ${target} from ${base}`,
      );
    }
  }
});
