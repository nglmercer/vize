import { spawnSync } from "node:child_process";
import { readdirSync, rmSync } from "node:fs";
import path from "node:path";

import { readPinnedFixtures } from "../../fixtures/fixture-fetch.ts";
import { repoRoot } from "./paths.ts";

const FIXTURE_ROOT = "tests/_fixtures/_git";
const MAX_FIXTURE_DEPTH = 3;

interface DriftedFixtureCheckout {
  path: string;
  reason: string;
}

export function cleanFixtures(root: string = repoRoot): number {
  const targets = materializedNodeModules(root);
  for (const relativePath of targets) {
    rmSync(path.join(root, relativePath), { recursive: true, force: true });
  }
  return targets.length;
}

export function assertFixturesPristine(allowMaterialized: boolean, root: string = repoRoot): void {
  const drifted = driftedFixtureCheckouts(root);
  const materialized = allowMaterialized ? [] : materializedNodeModules(root);
  if (drifted.length === 0 && materialized.length === 0) return;

  const lines = ["corpus fixtures are not at their pinned state:"];
  if (drifted.length > 0) {
    lines.push(`  ${drifted.length} fixture(s) drifted from the manifest pin:`);
    lines.push(...drifted.slice(0, 5).map((entry) => `    ${entry.path} - ${entry.reason}`));
    if (drifted.length > 5) lines.push(`    ... and ${drifted.length - 5} more`);
    lines.push(
      "  hydrate them with:",
      "  node tools/support/compat/fixtures/fixture-fetch.ts fetch --force",
    );
  }
  if (materialized.length > 0) {
    lines.push(
      `  ${materialized.length} materialized node_modules directory(ies) left by a previous run:`,
      ...materialized.slice(0, 5).map((relativePath) => `    ${relativePath}`),
    );
    if (materialized.length > 5) lines.push(`    ... and ${materialized.length - 5} more`);
    lines.push(
      "  clean them with `--clean-fixtures`, or by hand:",
      `  find ${FIXTURE_ROOT} -type d -name node_modules -prune -exec rm -rf {} +`,
    );
  }
  lines.push(
    "  a sweep over contaminated fixtures measures a different tree than the",
    "  baseline did - see docs/davinci/plan/corpus-baseline-notes.md, Re-record 2",
    "  (pass --allow-dirty-fixtures to sweep anyway; the hashes are then not",
    "  comparable to the committed baseline)",
  );
  throw new Error(lines.join("\n"));
}

export function materializedNodeModules(root: string = repoRoot): string[] {
  const fixtureRoot = path.join(root, FIXTURE_ROOT);
  const found: string[] = [];
  walkNodeModules(root, fixtureRoot, 0, found);
  return found.sort();
}

function driftedFixtureCheckouts(root: string): DriftedFixtureCheckout[] {
  const drifted: DriftedFixtureCheckout[] = [];
  for (const fixture of readPinnedFixtures(root)) {
    if (!fixture.fixturePath.startsWith(`${FIXTURE_ROOT}/`)) continue;
    const directory = path.join(root, fixture.fixturePath);
    const topLevel = spawnSync("git", ["-C", directory, "rev-parse", "--show-toplevel"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    if (topLevel.status !== 0 || path.resolve(topLevel.stdout.trim()) !== path.resolve(directory)) {
      drifted.push({ path: fixture.fixturePath, reason: "not initialized" });
      continue;
    }
    const head = spawnSync("git", ["-C", directory, "rev-parse", "--verify", "HEAD"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    if (head.status !== 0) {
      drifted.push({ path: fixture.fixturePath, reason: "not initialized" });
    } else if (head.stdout.trim() !== fixture.revision) {
      drifted.push({ path: fixture.fixturePath, reason: "checked out at a different sha" });
    }
  }
  return drifted.sort((left, right) => left.path.localeCompare(right.path));
}

function walkNodeModules(root: string, directory: string, depth: number, found: string[]): void {
  let entries;
  try {
    entries = readdirSync(directory, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (!entry.isDirectory() && !entry.isSymbolicLink()) continue;
    const entryPath = path.join(directory, entry.name);
    if (entry.name === "node_modules") {
      found.push(path.relative(root, entryPath));
      continue;
    }
    if (entry.name === ".git" || depth >= MAX_FIXTURE_DEPTH) continue;
    walkNodeModules(root, entryPath, depth + 1, found);
  }
}
