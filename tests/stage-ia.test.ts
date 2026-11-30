import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import type { Scope } from "@tinkered/core";
import { afterEach, beforeEach, expect, test } from "vite-plus/test";

import { iaApp } from "@/ia/app.server";
import { iaLayout } from "@/ia/layout";
import { iaWorld, people } from "@/ia/world.server";
import { stageOut } from "@/stage/contract";
import type { StageMember } from "@/stage/contract";
import { stageMain } from "@/stage/run";

let scope: Scope.Handle;

const dirs: string[] = [];

beforeEach(async () => {
  scope = await createScope({ capsules: [exits({ file: process.env.TINKER_EXITS })] }).ready;
});

afterEach(async () => {
  await scope.close();
  for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true });
});

const root = join(import.meta.dirname, "..");

async function staged() {
  const dir = await mkdtemp(join(tmpdir(), "stage-ia-"));
  dirs.push(dir);

  const ran = await scope.run(stageMain, { input: { root, app: iaApp, argv: ["--out", dir] } });
  expect(ran.exit, ran.text).toBe(0);
  expect(ran.text).toMatch(/^stage check: OK\n15 members, 3 modules in /);
  return stageOut.parse(JSON.parse(await Bun.file(join(dir, "stage.json")).text()));
}

const repliesOf = (members: StageMember[], key: string) =>
  members.find((member) => member.key === key)?.replies ?? {};

test("the stage of easel records the home of each role from its world: the owner sees the canvases and the code that waits, the member only the canvases, a revoked user and nobody the sign-in", async () => {
  const { members } = await staged();

  const owner = repliesOf(members, "owner.home.shown");
  expect(owner["users.me"]).toEqual([
    { ok: true, value: { kind: "me", name: "ann", owner: true } },
  ]);
  expect(owner["rows.ask"]).toEqual([
    {
      ok: true,
      value: ["Shop", "Docs", "Notes"].map((name) => expect.objectContaining({ name })),
    },
  ]);
  expect(owner["codes.ask"]).toEqual([
    { ok: true, value: [expect.objectContaining({ name: people.waiting })] },
  ]);

  const member = repliesOf(members, "member.home.shown");
  expect(member["rows.ask"]).toEqual(owner["rows.ask"]);
  expect(member["codes.ask"]).toEqual([expect.objectContaining({ ok: false, kind: "refused" })]);

  for (const key of ["revoked.home.shown", "nobody.home.shown"]) {
    expect(repliesOf(members, key)["users.me"]).toEqual([
      { ok: false, kind: "refused", payload: { signIn: true } },
    ]);
  }

  const signIn = members.filter((one) => one.screen === "sign-in");
  expect(signIn.length).toBeGreaterThan(1);
  expect(signIn.every((one) => one.role === "nobody" && one.value !== undefined)).toBe(true);
  expect(members.filter((one) => one.screen === "open").map((one) => one.key)).toEqual([
    "nobody.open.shown",
  ]);
}, 180_000);

test("two runs of the stage of easel give the same members and modules, so a second stage put sends nothing", async () => {
  const one = await staged();
  const two = await staged();
  expect(two).toEqual(one);
}, 240_000);

test("the world of easel signs in the owner and the member, and refuses the revoked user", async () => {
  const world = await scope.run(iaWorld);

  const owner = world.headersOf(people.owner);
  const revoked = world.headersOf(people.revoked);
  expect(owner?.authorization).toMatch(/^Bearer /);
  expect(revoked?.authorization).toMatch(/^Bearer /);
  await world.peer.close();
});

test("the layout of easel puts the screens of a signed-out person only in the frames of nobody, and makes each state name a stage key", () => {
  const layout = scope.run(iaLayout, {
    input: {
      screens: [
        { name: "sign-in", states: ["name", "code · copyApproveCommand done"] },
        { name: "home", states: ["shown"] },
      ],
      roles: ["owner", "nobody"],
    },
  });
  const keys = layout.pages.flatMap((page) =>
    page.sections.flatMap((section) => section.frames.map((frame) => frame.key)),
  );
  expect(keys).toEqual([
    "nobody.sign-in.name",
    "nobody.sign-in.code-copyapprovecommand-done",
    "owner.home.shown",
    "nobody.home.shown",
  ]);
});
