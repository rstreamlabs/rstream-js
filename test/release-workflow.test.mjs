import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const candidateWorkflow = fs.readFileSync(
  ".github/workflows/release.yml",
  "utf8",
);

test("release workflow creates a candidate without publishing", () => {
  assert.match(candidateWorkflow, /Pack immutable candidate/);
  assert.match(
    candidateWorkflow,
    /npm-release-candidate-\$\{\{ github\.sha \}\}/,
  );
  assert.doesNotMatch(candidateWorkflow, /publish: npm run ci:release/);
  assert.equal(candidateWorkflow.match(/id-token: write/g)?.length, 1);
});

test("promotion requires approval and publishes exact archives", () => {
  assert.match(candidateWorkflow, /environment: stable-release/);
  assert.match(candidateWorkflow, /publish-npm-release\.sh candidate/);
  assert.match(candidateWorkflow, /id-token: write/);
  assert.match(candidateWorkflow, /needs:\n\s+- candidate\n\s+- publish/);
});

test("delegated release runs require a manual dispatch from main by the same actor", () => {
  for (const job of ["version", "candidate"]) {
    const condition = candidateWorkflow
      .split("\n  " + job + ":")[1]
      .split("runs-on:")[0];
    assert.match(condition, /github\.event_name == 'workflow_dispatch'/);
    assert.match(condition, /github\.ref == 'refs\/heads\/main'/);
    assert.match(condition, /github\.actor == vars\.RELEASE_DISPATCH_ACTOR/);
    assert.match(condition, /github\.triggering_actor == github\.actor/);
  }
});

test("packing waits for the version pull request to consume all changesets", () => {
  const version = candidateWorkflow
    .split("\n  version:")[1]
    .split("\n  candidate:")[0];
  const candidate = candidateWorkflow
    .split("\n  candidate:")[1]
    .split("\n  approve:")[0];
  assert.match(version, /id: changesets\s+uses: changesets\/action@/);
  assert.match(
    version,
    /has-changesets: \$\{\{ steps\.changesets\.outputs\.has-changesets \}\}/,
  );
  assert.match(
    candidate,
    /needs: version\s+if: >-\s+needs\.version\.outputs\.has-changesets == 'false' &&/,
  );
});
