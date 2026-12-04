import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { exits } from "@tinkered/cli/test";
import { createScope, rpc } from "@tinkered/core";
import { afterEach, expect, test } from "vite-plus/test";
import { z } from "zod";

import { faultKinds, layerAnswer, layersModule } from "@/embed/layers";
import type { Case, Fixture, Layers } from "@/embed/layers";
import { easelWire, wireLayers } from "@/embed/wire";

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
    await scope.run(layersModule, { input: { fixtures: [], cases: { noon: casePath } } }),
  );

  const RealDate = Date;
  closers.push(() => Reflect.set(globalThis, "Date", RealDate));
  const shown = (await import(modulePath)).default;

  expect(shown).toEqual({ fixtures: [], variants: {}, strict: true });
  expect(Date.now()).toBe(RealDate.parse("2026-12-04T12:00:00.000Z"));
  expect(new Date().toISOString()).toBe("2026-12-04T12:00:00.000Z");
  expect(new Date("2020-01-01T00:00:00.000Z").getUTCFullYear()).toBe(2020);
});
