import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import { preset } from "@tinkered/core/testing";
import { afterEach, expect, test } from "vite-plus/test";

import { caseGroupOf, caseOnScreen, caseOverBoard } from "@/viewer/cases";
import type { CaseGroup } from "@/viewer/cases";
import { drafts, pickPlace, requestMode, textboxOpen, typeText } from "@/viewer/draft";
import {
  caseFirstAxes,
  caseFramePicks,
  firstCasePicks,
  picksOf,
  searchWithStacks,
  stacksOf,
} from "@/viewer/switches";
import type { SwitchPicks } from "@/viewer/switches";

const closers: Array<() => unknown> = [];

afterEach(async () => {
  for (const close of closers.splice(0).reverse()) await close();
});

async function app() {
  const scope = await createScope({ capsules: [exits({ file: process.env.TINKER_EXITS })] }).ready;
  closers.push(() => scope.close());
  return scope;
}

test("SPEC-cases decision 4: each switch and the fixture that a case sets win over the board value; a switch that the case does not set keeps the board value", async () => {
  const scope = await app();
  const board = { theme: "dark", locale: "vi", fixture: "empty" };
  const values = { fixture: "many", switches: { locale: "en" } };

  expect(scope.run(caseOverBoard, { input: { board, values } })).toEqual({
    theme: "dark",
    locale: "en",
    fixture: "many",
  });
});

test("SPEC-cases decision 4: a case with no fixture leaves the fixture of the board", async () => {
  const scope = await app();
  const board = { fixture: "empty" };
  const values = { fixture: null, switches: { theme: "dark" } };

  expect(scope.run(caseOverBoard, { input: { board, values } })).toEqual({
    fixture: "empty",
    theme: "dark",
  });
});

const box = { x: 0, w: 320, h: 200 };

const sectionBox = { x: -40, y: -160, w: 1240, h: 800 };

const caseOf = (name: string) => ({ source: "src", name, fixture: name, switches: {} });

test("SPEC-cases decision 6: a case group is the source frame and its case frames in the box of the section, the first case at the top left", async () => {
  const scope = await app();
  const list = [
    { ...box, id: "low", y: 300, case: caseOf("low") },
    { ...box, id: "src", y: 0, case: null },
    { ...box, id: "right", x: 800, y: 0, case: caseOf("right") },
    { ...box, id: "left", x: 400, y: 0, case: caseOf("left") },
    { ...box, id: "away", x: 4000, y: 0, case: caseOf("away") },
    { ...box, id: "other", x: 800, y: 300 },
  ];

  expect(scope.run(caseGroupOf, { input: { section: sectionBox, frames: list } })).toEqual({
    source: { id: "src", x: 0, y: 0, w: 320, h: 200 },
    cases: [
      { id: "left", name: "left", fixture: "left", switches: {} },
      { id: "right", name: "right", fixture: "right", switches: {} },
      { id: "low", name: "low", fixture: "low", switches: {} },
    ],
  });
});

test("SPEC-cases decision 6: a section with no case frame of a frame in its box is no case group", async () => {
  const scope = await app();
  const list = [
    { ...box, id: "src", y: 0, case: null },
    { ...box, id: "away", x: 4000, y: 0, case: caseOf("away") },
  ];

  expect(scope.run(caseGroupOf, { input: { section: sectionBox, frames: list } })).toBeNull();
});

const groupCases: CaseGroup["cases"] = [
  { id: "many", name: "many", fixture: "many", switches: {} },
  { id: "dark-empty", name: "dark-empty", fixture: "empty", switches: { theme: "dark" } },
  { id: "dark", name: "dark", fixture: null, switches: { theme: "dark" } },
];

test("SPEC-cases decision 7: the case on the screen is the case whose values over the board equal each value on the screen, not a case whose values are only a part of them", async () => {
  const scope = await app();
  const onScreen = (board: Record<string, string>, shown: Record<string, string>) =>
    scope.run(caseOnScreen, { input: { board, shown, cases: groupCases } });

  expect(onScreen({}, { fixture: "many" })).toEqual({ id: "many", name: "many", n: 1 });
  expect(onScreen({}, { fixture: "empty", theme: "dark" })).toEqual({
    id: "dark-empty",
    name: "dark-empty",
    n: 2,
  });
  expect(onScreen({}, { fixture: "many", theme: "dark" })).toBeNull();
  expect(onScreen({ fixture: "many" }, { fixture: "many" })).toEqual({
    id: "many",
    name: "many",
    n: 1,
  });
  expect(onScreen({ fixture: "many" }, { fixture: "many", theme: "dark" })).toEqual({
    id: "dark",
    name: "dark",
    n: 3,
  });
});

