import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { artifactRoot, sha256 } from "./canonical-corpus-identity.mjs";

// The v1 canonical artifact schema intentionally freezes the historical filenames
// `selected-gitlinks.txt` and `submodule-status.txt` plus the identity keys
// `gitlinks`, `gitlinksSha256`, and `modulesSha256`. Their current contents are
// manifest pins and direct-checkout HEAD evidence; renaming them would break
// archived observer evidence without changing the trust boundary.
export function forcedCheckoutArgs(gitlinks) {
  return [
    "tools/support/compat/fixtures/fixture-fetch.ts",
    "fetch",
    "--jobs",
    "32",
    "--force",
    "--fixtures",
    gitlinks.map((row) => row.path).join(","),
  ];
}

function directStatusEvidence(cwd, gitlinks) {
  const lines = [];
  let failed = 0;
  for (const row of gitlinks) {
    const result = spawnSync("git", ["-C", row.path, "rev-parse", "HEAD"], {
      cwd,
      encoding: "utf8",
    });
    const head = result.status === 0 ? result.stdout.trim() : "";
    if (!/^[0-9a-f]{40}$/.test(head)) {
      failed += 1;
      lines.push(`-${row.sha} ${row.path}`);
    } else {
      if (head !== row.sha) failed += 1;
      lines.push(`${head === row.sha ? " " : "+"}${head} ${row.path}`);
    }
  }
  return { text: `${lines.join("\n")}\n`, failed };
}

export function recoverFixtureCheckout(cwd, plan, execute = spawnSync) {
  const directory = join(cwd, artifactRoot);
  mkdirSync(directory, { recursive: true });
  assert.deepEqual(
    readFileSync(join(directory, "selected-gitlinks.txt"), "utf8").trim().split("\n"),
    plan.gitlinks.map((row) => row.path),
    "Hydration selection differs from committed fixture manifests",
  );
  const args = forcedCheckoutArgs(plan.gitlinks);
  const result = execute("node", args, { cwd, maxBuffer: 64 * 1024 * 1024 });
  const stdout = result.stdout || Buffer.alloc(0);
  const stderr = result.stderr || Buffer.alloc(0);
  writeFileSync(join(directory, "hydration-stdout.log"), stdout);
  writeFileSync(join(directory, "hydration-stderr.log"), stderr);
  process.stdout.write(stdout);
  process.stderr.write(stderr);
  const receipt = {
    schema: "vize.canonical-corpus-hydration",
    version: 1,
    sha: plan.sha,
    tree: plan.tree,
    gitlinksSha256: plan.gitlinksSha256,
    args,
    status: result.status,
    signal: result.signal,
    error: result.error?.message,
    stdoutSha256: sha256(stdout),
    stderrSha256: sha256(stderr),
  };
  const writeReceipt = () =>
    writeFileSync(join(directory, "hydration.json"), `${JSON.stringify(receipt)}\n`);
  writeReceipt();
  assert(
    !result.error && !result.signal && result.status === 0,
    "Forced canonical checkout failed; raw Git diagnostics are retained",
  );

  const statusEvidence = directStatusEvidence(cwd, plan.gitlinks);
  const statusStderr = "";
  writeFileSync(join(directory, "hydration-status-stderr.log"), statusStderr);
  writeFileSync(join(directory, "submodule-status.txt"), statusEvidence.text);
  Object.assign(receipt, {
    statusStatus: statusEvidence.failed === 0 ? 0 : 1,
    statusSignal: null,
    statusError: undefined,
    statusStderrSha256: sha256(statusStderr),
  });
  writeReceipt();
  assert(
    statusEvidence.failed === 0,
    "Cannot observe hydrated fixture checkouts at their manifest pins",
  );
}

export function validateHydration(directory, identity) {
  const receipt = JSON.parse(readFileSync(join(directory, "hydration.json"), "utf8"));
  assert.equal(receipt.schema, "vize.canonical-corpus-hydration", "Foreign hydration receipt");
  assert.equal(receipt.version, 1, "Unknown hydration receipt version");
  for (const key of ["sha", "tree", "gitlinksSha256"])
    assert.equal(receipt[key], identity[key], `Hydration ${key} changed`);
  assert.deepEqual(
    receipt.args,
    forcedCheckoutArgs(identity.gitlinks),
    "Hydration omitted pinned worktrees",
  );
  assert.equal(receipt.status, 0, "Forced canonical checkout did not succeed");
  assert(!receipt.signal && !receipt.error, "Forced canonical checkout was interrupted");
  assert.equal(receipt.statusStatus, 0, "Hydrated inventory did not succeed");
  assert(!receipt.statusSignal && !receipt.statusError, "Hydrated inventory was interrupted");
  assert.equal(
    sha256(readFileSync(join(directory, "hydration-status-stderr.log"))),
    receipt.statusStderrSha256,
    "Hydrated inventory diagnostics were replaced",
  );
  for (const stream of ["stdout", "stderr"])
    assert.equal(
      sha256(readFileSync(join(directory, `hydration-${stream}.log`))),
      receipt[`${stream}Sha256`],
      "Hydration diagnostics were replaced",
    );
  return sha256(readFileSync(join(directory, "hydration.json")));
}
