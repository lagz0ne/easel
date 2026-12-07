import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import { createServer } from "vite-plus";
import { afterEach, expect, test } from "vite-plus/test";

import { canvasModule, canvasPage } from "@/embed/canvas.server";
import { easel } from "@/embed/vite.server";
import { designChange } from "@/embed/walk.server";

import { until } from "./support/wait";

const closers: Array<() => unknown> = [];

afterEach(async () => {
  for (const close of closers.splice(0).reverse()) await close();
});

async function scopeOf() {
  const scope = await createScope({ capsules: [exits({ file: process.env.TINKER_EXITS })] }).ready;
  closers.push(() => scope.close());
  return scope;
}

test("the canvas module imports each case, names it, and mounts the canvas of easel with the React of the app", async () => {
  const scope = await scopeOf();
  const code = scope.run(canvasModule, {
    input: {
      canvas: "/easel/src/embed/canvas.tsx",
      cases: { home: "/d/cases/home.ts", empty: "/d/cases/empty.ts" },
      annotations: null,
    },
  });

  expect(code.split("\n")).toEqual([
    "const annotations = [];",
    'import { createScope } from "@tinkered/core";',
    'import { createElement } from "react";',
    'import { createRoot } from "react-dom/client";',
    'import { EaselCanvas } from "/easel/src/embed/canvas.tsx";',
    'import case0 from "/d/cases/empty.ts";',
    'import case1 from "/d/cases/home.ts";',
    'const cases = [{ ...case0, name: "empty" }, { ...case1, name: "home" }];',
    "const scope = await createScope({ capsules: [] }).ready;",
    'createRoot(document.getElementById("easel")).render(createElement(EaselCanvas, { cases, annotations, scope }));',
    "",
  ]);
  expect(scope.run(canvasPage)).toContain('<script type="module" src="/@easel/canvas"></script>');
});

test("the Vite server of the app gives the canvas page at /easel and the canvas module at /@easel/canvas", async () => {
  const app = mkdtempSync(join(tmpdir(), "easel-canvas-"));
  closers.push(() => rmSync(app, { recursive: true, force: true }));
  const copy = join(app, "design", "copy");
  await Bun.write(join(copy, "cmds", "index.html"), "<!doctype html><div id=app></div>\n");
  await Bun.write(
    join(app, "design", "cases", "home.ts"),
    'export default { route: "/", answers: {}, widths: ["1280x800"] };\n',
  );

  const server = await createServer({
    root: join(copy, "cmds"),
    logLevel: "silent",
    configFile: false,
    server: { port: 0, host: "127.0.0.1", ws: false },
    plugins: [easel({ app, copy, entry: join(copy, "cmds", "browser.tsx") })],
  });
  closers.push(() => server.close());
  await server.listen();
  const origin = server.resolvedUrls?.local[0] ?? "";

  const page = await fetch(new URL("/easel", origin));
  expect(page.status).toBe(200);
  expect(page.headers.get("content-type")).toBe("text/html; charset=utf-8");
  const html = await page.text();
  expect(html).toContain('<script type="module" src="/@easel/canvas"></script>');
  expect(html).toContain('<div id="easel"></div>');

  const id = await server.pluginContainer.resolveId("/@easel/canvas");
  const loaded = await server.pluginContainer.load(id?.id ?? "");
  const code = typeof loaded === "string" ? loaded : (loaded?.code ?? "");
  expect(code).toContain(
    `import case0 from ${JSON.stringify(join(app, "design", "cases", "home.ts"))};`,
  );
  expect(code).toContain('{ ...case0, name: "home" }');
  expect(code).toContain("/src/embed/canvas.tsx");

  const other = await fetch(new URL("/easel-not", origin));
  expect(other.headers.get("content-type")).not.toBe("text/html; charset=utf-8");
}, 60_000);

test("a case file added to design/cases shows on the canvas with no restart of the Vite server", async () => {
  const app = mkdtempSync(join(tmpdir(), "easel-canvas-"));
  closers.push(() => rmSync(app, { recursive: true, force: true }));
  const copy = join(app, "design", "copy");
  await Bun.write(join(copy, "cmds", "index.html"), "<!doctype html><div id=app></div>\n");
  const caseText = 'export default { route: "/", answers: {} };\n';
  await Bun.write(join(app, "design", "cases", "home.ts"), caseText);
  const server = await createServer({
    root: join(copy, "cmds"),
    logLevel: "silent",
    configFile: false,
    server: { port: 0, host: "127.0.0.1", ws: false },
    plugins: [easel({ app, copy, entry: join(copy, "cmds", "browser.tsx") })],
  });
  closers.push(() => server.close());
  await server.listen();

  const shown = await server.moduleGraph.ensureEntryFromUrl("/@easel/canvas");
  shown.transformResult = { code: "the canvas before the new case", map: null };

  const cases = join(app, "design", "cases");
  await until(
    "the watcher of the Vite server to scan design/cases, so that it sees the new file as added",
    () => Object.hasOwn(server.watcher.getWatched(), cases),
    () => Object.keys(server.watcher.getWatched()),
  );
  await Bun.write(join(cases, "later.ts"), caseText);

  await until(
    "the canvas module to go stale",
    () => shown.transformResult === null,
    () => shown.transformResult,
  );

  expect(shown.transformResult).toBeNull();
}, 60_000);

test("only a file of design/fixtures, design/cases or design/annotations.json changes the layers", async () => {
  const scope = await scopeOf();
  const design = "/app/design";

  expect(scope.run(designChange, { input: { design, path: "/app/design/fixtures/a.ts" } })).toEqual(
    {
      kind: "layers",
    },
  );
  expect(
    scope.run(designChange, { input: { design, path: "/app/design/annotations.json" } }),
  ).toEqual({ kind: "layers" });
  expect(
    scope.run(designChange, { input: { design, path: "/app/design/copy/src/a.tsx" } }),
  ).toEqual({
    kind: "other",
  });
});
