import { createHash } from "node:crypto";

import { bunSqlite } from "@tinkered/bun/sqlite";
import { operation } from "@tinkered/core";
import { afterEach, expect, test } from "vite-plus/test";
import { z } from "zod";

import { queue } from "@/queue";
import type { ApplyInput, StageMember } from "@/stage/contract";
import { planApply } from "@/stage/ops.server";
import { stageServer } from "@/stage/store.server";

import type { Client, Server } from "./support/queue";
import { boot, claimOf, closers, newKey, sharedFlow, viewer } from "./support/queue";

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

const changedStage: ApplyInput = {
  ...firstStage,
  base: 1,
  modules: [],
  set: [member("owner.home", { note: "two canvases" })],
};

const droppedStage: ApplyInput = {
  ...firstStage,
  base: 2,
  modules: [],
  set: [],
  drop: ["owner.home"],
  allowDrop: true,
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

const writeStage = (srv: Server, input: ApplyInput) => srv.server.run(stageWrite, { input });

const addOnStage = (tab: Client, stage: string, canvas = "flow", key = newKey()) =>
  tab.scope.run(queue.viewer["request.add"], {
    input: { canvas, frameId: null, version: null, stage, x: 40, y: 60, text: "Move it up.", key },
  });

test("a request on a stage frame is added with the stage key and the stage rev, with no frame and no page (SR1, stage-pin)", async () => {
  const { a } = await stagedFlow();

  expect(await addOnStage(a, "owner.home")).toEqual({ kind: "added", n: 1 });
  const { requests } = await a.list();
  expect(requests).toHaveLength(1);
  expect(requests[0]).toMatchObject({
    n: 1,
    frameId: null,
    version: null,
    page: null,
    stageKey: "owner.home",
    stageRev: 1,
    x: 40,
    y: 60,
    status: "open",
  });
});

test("an add on a stage key that the canvas does not have answers gone and saves nothing (AnAddOnAGoneKeySavesNothing)", async () => {
  const { srv, a } = await stagedFlow();
  expect(await addOnStage(a, "nobody.home")).toEqual({ kind: "gone" });

  await writeStage(srv, changedStage);
  await writeStage(srv, droppedStage);
  expect(await addOnStage(a, "owner.home")).toEqual({ kind: "gone" });
  expect((await a.list()).requests).toEqual([]);
});

test("a stage write never moves a pin: a change of the member and a drop of its key keep the stage key, the rev of the add and the place (APinKeepsItsPlace)", async () => {
  const { srv, a } = await stagedFlow();
  expect(await addOnStage(a, "owner.home")).toEqual({ kind: "added", n: 1 });
  const pin = { stageKey: "owner.home", stageRev: 1, x: 40, y: 60, status: "open" };

  expect(await writeStage(srv, changedStage)).toMatchObject({ kind: "applied", rev: 2 });
  expect((await a.list()).requests[0]).toMatchObject(pin);

  expect(await writeStage(srv, droppedStage)).toMatchObject({ kind: "applied", rev: 3 });
  expect((await a.list()).requests[0]).toMatchObject(pin);
});

test("next gives the agent the stage frame: the key, its screen, state and role, the rev of the add and the rev now (TheAgentGetsTheKeyOfThePin, SR3)", async () => {
  const { srv, a } = await stagedFlow();
  await addOnStage(a, "owner.home");
  await writeStage(srv, changedStage);

  const got = await a.next();
  claimOf(got);
  if (got.kind !== "claimed") throw new Error(got.kind);
  expect(got.frame).toBeNull();
  expect(got.frames).toBeNull();
  expect(got.saw).toBeNull();
  expect(got.stage).toEqual({
    key: "owner.home",
    rev: 1,
    revNow: 2,
    member: { screen: "home", state: "shown", role: "owner", page: "First visit" },
  });
  expect(got.note).toContain("stage frame owner.home");
});

test("next on a request whose stage key a write dropped gives the key with no member", async () => {
  const { srv, a } = await stagedFlow();
  await addOnStage(a, "owner.home");
  await writeStage(srv, changedStage);
  await writeStage(srv, droppedStage);

  const got = await a.next();
  if (got.kind !== "claimed") throw new Error(got.kind);
  expect(got.stage).toEqual({ key: "owner.home", rev: 1, revNow: 3, member: null });
});

test("a request on a frame or on the canvas has no stage", async () => {
  const { a, id } = await stagedFlow();
  await a.add("flow", id);
  await a.add("flow", null);

  const first = await a.next();
  const second = await a.next();
  if (first.kind !== "claimed" || second.kind !== "claimed") throw new Error("not claimed");
  expect([first.stage, second.stage]).toEqual([null, null]);
  expect([first.request.stageKey, second.request.stageKey]).toEqual([null, null]);
});

test("with the agreement on, a request of a viewer on a stage frame starts no work until the owner agrees (SR5)", async () => {
  const { srv, a, link } = await stagedFlow(true);
  const bo = await viewer(srv, link, "Bo");

  expect(await addOnStage(bo, "owner.home")).toEqual({ kind: "added", n: 1 });
  expect(await a.next()).toEqual({ kind: "empty" });

  expect(await a.agree("flow", 1)).toEqual({ kind: "agreed" });
  const got = await a.next();
  if (got.kind !== "claimed") throw new Error(got.kind);
  expect(got.stage?.key).toBe("owner.home");
});
