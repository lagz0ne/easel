import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { exits } from "@tinkered/cli/test";
import { createScope, data, remoteData, rpc } from "@tinkered/core";
import { preset } from "@tinkered/core/testing";
import { afterEach, expect, test } from "vite-plus/test";
import { z } from "zod";

import { faultKinds, layerAnswer, layerFind, layerPick, layersModule } from "@/embed/layers";
import type { BoardFixture, Case, Fixture, Layers } from "@/embed/layers";
import { easelWire, missBanner, wireLayers, wireUnnamed } from "@/embed/wire";

import { provesNothingIn, until } from "./support/wait";

const closers: Array<() => unknown> = [];

afterEach(async () => {
  for (const close of closers.splice(0).reverse()) await close();
});

const cardApi = rpc({
  "card.get": { input: z.object({ id: z.string() }), output: z.object({ title: z.string() }) },
  "card.count": { input: z.object({}), output: z.object({ count: z.number() }) },
});

const cards: Fixture<typeof cardApi> = {
  api: cardApi,
  answers: {
    "card.get": {
      kem: { set: (value) => ({ ...value, title: "Kem" }) },
      signedOut: { fault: { kind: "refused", payload: { reason: "signed out" } } },
      down: { fault: { kind: "failed" } },
    },
  },
};

async function appWith(layers: Layers) {
  const wire = easelWire({ url: "ws://app/rpc" });
  const scope = await createScope({
    tags: [wireLayers(layers)],
    capsules: [exits({ file: process.env.TINKER_EXITS }), wire, cardApi({ remote: wire })],
  }).ready;
  closers.push(() => scope.close());

  return scope;
}

const errorText = (settled: { status: string; error?: unknown }) =>
  JSON.stringify(settled.status === "failed" ? settled.error : null) ?? "";

test("a fault variant gives the fault of the wire with its payload in place of an answer, so a case can show signed out or a server fault", async () => {
  const signedOut = await appWith({ fixtures: [cards], variants: { "card.get": "signedOut" } });
  const refused = await signedOut.settle(cardApi["card.get"], { input: { id: "c1" } });
  expect(refused.status).toBe("failed");
  expect(errorText(refused)).toContain("signed out");

  const down = await appWith({ fixtures: [cards], variants: { "card.get": "down" } });
  expect((await down.settle(cardApi["card.get"], { input: { id: "c1" } })).status).toBe("failed");

  const variants = cards.answers["card.get"] ?? {};
  const output = cardApi.contracts["card.get"].output;
  expect(
    await down.run(layerAnswer, {
      rawInput: { address: "card.get", output, variants, name: "signedOut" },
    }),
  ).toEqual({
    kind: "fault",
    address: "card.get",
    fault: { kind: "refused", payload: { reason: "signed out" } },
  });
});

test.each(faultKinds.options)("a fault variant of kind %s fails the call", async (kind) => {
  const faulty: Fixture<typeof cardApi> = {
    api: cardApi,
    answers: { "card.get": { one: { fault: { kind } } } },
  };
  const scope = await appWith({ fixtures: [faulty], variants: { "card.get": "one" } });

  expect((await scope.settle(cardApi["card.get"], { input: { id: "c1" } })).status).toBe("failed");
});

test("a strict case answers only the members that it names; another member fails with easel/unnamed", async () => {
  const scope = await appWith({
    fixtures: [cards],
    variants: { "card.get": "kem" },
    strict: true,
  });

  expect(await scope.run(cardApi["card.get"], { input: { id: "c1" } })).toEqual({ title: "Kem" });

  const other = await scope.settle(cardApi["card.count"], { input: {} });
  expect(other.status).toBe("failed");
  expect(errorText(other)).toContain("unnamed");
  expect(await scope.run(wireUnnamed)).toEqual(["card.count"]);
  expect(scope.run(missBanner, { input: ["card.count"] })).toEqual({ kind: "hidden" });

  const loose = await appWith({ fixtures: [cards], variants: { "card.get": "kem" } });
  expect(await loose.run(cardApi["card.count"], { input: {} })).toEqual({
    count: expect.any(Number),
  });
});

test("a case with at fixes the clock of the page: Date.now and new Date give that time, and a date with parts stays as it is", async () => {
  const scope = await appWith({ fixtures: [], variants: {} });
  const design = mkdtempSync(join(tmpdir(), "easel-gaps-"));
  closers.push(() => rmSync(design, { recursive: true, force: true }));

  const noon: Case = { route: "/", answers: {}, at: "2026-12-04T12:00:00.000Z", strict: true };
  const casePath = join(design, "noon.ts");
  await Bun.write(casePath, `export default ${JSON.stringify(noon)};\n`);
  const modulePath = join(design, "answers.ts");
  await Bun.write(
    modulePath,
    await scope.run(layersModule, {
      input: { fixtures: [], cases: { noon: casePath }, annotations: null },
    }),
  );

  const RealDate = Date;
  closers.push(() => Reflect.set(globalThis, "Date", RealDate));
  const shown = (await import(modulePath)).default;

  expect(shown).toEqual({
    case: "",
    fixtures: [],
    variants: {},
    strict: true,
    presets: [],
    act: [],
    marks: [],
  });
  expect(Date.now()).toBe(RealDate.parse("2026-12-04T12:00:00.000Z"));
  expect(new Date().toISOString()).toBe("2026-12-04T12:00:00.000Z");
  expect(new Date("2020-01-01T00:00:00.000Z").getUTCFullYear()).toBe(2020);
});

