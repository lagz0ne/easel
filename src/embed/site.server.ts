import type { Dirent } from "node:fs";
import { readdir } from "node:fs/promises";
import { dirname, join, relative } from "node:path";

import { operation } from "@tinkered/core";
import { z } from "zod";

import { canvasPage } from "./canvas.server";

export const sitePath = "/easel";

export const siteScript = "/@easel/site";

export const itemPath = "/_easel/item";

export const itemScript = "/@easel/item";

const pageShape = z.object({
  path: z.string(),
  route: z.string(),
  file: z.string(),
  at: z.string(),
});

export type SitePageFile = z.infer<typeof pageShape>;

export const pageTree = operation({
  label: "embed.pageTree",
  input: z.string(),
  run: async (_, { input: design }) => {
    const folder = join(design, "pages");
    const entries = await readdir(folder, { recursive: true, withFileTypes: true }).catch(
      (): Dirent[] => [],
    );
    const pages = entries
      .filter((entry) => entry.isFile() && entry.name.endsWith(".tsx"))
      .map((entry) => {
        const at = join(entry.parentPath, entry.name);
        const path = relative(folder, at)
          .replace(/\.tsx$/, "")
          .replace(/(^|\/)index$/, "");
        const route = path === "" ? sitePath : `${sitePath}/${path}`;
        return { path, route, file: relative(dirname(design), at), at };
      });
    return pages.sort((one, other) => one.path.localeCompare(other.path));
  },
});

export const siteShown = operation({
  label: "embed.siteShown",
  input: z.object({ url: z.string(), pages: z.array(pageShape) }),
  run: (_, { input: { url, pages } }) => {
    const path = (url.split("?")[0] ?? "").replace(/(.)\/+$/, "$1");
    if (path === itemPath) return { kind: "item" as const };
    if (pages.some((page) => page.route === path)) return { kind: "site" as const };
    if (path === sitePath) return { kind: "canvas" as const };
    if (path.startsWith(`${sitePath}/`) && pages.length > 0) return { kind: "site" as const };

    return { kind: "other" as const };
  },
});

export const sitePage = operation({
  label: "embed.sitePage",
  input: z.string(),
  run: (_, { input: script }) =>
    [
      "<!doctype html>",
      '<html lang="en">',
      "  <head>",
      '    <meta charset="utf-8" />',
      '    <meta name="viewport" content="width=device-width, initial-scale=1" />',
      "    <title>easel</title>",
      "  </head>",
      '  <body style="margin: 0">',
      '    <div id="easel"></div>',
      `    <script type="module" src="${script}"></script>`,
      "  </body>",
      "</html>",
      "",
    ].join("\n"),
});

export const siteModule = operation({
  label: "embed.siteModule",
  input: z.object({
    site: z.string(),
    load: z.string(),
    verdict: z.string(),
    pages: z.array(pageShape),
  }),
  run: (_, { input: { site, load, verdict, pages } }) => {
    const entries = pages.map(
      (page) =>
        `  { path: ${JSON.stringify(page.path)}, file: ${JSON.stringify(page.file)}, load: () => import(${JSON.stringify(page.at)}) },`,
    );
    const lines = [
      'import { createScope } from "@tinkered/core";',
      'import { createElement } from "react";',
      'import { createRoot } from "react-dom/client";',
      `import { EaselSite } from ${JSON.stringify(site)};`,
      `import { sitePagesLoad } from ${JSON.stringify(load)};`,
      `import { verdictStart } from ${JSON.stringify(verdict)};`,
      "const pages = [",
      ...entries,
      "];",
      `const current = decodeURIComponent(location.pathname.slice(${sitePath.length}).replace(/^\\/+|\\/+$/g, ""));`,
      "const scope = await createScope({ capsules: [] }).ready;",
      "const loaded = await scope.run(sitePagesLoad, { input: pages });",
      'createRoot(document.getElementById("easel")).render(createElement(EaselSite, { pages: loaded, current, scope }));',
      "scope.run(verdictStart, { input: { root: document.body, page: current } });",
      "",
    ];
    return lines.join("\n");
  },
});