test("SPEC-cases decision 7: a case with no fixture is on the screen with the fixture of the board; values that no case has give no case on the screen", async () => {
  const scope = await app();
  const onScreen = (board: Record<string, string>, shown: Record<string, string>) =>
    scope.run(caseOnScreen, { input: { board, shown, cases: groupCases } });

  expect(onScreen({ fixture: "initial" }, { fixture: "initial", theme: "dark" })).toEqual({
    id: "dark",
    name: "dark",
    n: 3,
  });
  expect(onScreen({}, { fixture: "initial", theme: "dark" })).toBeNull();
  expect(onScreen({}, {})).toBeNull();
  expect(onScreen({}, { fixture: "empty", theme: "light" })).toBeNull();
});

test("SPEC-cases decision 6: the address key cases.<id>=stack gives the stack view of that group; other values and keys give no stack", async () => {
  const scope = await app();
  const search = "?cases.src=stack&cases.two=spread&cases.=stack&theme=dark&cases.three=stack";

  expect(scope.run(stacksOf, { input: search })).toEqual(["src", "three"]);
  expect(scope.run(picksOf, { input: search }).board).toEqual({ theme: "dark" });
});

test("SPEC-cases decision 6: the address of a tab keeps its other keys and holds cases.<id>=stack only for each stacked group", async () => {
  const scope = await app();
  const search = "?theme=dark&cases.old=stack&f.a.theme=light";

  expect(scope.run(searchWithStacks, { input: { search, stacks: ["src"] } })).toBe(
    "?theme=dark&f.a.theme=light&cases.src=stack",
  );
  expect(scope.run(searchWithStacks, { input: { search: "?cases.src=stack", stacks: [] } })).toBe(
    "",
  );
});

test("SPEC-cases decision 7: a click on a case gives the source frame the fixture and the switches of that case in place of its own picks, and keeps the board and the other frames", async () => {
  const scope = await app();
  const picks = {
    board: { theme: "dark" },
    frames: { src: { locale: "vi", theme: "light" }, other: { fixture: "empty" } },
  };
  const values = { fixture: "many", switches: { theme: "dark" } };

  expect(scope.run(caseFramePicks, { input: { picks, id: "src", values } })).toEqual({
    board: { theme: "dark" },
    frames: { src: { fixture: "many", theme: "dark" }, other: { fixture: "empty" } },
  });
});

test("SPEC-cases decision 7: a case with no fixture and no switch leaves the source frame with no pick of its own", async () => {
  const scope = await app();
  const picks = { board: {}, frames: { src: { fixture: "many" } } };
  const values = { fixture: null, switches: {} };

  expect(scope.run(caseFramePicks, { input: { picks, id: "src", values } })).toEqual({
    board: {},
    frames: {},
  });
});

test("SPEC-cases decision 4: before its own offer, a case frame draws with the fixture and the switches of its case, or with the values that the tab picked on it", async () => {
  const scope = await app();
  const values = { fixture: "many", switches: { theme: "dark" } };
  const first = (
    own: Record<string, string> | undefined,
    shown: { fixture: string | null; switches: Record<string, string> },
  ) => scope.run(caseFirstAxes, { input: { own, values: shown } });

  expect(first(undefined, values)).toEqual({ fixture: "many", config: { theme: "dark" } });
  expect(first({ fixture: "empty" }, values)).toEqual({
    fixture: "empty",
    config: { theme: "dark" },
  });
  expect(first({ theme: "light", locale: "vi" }, values)).toEqual({
    fixture: "many",
    config: { theme: "light" },
  });
  expect(first(undefined, { fixture: null, switches: { locale: "vi", theme: "dark" } })).toEqual({
    locale: "vi",
    config: { theme: "dark" },
  });
});

test("SPEC-cases decision 4: before its own offer, a frame that is not a case, or a case with no fixture, gets no axes of a case", async () => {
  const scope = await app();

  expect(
    scope.run(caseFirstAxes, { input: { own: { fixture: "empty" }, values: null } }),
  ).toBeNull();
  expect(
    scope.run(caseFirstAxes, { input: { values: { fixture: null, switches: {} } } }),
  ).toBeNull();
});

