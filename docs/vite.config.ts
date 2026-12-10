import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { defineConfig } from "vite-plus";
import { oxContent, defineTheme, defaultTheme } from "@ox-content/vite-plugin";
import { resolvePuppeteerExecutablePath } from "./browser-path.js";
import { buildDocsBackgroundScript } from "./theme/background";
import "./theme/i18n/sitemap.js";

const puppeteerExecutablePath = resolvePuppeteerExecutablePath();
if (puppeteerExecutablePath) {
  process.env.PUPPETEER_EXECUTABLE_PATH = puppeteerExecutablePath;
}

const themeDir = resolve(import.meta.dirname, "theme");
const themeCss = [
  "style.css",
  "navigation.css",
  "entry-layout.css",
  "benchmark-hero.css",
  "benchmark-chart.css",
  "features.css",
  "code-annotations.css",
  "command-tabs.css",
  "i18n/locale-selector.css",
  "letter-case.css",
  "minimal.css",
]
  .map((file) => readFileSync(resolve(themeDir, file), "utf-8"))
  .join("\n");
const themeJs = [
  buildDocsBackgroundScript(themeDir, { includeVein: false }),
  readFileSync(resolve(themeDir, "minimal.js"), "utf-8"),
  readFileSync(resolve(themeDir, "mark-motion.js"), "utf-8"),
].join("\n;\n");
// Rig the two paths in the existing logo. With no transforms it renders the original artwork.
const logo = readFileSync(resolve(import.meta.dirname, "../assets/logo.svg"), "utf-8");
let wingIndex = 0;
let trailIndex = 0;
const backgroundMark = logo
  .replace("<svg ", '<svg class="docs-background-mark" aria-hidden="true" focusable="false" ')
  .replaceAll(/<path\b[^>]*\/>/g, (path) => `<g data-wing="${wingIndex++}">${path}</g>`)
  .replaceAll(
    /<rect\b[^>]*\/>/g,
    (rect) =>
      `<g data-trail="${trailIndex++}">${rect}<path fill="none" opacity="0" stroke="currentColor" stroke-linecap="round"/></g>`,
  )
  .replaceAll('fill="#000000"', 'fill="currentColor"');

const contentDir = resolve(import.meta.dirname, "content");
const { supportedLocales } = (
  globalThis as { __vizeDocsSitemap?: { supportedLocales: { code: string }[] } }
).__vizeDocsSitemap!;

/**
 * The sidebar source lists the English pages once. Every page embeds it, so a
 * copy per locale grew each page and the build with every locale.
 * `theme/i18n/navigation.js` points each placed link at the reader's locale.
 */
function englishNavigation() {
  const localeDirectories = new Set([...supportedLocales.map(({ code }) => code), "i18n"]);
  const items: { title: string; path: string }[] = [];
  const walk = (directory: string) => {
    const entries = readdirSync(directory, { withFileTypes: true }).sort((left, right) =>
      left.name.localeCompare(right.name),
    );
    for (const entry of entries) {
      const file = join(directory, entry.name);
      if (entry.isDirectory()) {
        if (directory !== contentDir || !localeDirectories.has(entry.name)) walk(file);
        continue;
      }
      if (!entry.name.endsWith(".md")) continue;
      const source = readFileSync(file, "utf8");
      const frontmatter = source.startsWith("---\n")
        ? source.slice(4, source.indexOf("\n---", 4))
        : "";
      const quoted = frontmatter.match(/^title:\s*(.+)$/m)?.[1]?.trim();
      const title = quoted?.startsWith('"')
        ? JSON.parse(quoted)
        : (quoted ?? source.match(/^# (.+)$/m)?.[1]);
      const route = relative(contentDir, file)
        .replaceAll("\\", "/")
        .replace(/\.md$/, "")
        .replace(/(^|\/)index$/, "");
      items.push({
        title: title ?? entry.name.replace(/\.md$/, ""),
        path: `/${route}`.replace(/(.)\/$/, "$1"),
      });
    }
  };
  walk(contentDir);
  return [{ title: "Docs", items }];
}

export default defineConfig({
  plugins: [
    oxContent({
      srcDir: contentDir,
      outDir: "dist",

      i18n: {
        enabled: true,
        dir: "content/i18n",
        defaultLocale: "en",
        hideDefaultLocale: true,
        check: true,
        locales: [
          { code: "en", name: "English" },
          { code: "ja", name: "日本語" },
          { code: "zh-CN", name: "简体中文" },
          { code: "pt-BR", name: "Português" },
          { code: "fr", name: "Français" },
        ],
      },

      ssg: {
        siteName: "Vize",
        navigation: englishNavigation(),
        siteUrl: "https://vizejs.dev",
        // Strict page-specific generation runs after SSG. Ox Content 2.81's
        // automatic path swallows template/browser errors and omits images.
        generateOgImage: false,
        theme: defineTheme({
          extends: defaultTheme,
          aside: true,

          colors: {
            primary: "#121212",
            primaryHover: "#333333",
            background: "#e2ded2",
            backgroundAlt: "#d8d4ca",
            text: "#121212",
            textMuted: "#5a5750",
            border: "#c6c2b6",
            codeBackground: "#1a1a1a",
            codeText: "#e8e4dc",
          },

          darkColors: {
            primary: "#e8e4dc",
            primaryHover: "#ffffff",
            background: "#141414",
            backgroundAlt: "#1a1a1a",
            text: "#e8e4dc",
            textMuted: "#8a8780",
            border: "#1e1e1e",
            codeBackground: "#0f0f0f",
            codeText: "#e8e4dc",
          },

          fonts: {
            sans: '"Helvetica Neue", Helvetica, Arial, "Noto Sans CJK JP", "Hiragino Kaku Gothic ProN", "Yu Gothic", system-ui, sans-serif',
            mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace',
          },

          header: {
            logo: "/logo.svg",
            logoDark: "/logo-light.svg",
            logoWidth: 68,
            logoHeight: 34,
          },

          footer: {
            message:
              'Released under the <a href="https://opensource.org/licenses/MIT">MIT License</a>.',
            copyright: `Copyright &copy; 2024-${new Date().getFullYear()} ubugeeei`,
          },

          socialLinks: {
            github: "https://github.com/ubugeeei-prod/vize",
          },

          embed: {
            head: [
              '<link rel="icon" href="/logo.svg" type="image/svg+xml">',
              '<link rel="icon" href="/logo-light.svg" type="image/svg+xml" media="(prefers-color-scheme: dark)">',
              '<link rel="preconnect" href="https://fonts.googleapis.com">',
              '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>',
              '<link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">',
              '<script src="/initialize-theme.js"></script>',
            ].join("\n"),
            headerAfter: backgroundMark,
          },

          css: themeCss,
          js: themeJs,
        }),
      },

      highlight: false,
      codeAnnotations: true,
      mermaid: true,
      // Keep source tree clean; this site does not use Ox Content's API docs generator.
      docs: false,
    }),
  ],

  server: {
    port: 4200,
  },
  preview: {
    port: 4200,
  },
  build: {
    outDir: "dist",
  },
});
