import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

import {
  assertHydratedGitlinkFixtures,
  fixtureHydrationFailures,
} from "../../tools/support/compat/davinci/lib/corpus-hydration.ts";

function git(cwd: string, args: string[]): string {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, LANG: "C", LC_ALL: "C" },
  }).trim();
}

function createRepository(directory: string, marker: string): string {
  fs.mkdirSync(directory, { recursive: true });
  git(directory, ["init", "-q"]);
  git(directory, ["config", "user.name", "Fixture"]);
  git(directory, ["config", "user.email", "fixture@example.com"]);
  fs.writeFileSync(path.join(directory, "README.md"), `${marker}\n`);
  git(directory, ["add", "README.md"]);
  git(directory, ["commit", "-qm", `fixture ${marker}`]);
  return git(directory, ["rev-parse", "HEAD"]);
}

function writeManifests(
  root: string,
  pins: ReadonlyArray<{ path: string; repository: string; revision: string }>,
): void {
  fs.mkdirSync(path.join(root, "tests/_fixtures"), { recursive: true });
  fs.writeFileSync(
    path.join(root, "tests/_fixtures/vue-ecosystem-fixtures.json"),
    JSON.stringify({
      projects: pins.map((pin, index) => ({
        id: `fixture-${index}`,
        fixturePath: pin.path,
        repository: pin.repository,
        revision: pin.revision,
      })),
    }),
  );
  fs.writeFileSync(
    path.join(root, "tests/_fixtures/vue-benchmarks-upstream.json"),
    JSON.stringify({
      fixturePath: pins[0]?.path,
      repository: pins[0]?.repository,
      revision: pins[0]?.revision,
    }),
  );
}

test("corpus hydration preflight catches missing, empty, and wrong fixture gitlinks", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vize-corpus-hydration-"));
  try {
    git(root, ["init", "-q"]);
    const okRevision = createRepository(path.join(root, "fixtures", "ok"), "ok");
    const wrongActualRevision = createRepository(path.join(root, "fixtures", "wrong"), "wrong");
    const wrongExpectedRevision = createRepository(path.join(root, "expected-wrong"), "expected");
    fs.mkdirSync(path.join(root, "fixtures", "empty"), { recursive: true });

    writeManifests(root, [
      { path: "fixtures/ok", repository: path.join(root, "fixtures", "ok"), revision: okRevision },
      { path: "fixtures/missing", repository: "unused", revision: okRevision },
      { path: "fixtures/empty", repository: "unused", revision: okRevision },
      {
        path: "fixtures/wrong",
        repository: path.join(root, "fixtures", "wrong"),
        revision: wrongExpectedRevision,
      },
    ]);

    assert.notEqual(wrongActualRevision, wrongExpectedRevision);
    assert.deepEqual(fixtureHydrationFailures(root, ["fixtures/ok"]), []);

    const failures = fixtureHydrationFailures(root, [
      "fixtures/ok",
      "fixtures/missing",
      "fixtures/empty",
      "fixtures/wrong",
      "fixtures/not-pinned",
      "../escape",
      "/absolute",
    ]).map((line) => line.replaceAll(/[0-9a-f]{40}/g, "<sha>"));

    assert.deepEqual(failures, [
      "../escape: not a safe relative fixture path",
      "/absolute: not a safe relative fixture path",
      "fixtures/empty: not hydrated (expected <sha>)",
      "fixtures/missing: not hydrated (expected <sha>)",
      "fixtures/not-pinned: not a pinned fixture",
      "fixtures/wrong: checked out <sha>, expected <sha>",
    ]);

    assert.throws(
      () => assertHydratedGitlinkFixtures(["fixtures/missing"], root),
      (error) => {
        assert(error instanceof Error);
        assert.match(error.message, /corpus fixture hydration preflight failed:/);
        assert.match(
          error.message,
          /fixture-fetch\.ts fetch --jobs 4 --fixtures fixtures\/missing/,
        );
        return true;
      },
    );
    assert.throws(
      () =>
        assertHydratedGitlinkFixtures(
          ["fixtures/missing", "../escape", "/absolute", "fixtures/not-pinned"],
          root,
        ),
      (error) => {
        assert(error instanceof Error);
        assert.match(
          error.message,
          /fixture-fetch\.ts fetch --jobs 4 --fixtures fixtures\/missing/,
        );
        assert.doesNotMatch(error.message, /fixture-fetch[^\n]*\.\.\/escape/);
        assert.doesNotMatch(error.message, /fixture-fetch[^\n]*\/absolute/);
        assert.doesNotMatch(error.message, /git submodule update[^\n]*fixtures\/not-gitlink/);
        return true;
      },
    );
    assert.throws(
      () => assertHydratedGitlinkFixtures(["fixtures/not-pinned"], root),
      (error) => {
        assert(error instanceof Error);
        assert.doesNotMatch(error.message, /\nRun:\n/);
        return true;
      },
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