const fourCases: CaseGroup["cases"] = [
  { id: "many", name: "many", fixture: "many", switches: {} },
  { id: "dark-empty", name: "dark-empty", fixture: "empty", switches: { theme: "dark" } },
  { id: "empty", name: "empty", fixture: "empty", switches: {} },
  { id: "dark", name: "dark", fixture: null, switches: { theme: "dark" } },
];

test("SPEC-cases decision 7: when two cases give the same values over the board, the case whose values the tab picked on the source frame wins", async () => {
  const scope = await app();
  const board = { theme: "dark" };
  const shown = { theme: "dark", fixture: "empty" };
  const onScreen = (own: Record<string, string> | undefined) =>
    scope.run(caseOnScreen, { input: { board, shown, own, cases: fourCases } });

  expect(onScreen({ fixture: "empty" })).toEqual({ id: "empty", name: "empty", n: 3 });
  expect(onScreen({ fixture: "empty", theme: "dark" })).toEqual({
    id: "dark-empty",
    name: "dark-empty",
    n: 2,
  });
  expect(onScreen(undefined)).toEqual({ id: "dark-empty", name: "dark-empty", n: 2 });
  expect(onScreen({ locale: "vi" })).toEqual({ id: "dark-empty", name: "dark-empty", n: 2 });
});

test("SPEC-cases decision 7: a frame with no values of its own is not a click on the case with no values, so the first case with the values on the screen wins", async () => {
  const scope = await app();
  const blank = { id: "blank", name: "blank", fixture: null, switches: {} };
  const dark = { id: "dark", name: "dark", fixture: null, switches: { theme: "dark" } };
  const onScreen = (
    cases: Array<typeof blank>,
    board: Record<string, string>,
    own: Record<string, string> | undefined,
  ) => scope.run(caseOnScreen, { input: { board, shown: { ...board, ...own }, own, cases } });

  expect(onScreen([blank, dark], {}, { theme: "dark" })).toEqual({
    id: "dark",
    name: "dark",
    n: 2,
  });
  expect(onScreen([dark, blank], { theme: "dark" }, {})).toEqual({
    id: "dark",
    name: "dark",
    n: 1,
  });
  expect(onScreen([dark, blank], { theme: "dark" }, undefined)).toEqual({
    id: "dark",
    name: "dark",
    n: 1,
  });
  expect(onScreen([dark, blank], {}, {})).toEqual({ id: "blank", name: "blank", n: 2 });
});

const sourcePlace = {
  page: "home",
  frameId: "src",
  frameName: "Frame src",
  version: 4,
  kit: null,
  x: 30,
  y: 40,
  box: { x: 0, y: 0, w: 320, h: 200 },
};

async function asking() {
  const scope = await createScope({
    capsules: [exits({ file: process.env.TINKER_EXITS })],
    presets: [preset(requestMode, true)],
  }).ready;
  closers.push(() => scope.close());
  return scope;
}

test("SPEC-cases decision 8: in the stack view, a new request on the source frame goes on the case frame on the screen, at the same point", async () => {
  const scope = await asking();
  const onScreen = { id: "many", name: "Frame many", version: 2 };
  scope.run(pickPlace, {
    input: { canvas: "home", place: sourcePlace, stack: { source: "src", onScreen } },
  });

  const draft = scope.controller(drafts).get();
  expect(draft?.place).toEqual({
    ...sourcePlace,
    frameId: "many",
    frameName: "Frame many",
    version: 2,
  });
  expect(draft?.stack).toEqual({ source: "src", isCase: true });
});

test("SPEC-cases decision 8: in the stack view with values that are no case, the request stays on the source frame and the draft says it is no case", async () => {
  const scope = await asking();
  scope.run(pickPlace, {
    input: { canvas: "home", place: sourcePlace, stack: { source: "src", onScreen: null } },
  });

  const draft = scope.controller(drafts).get();
  expect(draft?.place).toEqual(sourcePlace);
  expect(draft?.stack).toEqual({ source: "src", isCase: false });
});

