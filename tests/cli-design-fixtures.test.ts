import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import { afterEach, expect, test } from "vite-plus/test";

import { cli } from "@/cli";
import { designHome, designRun } from "@/cli/design";

const closers: Array<() => unknown> = [];

afterEach(async () => {
  for (const close of closers.splice(0).reverse()) await close();
});

const cards = [
  "const output = {",
  '  "~standard": {',
  "    validate: (value) =>",
  '      typeof value?.title === "string" && value.title.length > 0',
  "        ? { value }",
  '        : { issues: [{ message: "a text of 1 or more", path: ["title"] }] },',
  '    jsonSchema: { output: () => ({ type: "object", properties: { title: { type: "string" } } }) },',
  "  },",
  "};",
  "",
  "export default {",
  '  api: { contracts: { "card.get": { output } } },',
  "  answers: {",
  '    "card.get": {',
  '      long: { set: (value) => ({ ...value, title: "Bình giữ nhiệt" }) },',
  '      empty: { from: "long", set: (value) => ({ ...value, title: "" }) },',
  "    },",
  '    "card.gone": { one: { set: (value) => value } },',
  "  },",
  "};",
  "",
].join("\n");

const home =
  'export default { route: "/", answers: { "card.get": "long", "card.list": "full" } };\n';

async function appWith(files: Readonly<Record<string, string>>) {
  const app = mkdtempSync(join(tmpdir(), "easel-fixture-"));
  closers.push(() => rmSync(app, { recursive: true, force: true }));
  for (const [path, text] of Object.entries(files)) {
    await Bun.write(join(app, "design", path), text);
  }

  const out: string[] = [];
  const err: string[] = [];
  const scope = await createScope({
    tags: [designHome(app)],
    capsules: [
      exits({ file: process.env.TINKER_EXITS }),
      cli({
        stdout: { write: (chunk: string) => out.push(chunk) },
        stderr: { write: (chunk: string) => err.push(chunk) },
        json: false,
        server: "https://easel.test",
        hosts: join(app, "hosts.json"),
      }),
    ],
  }).ready;
  closers.push(() => scope.close());

  return {
    app,
    fixture: (
      act: { kind: "list" } | { kind: "check" } | { kind: "new"; area: string; api: string },
    ) => scope.run(designRun, { input: { kind: "fixture", act } }),
    out: () => out.splice(0).join(""),
    err: () => err.splice(0).join(""),
  };
}

test("easel fixture check gives one line for each bad answer and each unknown variant of a case, checks a base only when a case names it, and exits 1", async () => {
  const a = await appWith({
    "fixtures/cards.ts": cards,
    "fixtures/bad.ts": "export default 3;\n",
    "cases/home.ts": home,
  });

  expect(await a.fixture({ kind: "check" })).toBe(1);
  expect(a.err().split("\n")).toEqual([
    "fixture check: 2 fixtures, 1 cases, 3 answers, 4 bad",
    "design/fixtures/bad.ts:1 easel/fixture its default export is not { api, answers }",
    "design/fixtures/cards.ts:16 easel/answer card.get empty title a text of 1 or more",
    "design/fixtures/cards.ts:18 easel/answer card.gone the api has no such address",
    "design/cases/home.ts:1 easel/case home: card.list has no variant full",
    "",
  ]);
});

test("easel fixture check of good layers says 0 bad and exits 0", async () => {
  const good = cards
    .replace('title: "" }', 'title: "Kem" }')
    .replace('    "card.gone": { one: { set: (value) => value } },\n', "");
  const a = await appWith({
    "fixtures/cards.ts": good,
    "cases/home.ts": home.replace('"card.get": "long", "card.list": "full"', '"card.get": "base"'),
  });

  expect(await a.fixture({ kind: "check" })).toBe(0);
  expect(a.out()).toBe("fixture check: 1 fixtures, 1 cases, 3 answers, 0 bad\n");
});

test("easel fixture list names each address with its variants, and each case", async () => {
  const a = await appWith({ "fixtures/cards.ts": cards, "cases/home.ts": home });

  expect(await a.fixture({ kind: "list" })).toBe(0);
  expect(a.out()).toBe(
    [
      "design/fixtures/cards.ts  card.get  base long empty",
      "design/fixtures/cards.ts  card.gone  base one",
      "case home  /  2 answers",
      "",
    ].join("\n"),
  );

  const empty = await appWith({});
  expect(await empty.fixture({ kind: "list" })).toBe(0);
  expect(empty.out()).toBe("no fixtures and no cases in design/. Run easel fixture new.\n");
});

test("easel fixture check finds a cell with no parse schema, and takes each answer of it, as it has no shape to check", async () => {
  const a = await appWith({
    "fixtures/orders.ts": [
      "export default {",
      '  cells: { orders: { mode: "keyed", parse: undefined, keyed: {} } },',
      '  answers: { "orders.ask": { none: { set: () => [] } } },',
      "};",
      "",
    ].join("\n"),
    "cases/home.ts": 'export default { route: "/", answers: { "orders.ask": "none" } };\n',
  });

  expect(await a.fixture({ kind: "check" })).toBe(0);
  expect(a.out()).toBe("fixture check: 1 fixtures, 1 cases, 1 answers, 0 bad\n");
});

test("easel fixture new writes a fixture for one api, and refuses a second time", async () => {
  const a = await appWith({});
  const asked = { kind: "new" as const, area: "projects", api: "@/project/contract#projectApi" };

  expect(await a.fixture(asked)).toBe(0);
  expect(a.out()).toBe("fixture new: design/fixtures/projects.ts\n");
  expect(await Bun.file(join(a.app, "design", "fixtures", "projects.ts")).text()).toBe(
    [
      'import type { Fixture } from "easel/embed";',
      "",
      'import { projectApi } from "@/project/contract";',
      "",
      "export default { api: projectApi, answers: {} } satisfies Fixture<typeof projectApi>;",
      "",
    ].join("\n"),
  );

  expect(await a.fixture(asked)).toBe(1);
  expect(a.err()).toBe("fixture new: design/fixtures/projects.ts is there. Edit it.\n");
});
