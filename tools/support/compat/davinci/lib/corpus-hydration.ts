// Hydration preflight for Davinci real-project corpus runs.
//
// The corpus runners operate on manifest-pinned fixtures under
// tests/_fixtures/_git. A checkout that has the pin but not the working tree
// must fail before the tool matrix starts, otherwise an empty directory can
// look like a successful zero-file corpus run.

import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

import { readPinnedFixtures } from "../../fixtures/fixture-fetch.ts";
import { repoRoot } from "./paths.ts";

export function assertHydratedGitlinkFixtures(
  fixturePaths: readonly string[],
  root: string = repoRoot,
): void {
  const uniquePaths = uniqueFixturePaths(fixturePaths);
  const failures = fixtureHydrationFailures(root, uniquePaths);
  if (failures.length === 0) return;
  const recoveryPaths = gitlinkFixturePaths(root, uniquePaths);

  throw new Error(
    [
      "corpus fixture hydration preflight failed:",
      ...failures.map((failure) => `  ${failure}`),
      ...recoveryCommandLines(recoveryPaths),
    ].join("\n"),
  );
}

export function fixtureHydrationFailures(root: string, fixturePaths: readonly string[]): string[] {
  const uniquePaths = uniqueFixturePaths(fixturePaths);
  const pins = readManifestPins(root);
  const failures: string[] = [];
  for (const relPath of uniquePaths) {
    if (!isRelativeFixturePath(relPath)) {
      failures.push(`${relPath}: not a safe relative fixture path`);
      continue;
    }

    const expected = pins.get(relPath);
    if (expected == null) {
      failures.push(`${relPath}: not a pinned fixture`);
      continue;
    }

    const fixtureDir = path.join(root, relPath);
    if (!isNonEmptyDirectory(fixtureDir)) {
      failures.push(`${relPath}: not hydrated (expected ${expected})`);
      continue;
    }

    const actual = readHead(fixtureDir);
    if (actual == null) {
      failures.push(`${relPath}: hydrated path is not a git checkout (expected ${expected})`);
    } else if (actual !== expected) {
      failures.push(`${relPath}: checked out ${actual}, expected ${expected}`);
    }
  }
  return failures;
}

function uniqueFixturePaths(fixturePaths: readonly string[]): string[] {
  return [...new Set(fixturePaths)].sort((left, right) => left.localeCompare(right));
}

function isRelativeFixturePath(relPath: string): boolean {
  if (path.posix.isAbsolute(relPath)) return false;
  const normalized = path.posix.normalize(relPath);
  return normalized === relPath && normalized !== "." && !normalized.startsWith("..");
}

function isNonEmptyDirectory(directory: string): boolean {
  try {
    return existsSync(directory) && readdirSync(directory).length > 0;
  } catch {
    return false;
  }
}

function readManifestPins(root: string): Map<string, string> {
  return new Map(
    readPinnedFixtures(root).map((fixture) => [fixture.fixturePath, fixture.revision]),
  );
}

function gitlinkFixturePaths(root: string, fixturePaths: readonly string[]): string[] {
  const pins = readManifestPins(root);
  return fixturePaths.filter((relPath) => isRelativeFixturePath(relPath) && pins.has(relPath));
}

function recoveryCommandLines(recoveryPaths: readonly string[]): string[] {
  if (recoveryPaths.length === 0) return [];
  return [
    "Run:",
    `  node tools/support/compat/fixtures/fixture-fetch.ts fetch --jobs 4 --fixtures ${recoveryPaths.map(shellQuote).join(",")}`,
  ];
}

function readHead(directory: string): string | null {
  const result = spawnSync("git", ["-C", directory, "rev-parse", "HEAD"], {
    encoding: "utf8",
    env: { ...process.env, LANG: "C", LC_ALL: "C" },
  });
  if (result.status !== 0) return null;
  return result.stdout.trim();
}

function shellQuote(value: string): string {
  if (/^[A-Za-z0-9_./-]+$/.test(value)) return value;
  return `'${value.replaceAll("'", "'\\''")}'`;
}
