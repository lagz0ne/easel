import { createHash } from "node:crypto";

import { bunSqlite } from "@tinkered/bun/sqlite";
import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import type { Tag } from "@tinkered/core";
import { makeTestClock, preset } from "@tinkered/core/testing";
import { afterEach, expect, test } from "vite-plus/test";

import { accessServer } from "@/access/store.server";
import { framesServer } from "@/frames/store.server";
import { nearestColor } from "@/kit/colors.server";
import { copyWork } from "@/kit/copies.server";
import { fixturesSet, textsSet } from "@/kit/ops.server";
import { runtimeNames } from "@/kit/runtime";
import type { BuiltRuntime } from "@/kit/runtime.server";
import { chartWeight, copyTrees, kitDefaults, textsTries } from "@/kit/settings";
import { saveFixtures, saveTexts } from "@/kit/store.server";

const closers: Array<() => unknown> = [];

afterEach(async () => {
  for (const close of closers.splice(0).reverse()) await close();
});

function fakeRuntime(): BuiltRuntime {
  const imports = Object.fromEntries(
    runtimeNames.map((name) => [name, `${name.replace(/^@/, "").replaceAll("/", "__")}.js`]),
  );
  const files = Object.fromEntries(Object.values(imports).map((file) => [file, "export {};"]));
  return { sha: createHash("sha256").update("fake").digest("hex"), imports, files };
}

async function alwaysRaced(tags: Tag.Bindings) {
  const saves = { texts: 0, fixtures: 0 };
  const stdout = { write: () => true };
  const server = await createScope({
    clock: makeTestClock({ now: 1_800_000_000_000 }),
    tags,
    presets: [
      preset(saveTexts, async () => {
        saves.texts += 1;
        return { kind: "stale" as const, kit: 1, rev: 1 + saves.texts };
      }),
      preset(saveFixtures, async () => {
        saves.fixtures += 1;
        return { kind: "stale" as const, kit: 1, rev: 1 + saves.fixtures };
      }),
    ],
    capsules: [
      exits({ file: process.env.TINKER_EXITS }),
      bunSqlite({ file: ":memory:" }),
      accessServer({ mode: "approve", origin: null, stdout, trusted: [], durable: false }),
      framesServer({ stdout, runtime: fakeRuntime() }),
    ],
  }).ready;
  closers.push(() => server.close());
  return { server, saves };
}

async function scope(tags: Tag.Bindings) {
  const s = await createScope({ tags, capsules: [exits({ file: process.env.TINKER_EXITS })] })
    .ready;
  closers.push(() => s.close());
  return s;
}

const texts = { "trial.start": { en: "Start the trial" } };

const fixtures = { empty: [] };

test("the kit tags keep their old defaults", () => {
  expect(kitDefaults).toEqual({ textsTries: 3, chartWeight: 2.5, copyTrees: 400 });
});

test("a texts.set with no base that loses each race saves 3 times with the default of kit.textsTries, then answers stale", async () => {
  const { server, saves } = await alwaysRaced([]);

  expect(await server.run(textsSet, { input: { texts } })).toMatchObject({ kind: "stale" });
  expect(saves.texts).toBe(kitDefaults.textsTries);
});

test("the tag kit.textsTries at 5 makes a texts.set and a fixtures.set with no base save 5 times before they answer stale", async () => {
  const { server, saves } = await alwaysRaced([textsTries(5)]);

  expect(await server.run(textsSet, { input: { texts } })).toMatchObject({ kind: "stale" });
  expect(await server.run(fixturesSet, { input: { cell: "flow.rows", fixtures } })).toMatchObject({
    kind: "stale",
  });
  expect(kitDefaults.textsTries).not.toBe(5);
  expect(saves).toEqual({ texts: 5, fixtures: 5 });
});

const near = {
  color: { type: "oklab" as const, l: 0.54, a: 0, b: 0, alpha: 1 },
  colors: [
    { name: "chart-1", lab: { l: 0.5, a: 0, b: 0 } },
    { name: "destructive", lab: { l: 0.6, a: 0, b: 0 } },
  ],
};

test("the nearest color fix takes a semantic color over a nearer chart color with the default of kit.chartWeight", async () => {
  const plain = await scope([]);

  expect(plain.run(nearestColor, { input: near })).toBe("destructive");
});

test("the tag kit.chartWeight at 1 makes the distance to a chart color count as much as any other, so the nearer chart color wins", async () => {
  const even = await scope([chartWeight(1)]);

  expect(kitDefaults.chartWeight).not.toBe(1);
  expect(even.run(nearestColor, { input: near })).toBe("chart-1");
});

const pages = ["<p>one</p>", "<p>two</p>", "<p>three</p>"];

test("with the default of kit.copyTrees, the copy work keeps the tree of each of 3 pages", async () => {
  const plain = await scope([]);
  const work = plain.resolve(copyWork);

  const first = work.treeOf(pages[0] ?? "");
  for (const html of pages) work.treeOf(html);
  expect(work.treeOf(pages[0] ?? "")).toBe(first);
});

test("the tag kit.copyTrees at 1 makes the copy work drop its trees when it holds more than 1", async () => {
  const small = await scope([copyTrees(1)]);
  const work = small.resolve(copyWork);

  const first = work.treeOf(pages[0] ?? "");
  for (const html of pages) work.treeOf(html);
  expect(kitDefaults.copyTrees).not.toBe(1);
  expect(work.treeOf(pages[0] ?? "")).not.toBe(first);
  expect(work.treeOf(pages[0] ?? "")).toEqual(first);
});
