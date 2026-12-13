// See LICENSE file in the project root for license information.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { mkdtempSync } from "node:fs";
import { rmSync } from "node:fs";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resolve } from "node:path";
import test from "node:test";

function plan(t, output, status = 0) {
  const cwd = mkdtempSync(join(tmpdir(), "rstream-release-files-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(join(cwd, "packages/webtty"), { recursive: true });
  writeFileSync(
    join(cwd, "packages/webtty/package.json"),
    JSON.stringify({ name: "@rstreamlabs/webtty", version: "1.12.3" }),
  );
  writeFileSync(join(cwd, "git"), "#!/bin/sh\necho abc\n", { mode: 0o755 });
  writeFileSync(
    join(cwd, "npm"),
    `#!/bin/sh
case "$1" in
  view) echo '"1.12.3"' ;;
  diff) printf '%s\\n' "$DIFF"; exit "$STATUS" ;;
  *) exit 2 ;;
esac
`,
    { mode: 0o755 },
  );
  return spawnSync(
    "bash",
    [
      resolve(".github/scripts/plan-npm-release.sh"),
      "plan.json",
      "--check-files",
    ],
    {
      cwd,
      env: {
        ...process.env,
        PATH: cwd + ":" + process.env.PATH,
        DIFF: output,
        STATUS: String(status),
      },
      encoding: "utf8",
    },
  );
}

test("a new example README needs a release even when the SDK build is unchanged", (t) => {
  const path = "examples/remote-command/README.md";
  const result = plan(t, "package.json\n" + path);
  assert.equal(result.status, 1);
  assert.ok(result.stderr.includes("@rstreamlabs/webtty@1.12.3"));
  assert.ok(result.stderr.includes(path));
});

test("published file checks propagate npm diff failures", (t) => {
  assert.equal(plan(t, "", 42).status, 42);
});

test("a package with only contributor metadata changes can reuse published files", (t) => {
  assert.equal(plan(t, "package.json").status, 0);
});
