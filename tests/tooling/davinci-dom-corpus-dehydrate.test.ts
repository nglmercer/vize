import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { dehydrateCorpus } from "../../tools/support/compat/fixtures/davinci-dom-corpus-workflow.ts";

test("L2 DOM corpus dehydrate removes selected direct fixture checkouts", () => {
  const directory = mkdtempSync(join(tmpdir(), "vize-dom-corpus-"));
  const artifact = join(directory, "artifact");
  const root = join(directory, "root");
  try {
    mkdirSync(artifact, { recursive: true });
    for (const fixture of ["element", "primevue"]) {
      mkdirSync(join(root, "tests/_fixtures/_git", fixture), { recursive: true });
      writeFileSync(join(root, "tests/_fixtures/_git", fixture, "fixture.vue"), "");
    }
    writeFileSync(
      join(artifact, "selected-gitlinks.txt"),
      "tests/_fixtures/_git/element\ntests/_fixtures/_git/primevue\n",
    );
    assert.equal(dehydrateCorpus({ artifact, root }), 0);
    assert.equal(existsSync(join(root, "tests/_fixtures/_git/element")), false);
    assert.equal(existsSync(join(root, "tests/_fixtures/_git/primevue")), false);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
