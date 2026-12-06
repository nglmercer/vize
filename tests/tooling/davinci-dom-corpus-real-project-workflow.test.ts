import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import {
  corpusEvidenceLines,
  expectedDomOutputComparisons,
  expectedGitlinks,
  expectedOldErrorReasons,
  expectedOldErrorSkips,
  hydrateCorpus,
  parseCorpusEvidence,
  parseFixtureGitlinks,
  parseOldErrorReasons,
  validateCorpusEvidence,
  verdictFor,
} from "../../tools/support/compat/fixtures/davinci-dom-corpus-workflow.ts";
import { findStep, readCanonicalCorpusWorkflow } from "./support/real-project-matrix-workflow.ts";

const helperSource = readFileSync(
  "tools/support/compat/fixtures/davinci-dom-corpus-workflow.ts",
  "utf8",
);

test("real-project workflow carries a full-canonical L2 DOM corpus job", () => {
  const workflow = readCanonicalCorpusWorkflow();
  const job = workflow.jobs?.["davinci-dom-corpus"];
  const worker = workflow.jobs?.["canonical-observers"];
  assert.ok(job, "missing davinci-dom-corpus job");
  assert.ok(worker, "missing full canonical observers");
  const steps = job.steps ?? [];
  const workerSteps = worker.steps ?? [];

  assert.equal(job.name, "s2 dom corpus");
  assert.equal(job["runs-on"], "blacksmith-32vcpu-ubuntu-2404");
  assert.equal(job["timeout-minutes"], 120);
  assert.equal(
    job.env?.VIZE_DAVINCI_DOM_CORPUS_MODE,
    "${{ inputs.davinci_dom_corpus_mode || 'enforce' }}",
  );

  const checkout = steps.find((step) => step.uses?.startsWith("actions/checkout@"));
  assert.match(checkout?.uses ?? "", /de0fac2e4500dabe0009e67214ff5f5447ce83dd/);
  assert.deepEqual(checkout?.with, {
    "persist-credentials": false,
    ref: "${{ github.sha }}",
  });
  assert.ok(steps.some((step) => step.uses?.startsWith("dtolnay/rust-toolchain@")));
  assert.ok(!steps.some((step) => step.uses === "./.github/actions/setup-rust-script"));
  assert.ok(steps.some((step) => step.uses === "./.github/actions/setup-rust-sticky-cache"));

  const hydrate = findStep(workerSteps, "Select and hydrate full fixture corpus");
  assert.equal(
    hydrate.run?.trim(),
    "set -o pipefail\nnode tools/support/compat/fixtures/davinci-dom-corpus-workflow.ts hydrate 2>&1 | tee real-project-davinci-dom-corpus/initial-hydration.log\nnode tools/support/compat/github/canonical-corpus-observer.mjs rehydrate",
  );
  for (const pattern of [
    /readPinnedFixtures/,
    /expectedGitlinks = 149/,
    /artifactDir = "real-project-davinci-dom-corpus"/,
    /selected-gitlinks\.txt/,
    /fixture-fetch\.ts/,
    /"--jobs",\s+"32"/,
    /directStatusEvidence/,
  ]) {
    assert.match(helperSource, pattern);
  }

  const corpus = findStep(workerSteps, "Run L2 DOM differential corpus");
  assert.equal(corpus.id, "davinci_dom_corpus");
  assert.equal(corpus["continue-on-error"], true);
  assert.equal(corpus.run, "node tools/support/compat/fixtures/davinci-dom-corpus-workflow.ts run");
  assert.match(helperSource, /VIZE_DAVINCI_DIFFERENTIAL_CORPUS: corpusRoot/);
  assert.match(helperSource, /"cargo"/);
  assert.match(helperSource, /"test",\s+"-p",\s+"vize_l1_to_l2"/);
  assert.match(helperSource, /"legacy-differential"/);
  assert.match(helperSource, /"davinci_dom_corpus"/);
  assert.match(helperSource, /dom-corpus\.log/);

  const finalize = findStep(steps, "Finalize L2 DOM corpus evidence");
  assert.equal(finalize.if, "${{ always() }}");
  assert.deepEqual(finalize.env, {
    VIZE_DAVINCI_DOM_CORPUS_OUTCOME: "${{ steps.canonical_verification.outcome }}",
  });
  assert.equal(
    finalize.run,
    "node tools/support/compat/fixtures/davinci-dom-corpus-workflow.ts finalize-and-dehydrate",
  );
  assert.match(helperSource, /"record-only"/);
  assert.match(helperSource, /expectedDomOutputComparisons = 150/);
  assert.match(helperSource, /expectedOldErrorSkips = 13/);
  assert.match(helperSource, /patch_fact_entries/);
  assert.match(helperSource, /corpus log proves no patch-fact materialization/);
  assert.match(helperSource, /InvalidEndTag: 15/);
  assert.match(helperSource, /VSlotDuplicateSlotNames: 1/);
  assert.match(helperSource, /corpus old-lane skip allowlist drift/);
  assert.match(helperSource, /summary\.json/);
  assert.match(helperSource, /davinci-differential corpus scope/);
  assert.match(helperSource, /davinci DOM corpus sweep/);
  assert.match(helperSource, /davinci DOM corpus old-lane error reasons/);
  assert.match(helperSource, /Davinci L2 DOM corpus failed/);
  assert.match(helperSource, /function finalizeAndDehydrateCorpus/);
  assert.match(helperSource, /function dehydrateCorpus/);
  assert.match(helperSource, /selected-gitlinks\.txt/);
  assert.match(helperSource, /rmSync\(join\(root, fixturePath\)/);

  const upload = findStep(steps, "Upload L2 DOM corpus evidence");
  assert.equal(upload.if, "${{ always() }}");
  assert.equal(upload.uses, "actions/upload-artifact@043fb46d1a93c77aae656e7c1c64a875d1fc6a0a");
  assert.deepEqual(upload.with, {
    name: "real-project-davinci-dom-corpus",
    overwrite: true,
    path: "real-project-davinci-dom-corpus",
    "if-no-files-found": "error",
    "retention-days": 30,
  });
});

test("L2 DOM corpus workflow helper extracts canonical evidence", () => {
  assert.deepEqual(
    parseFixtureGitlinks(
      [
        "100644 0123456789012345678901234567890123456789 0\tignored.txt",
        "160000 b6011381bc34a6b85ad669363513cb1a2eea6438 0\ttests/_fixtures/_git/airi",
        "160000 3ee62adffdcdfa4a37b2ed4e9c30636655d5fcd1 0\ttests/_fixtures/_git/create-vue",
      ].join("\n"),
    ),
    ["tests/_fixtures/_git/airi", "tests/_fixtures/_git/create-vue"],
  );
  assert.deepEqual(
    corpusEvidenceLines("\u001B[32mdavinci DOM corpus sweep: compared=1\u001B[0m\nx"),
    ["\u001B[32mdavinci DOM corpus sweep: compared=1\u001B[0m"],
  );
  assert.equal(verdictFor("failure", "record-only"), "success");
  assert.equal(verdictFor("cancelled", "record-only"), "cancelled");
  assert.equal(expectedGitlinks, 149);
  assert.equal(expectedDomOutputComparisons, 150);
  assert.equal(expectedOldErrorSkips, 13);
  assert.deepEqual(expectedOldErrorReasons, {
    InvalidEndTag: 15,
    MissingEndTag: 8,
    MissingWhitespaceBetweenAttributes: 4,
    VIfSameKey: 4,
    VSlotDuplicateSlotNames: 1,
  });
});

test("L2 DOM corpus workflow extracts old-lane skip reasons from corpus logs", () => {
  const log = [
    "davinci-differential corpus scope: root=tests/_fixtures/_git scope=canonical closure_evidence=true submodules=149",
    "davinci DOM corpus sweep: files=3 unreadable=0 parsed=3 templates=3 compared=1 patch_fact_entries=1 old_error_skips=2 s2_refusals=0 divergences=0",
    "corpus old-lane error skips (2):",
    '/repo/tests/_fixtures/_git/a.vue: 2 old-lane blocking errors: [CompilerError { code: InvalidEndTag, message: "Invalid end tag.", loc: None }, CompilerError { code: MissingEndTag, message: "Element is missing end tag.", loc: None }]',
    '/repo/tests/_fixtures/_git/b.vue: 1 old-lane blocking errors: [CompilerError { code: DuplicateAttribute, message: "Duplicate attribute.", loc: None }]',
    "",
    "corpus L2 refusals (0) by reason {}:",
  ].join("\n");

  assert.deepEqual(parseOldErrorReasons(log), {
    DuplicateAttribute: 1,
    InvalidEndTag: 1,
    MissingEndTag: 1,
  });
  assert.deepEqual(parseCorpusEvidence(log).oldErrorReasons, {
    DuplicateAttribute: 1,
    InvalidEndTag: 1,
    MissingEndTag: 1,
  });
});

test("L2 DOM corpus workflow prefers explicit old-lane reason counts", () => {
  const log = [
    "davinci DOM corpus sweep: files=3 unreadable=0 parsed=3 templates=3 compared=1 patch_fact_entries=1 old_error_skips=2 s2_refusals=0 divergences=0",
    'davinci DOM corpus old-lane error reasons: {"InvalidEndTag": 2, "VIfSameKey": 1}',
  ].join("\n");

  assert.deepEqual(parseOldErrorReasons(log), {
    InvalidEndTag: 2,
    VIfSameKey: 1,
  });
  assert.deepEqual(parseCorpusEvidence(log).oldErrorReasons, {
    InvalidEndTag: 2,
    VIfSameKey: 1,
  });
});

test("L2 DOM corpus workflow fixture constant matches the pinned manifests", () => {
  const registry = JSON.parse(
    readFileSync("tests/_fixtures/vue-ecosystem-fixtures.json", "utf8"),
  ) as { projects: Array<{ fixturePath: string }> };
  const benchmark = JSON.parse(
    readFileSync("tests/_fixtures/vue-benchmarks-upstream.json", "utf8"),
  ) as {
    fixturePath: string;
  };
  const paths = new Set(registry.projects.map((project) => project.fixturePath));
  paths.add(benchmark.fixturePath);

  assert.equal(paths.size, expectedGitlinks);
});

test("L2 DOM corpus hydrate uses manifest fixture-fetch and records direct pin status", () => {
  const artifact = mkdtempSync(join(tmpdir(), "vize-dom-corpus-"));
  const calls: [string, readonly string[]][] = [];
  const revisions = new Map(
    (
      JSON.parse(readFileSync("tests/_fixtures/vue-ecosystem-fixtures.json", "utf8")) as {
        projects: Array<{ fixturePath: string; revision: string }>;
      }
    ).projects.map((project) => [project.fixturePath, project.revision]),
  );
  const benchmark = JSON.parse(
    readFileSync("tests/_fixtures/vue-benchmarks-upstream.json", "utf8"),
  ) as {
    fixturePath: string;
    revision: string;
  };
  revisions.set(benchmark.fixturePath, benchmark.revision);
  const runCommand = (command: string, args: readonly string[]) => {
    calls.push([command, args]);
    if (command === "git" && args[0] === "-C") {
      return `${revisions.get(args[1]!) ?? "0".repeat(40)}\n`;
    }
    if (command === "node" && args[0] === "tools/support/compat/fixtures/fixture-fetch.ts") {
      return "";
    }
    throw new Error(`unexpected command: ${command} ${args.join(" ")}`);
  };
  try {
    assert.equal(hydrateCorpus({ artifact, runCommand }), 0);
    const fetch = calls.find(([command]) => command === "node");
    assert.ok(fetch);
    assert.deepEqual(fetch[1].slice(0, 5), [
      "tools/support/compat/fixtures/fixture-fetch.ts",
      "fetch",
      "--jobs",
      "32",
      "--fixtures",
    ]);
    assert.equal(fetch[1][5]?.split(",").length, expectedGitlinks);
    assert.equal(
      readFileSync(join(artifact, "selected-gitlinks.txt"), "utf8").split(/\r?\n/).filter(Boolean)
        .length,
      expectedGitlinks,
    );
    const status = readFileSync(join(artifact, "submodule-status.txt"), "utf8")
      .split(/\r?\n/)
      .filter(Boolean);
    assert.equal(status.length, expectedGitlinks);
    assert.ok(status.every((line) => line.startsWith(" ")));
  } finally {
    rmSync(artifact, { recursive: true, force: true });
  }
});

test("L2 DOM corpus workflow validates closure evidence artifacts", () => {
  const artifact = mkdtempSync(join(tmpdir(), "vize-dom-corpus-"));
  try {
    writeFileSync(
      join(artifact, "selected-gitlinks.txt"),
      Array.from({ length: 149 }, (_, index) => `tests/_fixtures/_git/project-${index}`)
        .join("\n")
        .concat("\n"),
    );
    writeFileSync(
      join(artifact, "submodule-status.txt"),
      Array.from(
        { length: 149 },
        (_, index) =>
          ` 0123456789abcdef0123456789abcdef01234567 tests/_fixtures/_git/project-${index}`,
      )
        .join("\n")
        .concat("\n"),
    );
    writeFileSync(
      join(artifact, "dom-corpus.log"),
      [
        "\u001B[32mdavinci-differential corpus scope: root=tests/_fixtures/_git scope=canonical closure_evidence=true submodules=149\u001B[0m",
        "davinci DOM corpus sweep: files=37448 unreadable=0 parsed=37448 templates=35000 compared=34984 patch_fact_entries=44912 old_error_skips=13 s2_refusals=0 divergences=0",
        'davinci DOM corpus old-lane error reasons: {"InvalidEndTag":15,"MissingEndTag":8,"MissingWhitespaceBetweenAttributes":4,"VIfSameKey":4,"VSlotDuplicateSlotNames":1}',
      ].join("\n"),
    );

    const validation = validateCorpusEvidence(artifact);
    assert.deepEqual(validation.failures, []);
    assert.equal(validation.manifestDomOutputComparisons, 150);
    assert.equal(validation.selectedGitlinks, 149);
    assert.equal(validation.submoduleStatusRows, 149);
    assert.deepEqual(parseCorpusEvidence(readFileSync(join(artifact, "dom-corpus.log"), "utf8")), {
      canonicalScope: true,
      closureEvidence: true,
      submodules: 149,
      files: 37448,
      unreadable: 0,
      parsed: 37448,
      templates: 35000,
      compared: 34984,
      patchFactEntries: 44912,
      oldErrorSkips: 13,
      oldErrorReasons: expectedOldErrorReasons,
      s2Refusals: 0,
      divergences: 0,
    });
  } finally {
    rmSync(artifact, { recursive: true, force: true });
  }
});

test("L2 DOM corpus workflow rejects stale or dirty evidence artifacts", () => {
  const artifact = mkdtempSync(join(tmpdir(), "vize-dom-corpus-"));
  try {
    writeFileSync(
      join(artifact, "selected-gitlinks.txt"),
      Array.from({ length: 142 }, (_, index) => `tests/_fixtures/_git/project-${index}`)
        .join("\n")
        .concat("\n"),
    );
    writeFileSync(join(artifact, "submodule-status.txt"), "");
    writeFileSync(
      join(artifact, "dom-corpus.log"),
      [
        "davinci-differential corpus scope: root=/tmp/tests/_fixtures/_git scope=smoke closure_evidence=false",
        "davinci DOM corpus sweep: files=1 unreadable=3 parsed=1 templates=1 compared=0 old_error_skips=2 s2_refusals=1 divergences=1",
        "corpus old-lane error skips (2):",
        '/repo/tests/_fixtures/_git/a.vue: 1 old-lane blocking errors: [CompilerError { code: InvalidEndTag, message: "Invalid end tag.", loc: None }]',
        '/repo/tests/_fixtures/_git/b.vue: 1 old-lane blocking errors: [CompilerError { code: VIfSameKey, message: "v-if/v-else-if branches must use unique keys.", loc: None }]',
        "",
        "corpus L2 refusals (1) by reason {}:",
      ].join("\n"),
    );

    assert.deepEqual(validateCorpusEvidence(artifact).failures, [
      "selected gitlinks 142 != 149",
      "submodule status rows 0 != 149",
      "corpus log is missing canonical closure evidence",
      "corpus log submodules 0 != 149",
      "corpus log proves no DOM-output comparisons",
      "corpus log proves no patch-fact materialization",
      "corpus log unreadable inputs: unreadable=3",
      "corpus old-lane skip allowlist drift: old_error_skips=2/13 reasons=InvalidEndTag=1,VIfSameKey=1 expected_reasons=InvalidEndTag=15,MissingEndTag=8,MissingWhitespaceBetweenAttributes=4,VIfSameKey=4,VSlotDuplicateSlotNames=1",
      "corpus log is not clean: s2_refusals=1 divergences=1",
    ]);
  } finally {
    rmSync(artifact, { recursive: true, force: true });
  }
});