const items = data({
  label: "test.gaps.items",
  mode: "keyed",
  parse: z.object({ group: z.string(), id: z.string(), text: z.string().min(1) }),
  key: (one) => ({ group: one.group, id: one.id }),
});

const note = data({ label: "test.gaps.note", initial: "none", parse: z.string().min(1) });

const shelfCells = { items, note };

const shelfBoard = remoteData(shelfCells);

const shelf: BoardFixture<typeof shelfCells> = {
  cells: shelfCells,
  answers: {
    "items.ask": {
      two: {
        set: () => [
          { group: "x", id: "1", text: "Kem" },
          { group: "x", id: "2", text: "Bình" },
        ],
      },
    },
    note: { hello: { set: () => "Xin chào" } },
  },
};

test("a keyed board gets an ask on its watch, then the members of the variant from <key>.ask, with the fields of the part on each member", async () => {
  const wire = easelWire({ url: "ws://app/rpc" });
  const scope = await createScope({
    tags: [wireLayers({ fixtures: [shelf], variants: { "items.ask": "two", note: "hello" } })],
    capsules: [exits({ file: process.env.TINKER_EXITS }), wire, shelfBoard({ read: wire })],
  }).ready;
  closers.push(() => scope.close());

  const read = scope.resolve(shelfBoard.items.where({ group: "g" }));
  const texts = await new Promise<string[]>((done) => {
    const take = () => {
      const now = read.get();
      if (now.length > 0) done(now.map((one) => `${one.group} ${one.text}`));
    };
    read.watch(take);
    take();
  });

  expect(texts).toEqual(["g Kem", "g Bình"]);
  expect(scope.resolve(shelfBoard.note).get()).toBe("Xin chào");
});

test("a keyed board asks one time while its watch stays open, and does not ask again each 50 ms", async () => {
  const asks = { count: 0 };
  const counted: BoardFixture<typeof shelfCells> = {
    cells: shelfCells,
    answers: {
      "items.ask": {
        one: {
          set: () => {
            asks.count += 1;
            return [{ group: "x", id: "1", text: "Kem" }];
          },
        },
      },
    },
  };
  const wire = easelWire({ url: "ws://app/rpc" });
  const scope = await createScope({
    tags: [wireLayers({ fixtures: [counted], variants: { "items.ask": "one" } })],
    capsules: [exits({ file: process.env.TINKER_EXITS }), wire, shelfBoard({ read: wire })],
  }).ready;
  closers.push(() => scope.close());

  const read = scope.resolve(shelfBoard.items.where({ group: "g" }));
  closers.push(read.watch(() => undefined));
  await until(
    "the first answer of the board",
    () => read.get().length > 0,
    () => asks.count,
  );

  await provesNothingIn("a second ask of the board", () => asks.count > 1, 500);
  expect(asks.count).toBe(1);
});

test("a board fixture finds the output of a keyed cell only at <key>.ask, and of a plain cell only at its key", async () => {
  const scope = await appWith({ fixtures: [], variants: {} });
  const find = (address: string) => scope.run(layerFind, { input: { fixtures: [shelf], address } });

  expect(await find("items.ask")).toMatchObject({
    output: { "~standard": expect.any(Object) },
    variants: { two: { set: expect.any(Function) } },
  });
  expect(await find("note")).toMatchObject({
    output: { "~standard": expect.any(Object) },
    variants: { hello: { set: expect.any(Function) } },
  });
  expect(await find("items")).toBeNull();
  expect(await find("note.ask")).toBeNull();
  expect(await find("gone.ask")).toBeNull();
});

const token = data({ label: "test.gaps.token", initial: "" });

test("a case preset gives a client cell its value at start, as a signed-in token", async () => {
  const home: Case = { route: "/", answers: {}, presets: [preset(token, "stage")] };
  const scope = await createScope({
    presets: [...(home.presets ?? [])],
    capsules: [exits({ file: process.env.TINKER_EXITS })],
  }).ready;
  closers.push(() => scope.close());

  expect(scope.controller(token).get()).toBe("stage");
});

test("a case names a variant for each input of one address, so a screen that asks two ids gets two answers", async () => {
  const scope = await appWith({
    fixtures: [cards],
    variants: {
      "card.get": [
        { when: { id: "c2" }, use: "kem" },
        { when: { id: "c3" }, use: "down" },
      ],
    },
  });

  const first = await scope.run(cardApi["card.get"], { input: { id: "c1" } });
  const second = await scope.run(cardApi["card.get"], { input: { id: "c2" } });
  const third = await scope.settle(cardApi["card.get"], { input: { id: "c3" } });

  expect(first.title).not.toBe("Kem");
  expect(second.title).toBe("Kem");
  expect(third.status).toBe("failed");
});

test("a rule with no when matches each input, and the first rule that matches wins", async () => {
  const scope = await appWith({ fixtures: [], variants: {} });
  const pick = (input: unknown) =>
    scope.run(layerPick, {
      input: {
        answer: [{ when: { id: "c2", deep: { n: 1 } }, use: "kem" }, { use: "down" }],
        input,
      },
    });

  expect(pick({ id: "c2", deep: { n: 1, other: true }, more: 1 })).toBe("kem");
  expect(pick({ id: "c2", deep: { n: 2 } })).toBe("down");
  expect(
    scope.run(layerPick, {
      input: { answer: [{ when: { id: "c9" }, use: "kem" }], input: { id: "c1" } },
    }),
  ).toBe("base");
  expect(scope.run(layerPick, { input: { answer: "kem", input: null } })).toBe("kem");
  expect(scope.run(layerPick, { input: { input: null } })).toBe("base");
});