export const shellPage = operation({
  label: "embed.shellPage",
  input: z.enum(["site", "canvas", "item"]),
  depends: { sitePage, canvasPage },
  run: (deps, { input: kind }) => {
    switch (kind) {
      case "site":
        return deps.sitePage.run({ input: siteScript });
      case "item":
        return deps.sitePage.run({ input: itemScript });
      case "canvas":
        return deps.canvasPage.run();
    }
  },
});

export const itemModule = operation({
  label: "embed.itemModule",
  input: z.object({ root: z.string(), preview: z.string().nullable() }),
  run: (_, { input: { root, preview } }) =>
    [
      'import { createElement, Fragment } from "react";',
      'import { createRoot } from "react-dom/client";',
      preview === null
        ? "const Preview = Fragment;"
        : `import Preview from ${JSON.stringify(preview)};`,
      "const query = new URLSearchParams(location.search);",
      'const [file = "", name = ""] = (query.get("item") ?? "").split("#");',
      'const option = query.get("option");',
      `const module = await import(/* @vite-ignore */ \`/@fs${root}/\${file}\${option === null ? "" : \`?option=\${option}\`}\`);`,
      'const args = JSON.parse(query.get("args") ?? "{}");',
      'createRoot(document.getElementById("easel")).render(createElement(Preview, null, createElement(module[name], args)));',
      "",
    ].join("\n"),
});

export const reviewItemModule = operation({
  label: "embed.reviewItemModule",
  input: z.object({ root: z.string(), preview: z.string().nullable(), files: z.array(z.string()) }),
  run: (_, { input: { root, preview, files } }) =>
    [
      'import { createElement, Fragment } from "react";',
      'import { createRoot } from "react-dom/client";',
      preview === null
        ? "const Preview = Fragment;"
        : `import Preview from ${JSON.stringify(preview)};`,
      "const items = {",
      ...files.map(
        (file) =>
          `  ${JSON.stringify(relative(root, file))}: () => import(${JSON.stringify(file)}),`,
      ),
      "};",
      "const query = new URLSearchParams(location.search);",
      'const [file = "", name = ""] = (query.get("item") ?? "").split("#");',
      "const load = items[file];",
      "const module = load === undefined ? {} : await load();",
      "const Item = module[name];",
      'const args = JSON.parse(query.get("args") ?? "{}");',
      "const shown = Item === undefined",
      '  ? createElement("p", { className: "easel-finding" }, `easel/review-item ${file}#${name} is not in the review build: put the item in src/ui`)',
      "  : createElement(Item, args);",
      'createRoot(document.getElementById("easel")).render(createElement(Preview, null, shown));',
      "",
    ].join("\n"),
});

export const reviewItemFiles = operation({
  label: "embed.reviewItemFiles",
  input: z.string(),
  run: async (_, { input: app }) => {
    const found = await Array.fromAsync(new Bun.Glob("src/ui/**/*.tsx").scan({ cwd: app }));
    return found
      .filter((path) => !/\.(test|spec)\.tsx$/.test(path))
      .map((path) => join(app, path))
      .sort();
  },
});

export const shellModule = operation({
  label: "embed.shellModule",
  input: z.object({
    kind: z.enum(["site", "item"]),
    design: z.string(),
    root: z.string(),
    site: z.string(),
    load: z.string(),
    verdict: z.string(),
    review: z.object({ app: z.string() }).optional(),
  }),
  depends: { pageTree, siteModule, itemModule, reviewItemModule, reviewItemFiles },
  run: async (deps, { input: { kind, design, root, site, load, verdict, review } }) => {
    switch (kind) {
      case "site": {
        const pages = await deps.pageTree.run({ input: design });
        return deps.siteModule.run({ input: { site, load, verdict, pages } });
      }
      case "item": {
        const preview = join(design, "preview.tsx");
        const shown = (await Bun.file(preview).exists()) ? preview : null;
        if (review === undefined) {
          return deps.itemModule.run({ input: { root, preview: shown } });
        }

        const files = await deps.reviewItemFiles.run({ input: review.app });
        return deps.reviewItemModule.run({ input: { root, preview: shown, files } });
      }
    }
  },
});
