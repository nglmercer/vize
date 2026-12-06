import { readAutomationPrograms } from "./support/automation-source.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { packageScripts } from "./support/package-task-source.ts";
import { openVueApp } from "../_helpers/ui-library-apps.ts";
import { OPENVUE_SOURCE } from "../_helpers/openvue-source.ts";
import { planAppE2eRows } from "../../tools/support/compat/github/app-e2e-plan.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const fixturePath = "tests/_fixtures/_git/openvue";

test("OpenVue source, license, globs, and App E2E selectors stay pinned together", () => {
  assert.deepEqual(OPENVUE_SOURCE, {
    schema: "vize.realWorldFixtureSource",
    version: 1,
    id: "openvue",
    repository: "https://github.com/openvi-foundation/openvue",
    release: "1.0.0",
    revision: "116be30dbadb1b03a26ce080aa1aae2ba70e8972",
    discussion: "https://github.com/ubugeeei-prod/vize/discussions/8552",
    license: {
      spdx: "MIT",
      path: "LICENSE.md",
      gitBlob: "4c4480ef4e5e7ad1a8810a23059d1537211772a2",
    },
    verifiedVueFiles: {
      "packages/primevue/src/**/*.vue": 281,
      "packages/icons/src/**/*.vue": 48,
      "packages/forms/src/**/*.vue": 4,
      "apps/showcase/**/*.vue": 1712,
      "apps/volt/**/*.vue": 628,
    },
  });
  const registry = JSON.parse(
    fs.readFileSync(path.join(root, "tests/_fixtures/vue-ecosystem-fixtures.json"), "utf8"),
  ) as { projects: Array<{ fixturePath: string; repository: string; revision: string }> };
  const pinned = registry.projects.find((project) => project.fixturePath === fixturePath);
  assert.equal(pinned?.repository, OPENVUE_SOURCE.repository);
  assert.equal(pinned?.revision, OPENVUE_SOURCE.revision);
  assert.deepEqual(openVueApp.check?.patterns, Object.keys(OPENVUE_SOURCE.verifiedVueFiles));
  assert.deepEqual(openVueApp.lint?.patterns, Object.keys(OPENVUE_SOURCE.verifiedVueFiles));
  assert.equal(openVueApp.check?.tsconfig, "packages/primevue/tsconfig.json");
  assert.equal(
    Object.values(OPENVUE_SOURCE.verifiedVueFiles).reduce((sum, count) => sum + count),
    2673,
  );

  for (const suite of ["check", "lint"]) {
    assert(
      planAppE2eRows("full", suite).every((row) => row.fixtures.includes(fixturePath)),
      `${suite} must hydrate OpenVue`,
    );
  }
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "tests/package.json"), "utf8"));
  const scripts = packageScripts("tests", manifest.scripts);
  assert.match(scripts["test:check"]!, /snapshots\/check\/openvue\.ts/);
  assert.match(scripts["test:lint"]!, /snapshots\/lint\/openvue\.ts/);
  assert.match(
    readAutomationPrograms(
      path.join(root, ".github/actions/hydrate-app-fixtures/action.yml"),
      "utf8",
    ),
    /--fixtures[^\n]*openvue/,
  );
});
