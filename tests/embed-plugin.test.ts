import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { exits } from "@tinkered/cli/test";
import { createScope, operation } from "@tinkered/core";
import { build } from "vite-plus";
import { afterEach, expect, test } from "vite-plus/test";

import { easelStage, stageList } from "@/embed/stage";
import { easel } from "@/embed/vite.server";
import {
  addEaselIds,
  dropEarlyRpc,
  graphViews,
  injectStage,
  stampViews,
} from "@/embed/walk.server";

const closers: Array<() => unknown> = [];

afterEach(async () => {
  for (const close of closers.splice(0).reverse()) await close();
});

async function scopeWith(...capsules: Array<ReturnType<typeof easelStage>>) {
  const scope = await createScope({
    capsules: [exits({ file: process.env.TINKER_EXITS }), ...capsules],
  }).ready;
  closers.push(() => scope.close());
  return scope;
}

const card = [
  'import { Badge } from "./badge";',
  "",
  "export function Card() {",
  "  return (",
  '    <section className="card">',
  "      <h2>Title</h2>",
  "      <Badge />",
  "    </section>",
  "  );",
  "}",
  "",
  "export const Foot = () => <footer>Foot</footer>;",
  "",
].join("\n");

test("easel ids writes one data-easel-id on each host element, none on a component, and a second run adds none", async () => {
  const scope = await scopeWith();
  const first = await scope.run(addEaselIds, { input: { path: "card.tsx", source: card } });

  expect(first.added).toBe(3);
  expect(
    first.source.match(/<section data-easel-id="[0-9a-f]{8}" className="card">/),
  ).not.toBeNull();
  expect(first.source.match(/<h2 data-easel-id="[0-9a-f]{8}">/)).not.toBeNull();
  expect(first.source.match(/<footer data-easel-id="[0-9a-f]{8}">/)).not.toBeNull();
  expect(first.source).toContain("<Badge />");

  const second = await scope.run(addEaselIds, {
    input: { path: "card.tsx", source: first.source },
  });
  expect(second).toEqual({ source: first.source, added: 0 });
});

const nav = [
  'import { Link } from "@tanstack/react-router";',
  'import * as Menu from "@radix-ui/react-menu";',
  'import { Fragment } from "react";',
  'import { Badge } from "./badge";',
  'import { Shell } from "@/shell";',
  "",
  "export function Nav() {",
  "  return (",
  "    <Fragment>",
  '      <Link to="/">Home</Link>',
  "      <Menu.Item>Open</Menu.Item>",
  "      <Badge />",
  "      <Shell />",
  "    </Fragment>",
  "  );",
  "}",
  "",
].join("\n");

test("easel ids names an element of a component from a package, as a Link that makes an a, and no local component or react element", async () => {
  const scope = await scopeWith();
  const out = await scope.run(addEaselIds, { input: { path: "nav.tsx", source: nav } });

  expect(out.added).toBe(2);
  expect(out.source).toMatch(/<Link data-easel-id="[0-9a-f]{8}" to="\/">/);
  expect(out.source).toMatch(/<Menu\.Item data-easel-id="[0-9a-f]{8}">/);
  expect(out.source).toContain("<Fragment>");
  expect(out.source).toContain("<Badge />");
  expect(out.source).toContain("<Shell />");
});

test("a file that does not parse names its path", async () => {
  const scope = await scopeWith();
  const source = "export const A = () => <div>;";
  const bad = Promise.resolve().then(() =>
    scope.run(addEaselIds, { input: { path: "bad.tsx", source } }),
  );
  await expect(bad).rejects.toThrow(/^bad\.tsx: /);
});

test("the view stamp names the declaration of each element with an id, as the view lines of tinker.graph do", async () => {
  const scope = await scopeWith();
  const marked = card
    .replace('<section className="card">', '<section data-easel-id="0000000a" className="card">')
    .replace("<footer>", '<footer data-easel-id="0000000b">');

  const out = await scope.run(stampViews, {
    input: { path: "/app/design/copy/src/card.tsx", source: marked, file: "src/card.tsx" },
  });
  expect(out.stamped).toBe(2);
  expect(out.source).toContain(
    '<section data-easel-view="src/card.tsx#Card" data-easel-id="0000000a"',
  );
  expect(out.source).toContain(
    '<footer data-easel-view="src/card.tsx#Foot" data-easel-id="0000000b"',
  );
  expect(out.source).toContain("<h2>Title</h2>");

  const graph = [
    "# tinker.graph 4",
    "view src/card.tsx#Card reads{cards.list.of} runs{cards.open}",
    "view src/card.tsx#Foot reads{} runs{}",
    "cards.open value reads{} writes{}",
  ].join("\n");
  expect(await scope.run(graphViews, { input: graph })).toEqual({
    "src/card.tsx#Card": { reads: ["cards.list.of"], runs: ["cards.open"] },
    "src/card.tsx#Foot": { reads: [], runs: [] },
  });
});

