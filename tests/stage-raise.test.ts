import { createHash, randomBytes } from "node:crypto";

import { bunSqlite } from "@tinkered/bun/sqlite";
import { operation } from "@tinkered/core";
import { afterEach, expect, test } from "vite-plus/test";
import { z } from "zod";

import { access } from "@/access";
import { queue } from "@/queue";
import { maxOpen } from "@/queue/contract";
import { raiseQuestion } from "@/queue/store.server";
import type { ApplyInput, StageMember } from "@/stage/contract";
import { planApply } from "@/stage/ops.server";
import { stageServer } from "@/stage/store.server";

import type { Client, Server } from "./support/queue";
import { boot, client, closers, newKey, sharedFlow, viewer } from "./support/queue";

afterEach(async () => {
  for (const close of closers.splice(0).reverse()) await close();
});

const stageWrite = operation({
  label: "test.stageWrite",
  input: z.custom<ApplyInput>(),
  depends: { connection: bunSqlite.connection, planApply },
  run: async ({ connection, planApply }, { input }) => {
    const db = connection.db.$client;
    return db.transaction(() => planApply.run({ input: { write: input, db } }))().answer;
  },
});

const homeCode = "export const screen = 'home';";
const home = { name: createHash("sha256").update(homeCode).digest("hex"), code: homeCode };

function member(key: string, extra: Partial<StageMember> = {}): StageMember {
  return {
    key,
    screen: "home",
    state: "shown",
    role: "owner",
    note: "",
    width: 1024,
    height: 768,
    page: "First visit",
    pageOrder: 0,
    section: "Home",
    sectionOrder: 0,
    order: 0,
    module: home.name,
    replies: {},
    ...extra,
  };
}

const firstStage: ApplyInput = {
  canvas: "flow",
  base: 0,
  set: [member("owner.home"), member("newcomer.home", { role: "newcomer", order: 1 })],
  drop: [],
  allowDrop: false,
  modules: [home],
};

async function stagedFlow(agreement = false) {
  const srv = await boot(":memory:", [], { extra: [stageServer], agreement });
  const flow = await sharedFlow(srv);
  expect(await srv.server.run(stageWrite, { input: firstStage })).toMatchObject({
    kind: "applied",
    rev: 1,
  });
  return { srv, ...flow };
}

async function agentOf(srv: Server, owner: Client) {
  const token = randomBytes(32).toString("base64url");
  const digest = createHash("sha256").update(token).digest("hex");
  const made = await owner.scope.run(access.owner["users.add"], { input: { name: "bot", digest } });
  expect(made.kind).toBe("added");
  return client(srv.server, { token });
}

const options = ["Keep the code", "Take the design"];

const raiseOn = (agent: Client, stage = "owner.home", key = newKey()) =>
  agent.scope.run(queue.api["request.raise"], {
    input: {
      canvas: "flow",
      stage,
      x: 24,
      y: 24,
      text: "The design has a third tab.",
      options,
      key,
    },
  });

async function raisedFlow(agreement = false) {
  const flow = await stagedFlow(agreement);
  const bot = await agentOf(flow.srv, flow.a);
  return { ...flow, bot };
}

test("an agent raises a conflict on a stage frame: a question with the options, not in the queue (SR6, AgentRaises)", async () => {
  const { bot } = await raisedFlow();

  expect(await raiseOn(bot)).toEqual({ kind: "raised", n: 1 });
  expect((await bot.list()).requests[0]).toMatchObject({
    n: 1,
    frameId: null,
    stageKey: "owner.home",
    stageRev: 1,
    x: 24,
    y: 24,
    author: "bot",
    status: "asking",
    tries: 0,
  });
  expect(await bot.next()).toEqual({ kind: "empty" });
});

test("a raise on a stage key that the canvas does not have answers gone; the same client key twice gives the same request", async () => {
  const { bot } = await raisedFlow();
  expect(await raiseOn(bot, "nobody.home")).toEqual({ kind: "gone" });

  const key = newKey();
  expect(await raiseOn(bot, "owner.home", key)).toEqual({ kind: "raised", n: 1 });
  expect(await raiseOn(bot, "owner.home", key)).toEqual({ kind: "raised", n: 1 });
  expect((await bot.list()).requests).toHaveLength(1);
});

test(
  `a raise on a canvas with ${maxOpen} open requests answers full, and nothing is saved`,
  { timeout: 30_000 },
  async () => {
    const { bot } = await raisedFlow();
    for (let i = 1; i <= maxOpen; i++) expect(await raiseOn(bot)).toEqual({ kind: "raised", n: i });

    expect(await raiseOn(bot)).toEqual({ kind: "full" });
    expect((await bot.list({ canvas: "flow" })).requests).toHaveLength(maxOpen);
  },
);

test("only an owner decides a raised request: an answer or a close of a member or a viewer answers notPerson and writes nothing (SR7)", async () => {
  const { srv, link, bot } = await raisedFlow();
  const bo = await viewer(srv, link, "Bo");
  await raiseOn(bot);

  expect(await bot.answer("flow", 1, "Take the design.", 1)).toEqual({ kind: "notPerson" });
  expect(await bot.close("flow", 1)).toEqual({ kind: "notPerson" });
  expect(await bo.answer("flow", 1, "Keep the code.", 0)).toEqual({ kind: "notPerson" });
  expect(await bo.close("flow", 1)).toEqual({ kind: "notPerson" });
  expect((await bot.list()).requests[0]).toMatchObject({ status: "asking" });
});

test("the answer of the owner is the decision and the agreement: the request waits, and the agent gets the conflict, the options and the pick (SR7)", async () => {
  const { a, bot } = await raisedFlow(true);
  await raiseOn(bot);

  expect(await a.answer("flow", 1, "Take the design.", 1)).toEqual({ kind: "answered" });
  const got = await bot.next();
  if (got.kind !== "claimed") throw new Error(got.kind);
  expect(got.stage?.key).toBe("owner.home");
  expect(got.messages.map((m) => [m.kind, m.from])).toEqual([
    ["ask", "bot"],
    ["question", "bot"],
    ["answer", "ann"],
  ]);
  expect(got.messages[1]).toMatchObject({ text: raiseQuestion, options });
  expect(got.messages[2]).toMatchObject({ option: 1 });
  expect(got.messages[2]?.text).toContain("Take the design.");
});

test("the owner closes a raised request to set it aside", async () => {
  const { a, bot } = await raisedFlow();
  await raiseOn(bot);

  expect(await a.close("flow", 1, "Not now.")).toEqual({ kind: "closed" });
  expect((await bot.list()).requests[0]).toMatchObject({ status: "closed" });
});
