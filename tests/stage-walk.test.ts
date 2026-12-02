import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import { expect, test } from "vite-plus/test";

import { runMembers } from "@/cli/stage";
import { keyFindings } from "@/stage/check";
import { layoutKey, stageKey } from "@/stage/contract";
import type { StageMember } from "@/stage/contract";
import { membersOf } from "@/stage/members";
import { stagePost } from "@/stage/reply";

const tool = () => createScope({ capsules: [exits({ file: process.env.TINKER_EXITS })] }).ready;

test("a stage key can end in @ and a variant, and a key of the layout, which the map shows, cannot", async () => {
  await using scope = await tool();

  expect(stageKey.safeParse("lead.assets.shown@long-390x844").success).toBe(true);
  expect(stageKey.safeParse("lead.assets.shown@").success).toBe(false);
  expect(stageKey.safeParse("lead@long@phone").success).toBe(false);
  expect(layoutKey.safeParse("lead.assets.shown@long").success).toBe(false);
  const frame = {
    key: "lead.assets@long",
    screen: "assets",
    state: "shown",
    role: "lead",
    note: "",
    width: 1,
    height: 1,
  };
  expect(scope.run(keyFindings, { input: [frame] }).map((one) => one.rule)).toEqual([
    "stage/shape",
  ]);
  expect(layoutKey.safeParse("lead.assets.shown").success).toBe(true);
});

test("a frame posts go only with a path of the app: one / first, not // and not a site", () => {
  const go = (href: string) => stagePost.safeParse({ easel: "stage", kind: "go", href }).success;

  expect([
    go("/projects/p1/assets?tab=1"),
    go("//evil.test/x"),
    go("https://evil.test/x"),
    go("assets"),
  ]).toEqual([true, false, false, false]);
});

test("a member keeps the route pattern of its screen, and a screen with no path gives none", async () => {
  await using scope = await tool();
  const frame = (screen: string) => ({
    key: `lead.${screen}.shown`,
    screen,
    state: "shown",
    role: "lead",
    note: "",
    width: 1,
    height: 1,
  });
  const layout = {
    pages: [
      { name: "Project", sections: [{ name: "all", frames: [frame("assets"), frame("boot")] }] },
    ],
  };
  const members = scope.run(membersOf, {
    input: { layout, modules: {}, answers: {}, paths: { assets: "/projects/$id/assets" } },
  });

  expect(members.map((one) => one.path)).toEqual(["/projects/$id/assets", undefined]);
});

test("the members of the first variant keep their keys, and the members of each other variant add @ and its name", async () => {
  await using scope = await tool();
  const member: StageMember = {
    key: "lead.assets.shown",
    screen: "assets",
    state: "shown",
    role: "lead",
    note: "",
    width: 1,
    height: 1,
    page: "Project",
    pageOrder: 0,
    section: "all",
    sectionOrder: 0,
    order: 0,
    module: "a".repeat(64),
    replies: {},
  };
  const made = { members: [member], modules: [] };
  const keysOf = (variant: string | undefined, first: boolean) =>
    scope.run(runMembers, { input: { made, variant, first } }).map((one) => [one.key, one.variant]);

  expect(keysOf(undefined, true)).toEqual([["lead.assets.shown", undefined]]);
  expect(keysOf("base", true)).toEqual([["lead.assets.shown", "base"]]);
  expect(keysOf("long-390x844", false)).toEqual([
    ["lead.assets.shown@long-390x844", "long-390x844"],
  ]);
});