test("the stage goes first in the capsules of the entry, the answers go in its tags, the presets of the case go in its presets, and an entry with no capsules list is refused", async () => {
  const scope = await scopeWith();
  const paths = {
    stage: "/easel/stage.ts",
    wire: "/easel/wire.ts",
    answers: "virtual:easel/answers",
  };
  const head = [
    'import { easelStage } from "/easel/stage.ts";',
    'import { wireLayers } from "/easel/wire.ts";',
    'import easelLayers from "virtual:easel/answers";',
    "",
  ].join("\n");

  const bare = "const scope = createScope({ capsules: [app()] });\n";
  expect(await scope.run(injectStage, { input: { source: bare, ...paths } })).toEqual({
    kind: "injected",
    source: `${head}const scope = createScope({ tags: [wireLayers(easelLayers)], presets: [...easelLayers.presets], capsules: [easelStage({ act: easelLayers.act, marks: easelLayers.marks, shown: easelLayers.case }), app()] });\n`,
  });

  const tagged = "const scope = createScope({ tags: [lang(1)], capsules: [app()] });\n";
  expect(await scope.run(injectStage, { input: { source: tagged, ...paths } })).toEqual({
    kind: "injected",
    source: `${head}const scope = createScope({ tags: [wireLayers(easelLayers), lang(1)], presets: [...easelLayers.presets], capsules: [easelStage({ act: easelLayers.act, marks: easelLayers.marks, shown: easelLayers.case }), app()] });\n`,
  });

  const preset = "const scope = createScope({ presets: [token(1)], capsules: [app()] });\n";
  expect(await scope.run(injectStage, { input: { source: preset, ...paths } })).toEqual({
    kind: "injected",
    source: `${head}const scope = createScope({ presets: [...easelLayers.presets, token(1)], tags: [wireLayers(easelLayers)], capsules: [easelStage({ act: easelLayers.act, marks: easelLayers.marks, shown: easelLayers.case }), app()] });\n`,
  });

  expect(await scope.run(injectStage, { input: { source: "export {};\n", ...paths } })).toEqual({
    kind: "noCapsules",
  });
});

test("the early /rpc socket of index.html goes, and the rest stays", async () => {
  const scope = await scopeWith();
  const html =
    '<head><script>\n  window.earlyRpc = new WebSocket("/rpc");\n</script>\n<title>App</title></head>';
  expect(await scope.run(dropEarlyRpc, { input: html })).toBe("<head><title>App</title></head>");
  expect(await scope.run(dropEarlyRpc, { input: "<head></head>" })).toBe("<head></head>");
});

test("the easel stage sees each run of the scope, in order, and keeps them out of the cells, so a run inside a read writes nothing", async () => {
  const stage = easelStage();
  const scope = await scopeWith(stage);
  const greet = operation({ label: "test.greet", run: () => "hi" });

  expect(await scope.run(greet)).toBe("hi");
  expect(await scope.run(greet)).toBe("hi");
  expect(await scope.run(stageList)).toEqual([{ label: "test.greet" }, { label: "test.greet" }]);
});

async function copyOfApp() {
  const app = mkdtempSync(join(tmpdir(), "easel-embed-"));
  closers.push(() => rmSync(app, { recursive: true, force: true }));
  const copy = join(app, "design", "copy");

  await Bun.write(join(app, "tinker.graph"), "view src/card.tsx#Card reads{} runs{cards.open}\n");

  await Bun.write(
    join(copy, "src", "card.tsx"),
    card.replace("<h2>", '<h2 data-easel-id="0000000c">'),
  );
  await Bun.write(
    join(copy, "cmds", "browser.tsx"),
    [
      'import { ws } from "@tinkered/bun/client";',
      'import graph from "virtual:easel/graph";',
      'import { Card } from "../src/card";',
      'Reflect.set(globalThis, "start", { capsules: [ws.client({ url: "ws://app/rpc" })], graph, Card });',
      "",
    ].join("\n"),
  );
  await Bun.write(join(copy, "src", "badge.tsx"), "export const Badge = () => null;\n");

  await Bun.write(
    join(copy, "cmds", "index.html"),
    '<!doctype html><html><head><script>window.earlyRpc = new WebSocket("/rpc");</script></head><body><script type="module" src="./browser.tsx"></script></body></html>',
  );

  return { app, copy };
}

test("the Vite plugin builds the copy with the view stamp, the stage in the entry, the graph and no early /rpc", async () => {
  const { app, copy } = await copyOfApp();
  const built = await build({
    root: join(copy, "cmds"),
    logLevel: "silent",
    configFile: false,
    plugins: [easel({ app, copy, entry: join(copy, "cmds", "browser.tsx") })],
    build: {
      write: false,
      minify: false,
      rollupOptions: { external: [/^react/, /^@tinkered\/(core|react)/, /^zod/] },
    },
  });
  if (Array.isArray(built) || !("output" in built)) throw new Error("one build output expected");

  const files = built.output.map((part) =>
    part.type === "chunk" ? part.code : String(part.source),
  );
  const all = files.join("\n");
  expect(all).toContain('"data-easel-view": "src/card.tsx#Card"');
  expect(all).toMatch(
    /easelStage\(\{\s*act: [\w$]+\.act,\s*marks: [\w$]+\.marks,\s*shown: [\w$]+\.case\s*\}\)/,
  );
  expect(all).toContain("wireLayers(");
  expect(all).toContain('label: "easel.wire"');
  expect(all).toContain('"src/card.tsx#Card"');
  expect(all).not.toContain("earlyRpc");
}, 60_000);

test("the Vite plugin refuses an entry with no capsules list", async () => {
  const { app, copy } = await copyOfApp();
  await Bun.write(join(copy, "cmds", "browser.tsx"), "export const start = 1;\n");
  const built = build({
    root: join(copy, "cmds"),
    logLevel: "silent",
    configFile: false,
    plugins: [easel({ app, copy, entry: join(copy, "cmds", "browser.tsx") })],
    build: { write: false },
  });
  await expect(built).rejects.toThrow(/easel: no "capsules: \[" in /);
}, 60_000);