test("SPEC-cases decision 8: a request out of the stack view keeps its frame and has no stack", async () => {
  const scope = await asking();
  expect(scope.run(textboxOpen)).toBe(false);
  scope.run(pickPlace, { input: { canvas: "home", place: sourcePlace } });

  expect(scope.controller(drafts).get()?.place).toEqual(sourcePlace);
  expect(scope.controller(drafts).get()?.stack).toBeNull();
  expect(scope.run(textboxOpen)).toBe(true);
});

const movedPlace = { ...sourcePlace, x: 90, y: 120 };

test("SPEC-cases decision 8, AMoveOfThePin: a click on the source frame with the textbox open moves the pin to the new point, and the draft stays on the case frame on the screen with its text and key", async () => {
  const scope = await asking();
  const stack = { source: "src", onScreen: { id: "many", name: "Frame many", version: 2 } };
  scope.run(pickPlace, { input: { canvas: "home", place: sourcePlace, stack } });
  scope.run(typeText, { input: "make it red" });
  const key = scope.controller(drafts).get()?.key;

  scope.run(pickPlace, { input: { canvas: "home", place: movedPlace, stack } });

  const draft = scope.controller(drafts).get();
  expect(draft?.place).toEqual({
    ...movedPlace,
    frameId: "many",
    frameName: "Frame many",
    version: 2,
  });
  expect(draft?.stack).toEqual({ source: "src", isCase: true });
  expect(draft?.text).toBe("make it red");
  expect(draft?.key).toBe(key);
});

test("SPEC-cases decision 8, AMoveOfThePin: with values that are no case, a move of the pin keeps the draft on the source frame, and the draft still says it is no case", async () => {
  const scope = await asking();
  const stack = { source: "src", onScreen: null };
  scope.run(pickPlace, { input: { canvas: "home", place: sourcePlace, stack } });
  scope.run(typeText, { input: "make it red" });

  scope.run(pickPlace, { input: { canvas: "home", place: movedPlace, stack } });

  const draft = scope.controller(drafts).get();
  expect(draft?.place).toEqual(movedPlace);
  expect(draft?.stack).toEqual({ source: "src", isCase: false });
  expect(draft?.text).toBe("make it red");
});

const stackGroup: CaseGroup = { source: { id: "src", ...box, y: 0 }, cases: groupCases };

const noPicks = { board: {}, frames: {} };

test("SPEC-cases decision 6: a stack view from the address with no own pick shows the first case, as a click on Stack does", async () => {
  const scope = await app();
  const opened = scope.run(firstCasePicks, {
    input: { picks: noPicks, stacks: ["src"], groups: [stackGroup] },
  });
  const clicked = scope.run(caseFramePicks, {
    input: { picks: noPicks, id: "src", values: { fixture: "many", switches: {} } },
  });

  expect(opened).toEqual(clicked);
  expect(opened).toEqual({ board: {}, frames: { src: { fixture: "many" } } });
});

test("SPEC-cases decision 6: a stack address with board values that are no case and no own values shows the first case", async () => {
  const scope = await app();
  const open = (picks: SwitchPicks) =>
    scope.run(firstCasePicks, { input: { picks, stacks: ["src"], groups: [stackGroup] } });

  expect(open({ board: { fixture: "empty" }, frames: {} })).toEqual({
    board: { fixture: "empty" },
    frames: { src: { fixture: "many" } },
  });
  expect(open({ board: { theme: "light" }, frames: {} })).toEqual({
    board: { theme: "light" },
    frames: { src: { fixture: "many" } },
  });
});

test("SPEC-cases decision 6: a stack address keeps the case that its board values give, and the values of its own, as the address of another tab; a group out of the stack view or with no case gets no case", async () => {
  const scope = await app();
  const open = (picks: SwitchPicks, stacks: string[], groups: CaseGroup[]) =>
    scope.run(firstCasePicks, { input: { picks, stacks, groups } });

  expect(open({ board: { theme: "dark" }, frames: {} }, ["src"], [stackGroup])).toBeNull();
  expect(open({ board: {}, frames: { src: { theme: "dark" } } }, ["src"], [stackGroup])).toBeNull();
  expect(
    open({ board: {}, frames: { src: { fixture: "empty" } } }, ["src"], [stackGroup]),
  ).toBeNull();
  expect(open(noPicks, ["other"], [stackGroup])).toBeNull();
  expect(open(noPicks, ["src"], [{ ...stackGroup, cases: [] }])).toBeNull();
});
