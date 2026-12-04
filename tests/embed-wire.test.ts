import { exits } from "@tinkered/cli/test";
import { createScope, data, remoteData, rpc } from "@tinkered/core";
import { afterEach, expect, test } from "vite-plus/test";
import { z } from "zod";

import { ws } from "@/embed/client";
import { easelWire, wireAnswers, wireReset } from "@/embed/wire";
import type { WireAnswers } from "@/embed/wire";

const closers: Array<() => unknown> = [];

afterEach(async () => {
  for (const close of closers.splice(0).reverse()) await close();
});

const cardApi = rpc({
  "card.get": {
    input: z.object({ id: z.string() }),
    output: z.object({ title: z.string() }),
  },
});

const shelf = data<string[]>({ label: "test.shelf", initial: [], parse: z.array(z.string()) });

const shelfBoard = remoteData({ shelf });

async function appWith(answers: WireAnswers) {
  const wire = easelWire({ url: "ws://app/rpc", connect: "eager" });
  const cards = cardApi({ remote: wire });
  const board = shelfBoard({ read: wire });

  const scope = await createScope({
    tags: [wireAnswers(answers)],
    capsules: [exits({ file: process.env.TINKER_EXITS }), wire, cards, board],
  }).ready;
  closers.push(() => scope.close());

  return { scope };
}

test("the import of @tinkered/bun/client in the copy gives the easel wire, and its reset changes nothing", async () => {
  expect(ws.client).toBe(easelWire);

  const { scope } = await appWith({});
  expect(await scope.run(wireReset)).toBeUndefined();
});

test("a run of a contract member gets the answer of the case, through the rpc capsule of the app", async () => {
  const shelfAddress = shelfBoard.addresses[0] ?? "";
  const { scope } = await appWith({ "card.get": { title: "Hội An" }, [shelfAddress]: [] });

  expect(await scope.run(cardApi["card.get"], { input: { id: "c1" } })).toEqual({
    title: "Hội An",
  });
});

test("a member with no answer fails with missing and names easel/no-answer, and a bad answer fails the contract check", async () => {
  const shelfAddress = shelfBoard.addresses[0] ?? "";
  const none = await appWith({ [shelfAddress]: [] });
  const missing = await none.scope.settle(cardApi["card.get"], { input: { id: "c1" } });
  expect(missing.status).toBe("failed");
  expect(JSON.stringify(missing.status === "failed" ? missing.error : null)).toContain("no-answer");

  const bad = await appWith({ "card.get": { title: 3 }, [shelfAddress]: [] });
  const wrong = await bad.scope.settle(cardApi["card.get"], { input: { id: "c1" } });
  expect(wrong.status).toBe("failed");
});

test("a watch of remoteData gets the answer of the case, and holds until the scope closes", async () => {
  const shelfAddress = shelfBoard.addresses[0] ?? "";
  const { scope } = await appWith({ [shelfAddress]: ["Bình", "Tai nghe"] });

  expect(scope.resolve(shelfBoard.shelf).get()).toEqual(["Bình", "Tai nghe"]);
});
