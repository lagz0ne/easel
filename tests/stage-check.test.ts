import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import type { Scope } from "@tinkered/core";
import { afterEach, beforeEach, expect, test } from "vite-plus/test";

import { findingText, stageCheck } from "@/stage/check";
import type { CheckInput } from "@/stage/check";
import type { StageMember } from "@/stage/contract";
import { memberHashOf } from "@/stage/hash";
import type { StageLayout } from "@/stage/layout";
import { membersOf, stageDelta, writeText } from "@/stage/members";

let scope: Scope.Handle;

beforeEach(async () => {
  scope = await createScope({ capsules: [exits({ file: process.env.TINKER_EXITS })] }).ready;
});

afterEach(async () => {
  await scope.close();
});

const signIn = { name: "sign-in", states: ["name", "code", "in"] };

const home = { name: "home", states: ["shown"] };

function layoutOf(frames: StageLayout["pages"][number]["sections"][number]["frames"]): StageLayout {
  return { pages: [{ name: "First visit", sections: [{ name: "All", frames }] }] };
}

function frame(key: string, screen: string, state: string, role = "nobody") {
  return { key, screen, state, role, note: "", width: 1024, height: 768 };
}

const complete = [
  frame("nobody.sign-in.name", "sign-in", "name"),
  frame("nobody.sign-in.code", "sign-in", "code"),
  frame("nobody.sign-in.in", "sign-in", "in"),
  frame("owner.home", "home", "shown", "owner"),
];

function given(extra: Partial<CheckInput> = {}): CheckInput {
  return {
    layout: layoutOf(complete),
    screens: [signIn, home],
    roles: ["owner", "nobody"],
    skip: [],
    refusals: {},
    lastKeys: null,
    ...extra,
  };
}

test("a layout with a frame for each state of each screen has no finding", async () => {
  const found = scope.run(stageCheck, { input: given() });
  expect(found).toEqual([]);
  expect(scope.run(findingText, { input: found })).toBe("stage check: OK");
});

test("each stage rule prints one finding with its fix", async () => {
  const bad = layoutOf([
    frame("Nobody.Sign-in", "sign-in", "name"),
    frame("nobody.sign-in.code", "sign-in", "code"),
    frame("nobody.sign-in.code", "sign-in", "code"),
    frame("owner.texts", "texts", "shown", "owner"),
    frame("owner.sign-in.lost", "sign-in", "lost", "owner"),
    frame("guest.home", "home", "shown", "guest"),
    { ...frame("owner.home", "home", "shown", "owner"), value: { rows: "many" } },
  ]);
  const refusals = {
    home: (value: unknown) =>
      typeof value === "object" && value !== null && "rows" in value
        ? "rows: expected array"
        : null,
  };
  const found = scope.run(stageCheck, {
    input: given({ layout: bad, refusals, lastKeys: ["nobody.sign-in.in", "owner.home"] }),
  });

  expect(found.map((one) => [one.at, one.rule])).toEqual([
    ["Nobody.Sign-in", "stage/shape"],
    ["nobody.sign-in.code", "stage/key-twice"],
    ["owner.texts", "stage/no-screen"],
    ["owner.sign-in.lost", "stage/no-state"],
    ["guest.home", "stage/no-role"],
    ["owner.home", "stage/answer"],
    ["sign-in", "stage/unplaced"],
    ["nobody.sign-in.in", "stage/key-gone"],
  ]);
  const text = scope.run(findingText, { input: found });
  expect(text).toContain(
    "owner.sign-in.lost stage/no-state the map of sign-in has no state lost\n  Use a state of the map: name, code, in.",
  );
  expect(text.split("\n").at(-1)).toBe("Next: fix each finding, then run easel stage check again.");
});

test("a state in stage.skip with a reason is not unplaced", async () => {
  const layout = layoutOf(complete.filter((one) => one.state !== "in"));
  const skip = [{ screen: "sign-in", state: "in", reason: "the home page shows it" }];
  expect(scope.run(stageCheck, { input: given({ layout, skip }) })).toEqual([]);
});

test("the members take their place from the layout, and the delta has only the changed ones", async () => {
  const layout: StageLayout = {
    pages: [
      {
        name: "First visit",
        sections: [
          { name: "Sign-in", frames: complete.slice(0, 2) },
          { name: "Home", frames: complete.slice(3) },
        ],
      },
      { name: "Later", sections: [{ name: "Sign-in", frames: complete.slice(2, 3) }] },
    ],
  };
  const modules = { "sign-in": "a".repeat(64), home: "b".repeat(64) };
  const answers = {
    "owner.home": { value: { kind: "list" }, replies: { "users.me": [{ name: "ann" }] } },
  };
  const members: StageMember[] = scope.run(membersOf, {
    input: { layout, modules, answers },
  });

  expect(
    members.map(({ key, page, pageOrder, section, sectionOrder, order, module }) => [
      key,
      page,
      pageOrder,
      section,
      sectionOrder,
      order,
      module[0],
    ]),
  ).toEqual([
    ["nobody.sign-in.name", "First visit", 0, "Sign-in", 0, 0, "a"],
    ["nobody.sign-in.code", "First visit", 0, "Sign-in", 0, 1, "a"],
    ["owner.home", "First visit", 0, "Home", 1, 0, "b"],
    ["nobody.sign-in.in", "Later", 1, "Sign-in", 0, 0, "a"],
  ]);
  expect(members[2]).toMatchObject({
    value: { kind: "list" },
    replies: { "users.me": [{ name: "ann" }] },
  });

  const hashes = Object.fromEntries(
    members.map((one) => [one.key, scope.run(memberHashOf, { input: one })]),
  );
  const changed = members.map((one) =>
    one.key === "owner.home" ? { ...one, note: "two canvases" } : one,
  );
  const delta = scope.run(stageDelta, {
    input: {
      members: changed.filter((one) => one.key !== "nobody.sign-in.in"),
      heads: { rev: 3, hashes },
    },
  });
  expect(delta.set.map((one) => one.key)).toEqual(["owner.home"]);
  expect(delta.drop).toEqual(["nobody.sign-in.in"]);
  expect(
    scope.run(writeText, {
      input: { canvas: "easel-ia", rev: 4, set: 1, dropped: 1, modules: 0, bytes: 442 },
    }),
  ).toBe("stage easel-ia rev 4: 1 set, 1 dropped, 0 modules, 442 B");
});
