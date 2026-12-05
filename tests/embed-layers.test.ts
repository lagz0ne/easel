import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { exits } from "@tinkered/cli/test";
import { createScope, rpc } from "@tinkered/core";
import { afterEach, expect, test } from "vite-plus/test";
import { z } from "zod";

import { layerAnswer, layerChain, layersModule } from "@/embed/layers";
import type { Case, Fixture } from "@/embed/layers";
import { designLayers } from "@/embed/walk.server";
import { easelWire, wireLayers } from "@/embed/wire";

const closers: Array<() => unknown> = [];

afterEach(async () => {
  for (const close of closers.splice(0).reverse()) await close();
});

const cardApi = rpc({
  "card.list": {
    input: z.object({}),
    output: z.object({
      cards: z.array(z.object({ title: z.string().min(1) })),
      sha: z.string().regex(/^[0-9a-f]{8}$/),
    }),
  },
});

const cards: Fixture<typeof cardApi> = {
  api: cardApi,
  answers: {
    "card.list": {
      fixed: { set: (base) => ({ ...base, sha: "0a1b2c3d" }) },
      three: {
        from: "fixed",
        set: (value) => ({
          ...value,
          cards: [{ title: "Bình" }, { title: "Tai nghe" }, { title: "Kem" }],
        }),
      },
      none: { from: "three", set: (value) => ({ ...value, cards: [] }) },
      broken: { from: "fixed", set: (value) => ({ ...value, cards: [{ title: "" }] }) },
      round: { from: "again", set: (value) => value },
      again: { from: "round", set: (value) => value },
    },
  },
};

const output = cardApi.contracts["card.list"].output;

const variants = cards.answers["card.list"] ?? {};

async function scopeOf(fixtures: unknown[] = [], chosen: Readonly<Record<string, string>> = {}) {
  const wire = easelWire({ url: "ws://app/rpc" });
  const scope = await createScope({
    tags: [wireLayers({ fixtures, variants: chosen })],
    capsules: [exits({ file: process.env.TINKER_EXITS }), wire, cardApi({ remote: wire })],
  }).ready;
  closers.push(() => scope.close());

  return scope;
}

test("a variant starts from the base or from another variant, so the layers compound", async () => {
  const scope = await scopeOf();
  const note = z.object({ text: z.string() });
  expect(
    await scope.run(layerAnswer, {
      rawInput: { address: "note.get", output: note, variants: {}, name: "base" },
    }),
  ).toEqual({ kind: "answer", value: { text: expect.any(String) } });

  const ask = (name: string) =>
    scope.run(layerAnswer, { rawInput: { address: "card.list", output, variants, name } });

  expect(await ask("fixed")).toMatchObject({ kind: "answer", value: { sha: "0a1b2c3d" } });
  expect(await ask("three")).toMatchObject({
    kind: "answer",
    value: { sha: "0a1b2c3d", cards: [{ title: "Bình" }, { title: "Tai nghe" }, { title: "Kem" }] },
  });
  expect(await ask("none")).toMatchObject({
    kind: "answer",
    value: { sha: "0a1b2c3d", cards: [] },
  });
});

test("a layer that breaks the contract, a loop, an unknown variant and a base that the walk cannot make each give a bad answer with its lines", async () => {
  const scope = await scopeOf();
  const ask = (name: string) =>
    scope.run(layerAnswer, { rawInput: { address: "card.list", output, variants, name } });

  expect(await ask("broken")).toEqual({
    kind: "bad",
    address: "card.list",
    issues: [expect.stringMatching(/^broken cards\.0\.title /)],
  });
  expect(await ask("round")).toEqual({
    kind: "bad",
    address: "card.list",
    issues: ["variant round: loop"],
  });
  expect(await ask("gone")).toEqual({
    kind: "bad",
    address: "card.list",
    issues: ["variant gone: unknown"],
  });
  expect(await ask("base")).toEqual({
    kind: "bad",
    address: "card.list",
    issues: [expect.stringMatching(/^sha /)],
  });

  const bare = { "~standard": { validate: (value: unknown) => ({ value }) } };
  expect(
    await scope.run(layerAnswer, {
      input: { address: "a.bare", output: bare, variants: {}, name: "base" },
    }),
  ).toEqual({
    kind: "bad",
    address: "a.bare",
    issues: ["no JSON schema"],
  });

  expect(await scope.run(layerChain, { rawInput: { variants, name: "none" } })).toEqual({
    kind: "chain",
    names: ["fixed", "three", "none"],
  });
});

