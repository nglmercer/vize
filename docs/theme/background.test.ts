import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import test from "node:test";
import {
  SCRIPT_BASENAMES,
  buildDocsBackgroundScript,
  createDocsBackgroundHtml,
  docsBackgroundCanvasId,
} from "./background.ts";

const themeDir = fileURLToPath(new URL(".", import.meta.url));

void test("buildDocsBackgroundScript inlines the shared vein bootstrap", () => {
  const script = buildDocsBackgroundScript(themeDir);
  const prefix = `${script.split("\n").slice(0, 8).join("\n")}\n`;
  const snapshotPath = resolve(themeDir, "__snapshots__", "background-script-prefix.snap");

  assert.equal(prefix, readFileSync(snapshotPath, "utf-8"));
  assert.doesNotMatch(script, /__VERT_SRC__|__FRAG_SRC__/);
  assert.match(script, /document\.readyState === "loading"/);
  assert.match(script, /getElementById\("vein-canvas"\)/);
});

void test("createDocsBackgroundHtml reuses the shared canvas id", () => {
  assert.equal(
    createDocsBackgroundHtml(),
    `<canvas id="${docsBackgroundCanvasId}" style="position:fixed;top:0;left:0;width:100%;height:100%;z-index:0;pointer-events:none;"></canvas>`,
  );
});

void test("the flat theme omits only the decorative shader bootstrap", () => {
  const script = buildDocsBackgroundScript(themeDir, { includeVein: false });
  const expected = SCRIPT_BASENAMES.slice(1)
    .map((basename) => {
      const source = readFileSync(resolve(themeDir, `${basename}.js`), "utf-8");
      return source.startsWith(";") ? source : `;${source}`;
    })
    .join("\n\n");
  assert.equal(script, expected);
  assert.doesNotMatch(script, /THREE.WebGLRenderer|vein-canvas/);
});