test("the wire answers a member from the variant that the case names, and a bad layer fails with its lines", async () => {
  const good = await scopeOf([cards], { "card.list": "three" });
  expect(await good.run(cardApi["card.list"], { input: {} })).toMatchObject({
    cards: [{ title: "Bình" }, { title: "Tai nghe" }, { title: "Kem" }],
  });

  const bad = await scopeOf([cards], { "card.list": "broken" });
  const failed = await bad.settle(cardApi["card.list"], { input: {} });
  expect(failed.status).toBe("failed");
  expect(JSON.stringify(failed.status === "failed" ? failed.error : null)).toContain("bad-answer");
});

test("the answers module imports each fixture, each case and the annotations, and picks the case of ?easel-case", async () => {
  const scope = await scopeOf();
  const code = await scope.run(layersModule, {
    input: {
      fixtures: ["/d/fixtures/cards.ts"],
      cases: { home: "/d/cases/home.ts", empty: "/d/cases/empty.ts" },
      annotations: "/d/annotations.json",
    },
  });

  expect(code).toContain('import annotations from "/d/annotations.json";');
  expect(code).toContain('import fixture0 from "/d/fixtures/cards.ts";');
  expect(code).toContain('const cases = { "empty": case0, "home": case1 };');
  expect(code).toContain('const chosen = asked ?? kept ?? "empty";');
  expect(code).toContain(
    'export default { case: asked ?? kept ?? "", fixtures: [fixture0], variants: shown?.answers ?? {}, strict: shown?.strict === true, presets: shown?.presets ?? [], act: shown?.act ?? [], marks: annotations.map((one) => one.id) };',
  );
});

test("a frame that the app loads again with no ?easel-case keeps its case through window.name, so a sign-in redirect does not take the answers of another case", async () => {
  const scope = await scopeOf();
  const design = mkdtempSync(join(tmpdir(), "easel-chosen-"));
  closers.push(() => rmSync(design, { recursive: true, force: true }));
  closers.push(() => Reflect.deleteProperty(globalThis, "name"));
  closers.push(() => Reflect.deleteProperty(globalThis, "location"));
  const home: Case = { route: "/", answers: { "card.list": "three" } };
  const empty: Case = { route: "/", answers: { "card.list": "none" } };
  await Bun.write(join(design, "home.ts"), `export default ${JSON.stringify(home)};\n`);
  await Bun.write(join(design, "empty.ts"), `export default ${JSON.stringify(empty)};\n`);
  const code = await scope.run(layersModule, {
    input: {
      fixtures: [],
      cases: { home: join(design, "home.ts"), empty: join(design, "empty.ts") },
      annotations: null,
    },
  });
  const shownShape = z.object({ case: z.string(), variants: z.record(z.string(), z.string()) });
  const load = async (file: string) => {
    await Bun.write(join(design, file), code);
    const loaded: unknown = await import(join(design, file));
    return shownShape.parse(z.object({ default: z.unknown() }).parse(loaded).default);
  };

  Reflect.set(globalThis, "location", { search: "?easel-case=empty" });
  expect(await load("first.mjs")).toEqual({ case: "empty", variants: { "card.list": "none" } });
  expect(Reflect.get(globalThis, "name")).toBe("easel-case:empty");

  Reflect.set(globalThis, "location", { search: "?next=%2Fdevice" });
  expect(await load("after-redirect.mjs")).toEqual({
    case: "empty",
    variants: { "card.list": "none" },
  });

  Reflect.set(globalThis, "name", "");
  expect(await load("no-case.mjs")).toEqual({ case: "", variants: { "card.list": "none" } });
});

test("the design part lists its fixtures and cases, and a design part with none gives empty lists", async () => {
  const scope = await scopeOf();
  const design = mkdtempSync(join(tmpdir(), "easel-layers-"));
  closers.push(() => rmSync(design, { recursive: true, force: true }));

  expect(await scope.run(designLayers, { input: design })).toEqual({
    fixtures: [],
    cases: {},
    annotations: null,
  });

  const home: Case = { route: "/", answers: { "card.list": "three" } };
  await Bun.write(join(design, "fixtures", "cards.ts"), "export default {};\n");
  await Bun.write(join(design, "cases", "home.ts"), `export default ${JSON.stringify(home)};\n`);
  await Bun.write(join(design, "cases", "notes.md"), "not a case\n");
  await Bun.write(join(design, "annotations.json"), "[]\n");
  expect(await scope.run(designLayers, { input: design })).toEqual({
    fixtures: [join(design, "fixtures", "cards.ts")],
    cases: { home: join(design, "cases", "home.ts") },
    annotations: join(design, "annotations.json"),
  });
});
