import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import { afterEach, expect, test } from "vite-plus/test";

import { caseGroupOf, caseOnScreen, caseOverBoard } from "@/viewer/cases";
import type { CaseGroup } from "@/viewer/cases";
import { picksOf, searchWithStacks, stacksOf } from "@/viewer/switches";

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

test("SPEC-cases decision 7: the case on the screen is the first case whose fixture and switches each equal the values on the screen", async () => {
  const scope = await app();
  const onScreen = (shown: Record<string, string>) =>
    scope.run(caseOnScreen, { input: { shown, cases: groupCases } });

  expect(onScreen({ fixture: "many" })).toEqual({ name: "many", n: 1 });
  expect(onScreen({ fixture: "empty", theme: "dark" })).toEqual({ name: "dark-empty", n: 2 });
  expect(onScreen({ fixture: "many", theme: "dark" })).toEqual({ name: "many", n: 1 });
});

test("SPEC-cases decision 7: a case with no fixture is on the screen with any fixture; values that no case has give no case on the screen", async () => {
  const scope = await app();
  const onScreen = (shown: Record<string, string>) =>
    scope.run(caseOnScreen, { input: { shown, cases: groupCases } });

  expect(onScreen({ fixture: "initial", theme: "dark" })).toEqual({ name: "dark", n: 3 });
  expect(onScreen({})).toBeNull();
  expect(onScreen({ fixture: "empty", theme: "light" })).toBeNull();
});

test("SPEC-cases decision 7: the address key cases.<id>=stack gives the stack view of that group; other values and keys give no stack", async () => {
  const scope = await app();
  const search = "?cases.src=stack&cases.two=spread&cases.=stack&theme=dark&cases.three=stack";

  expect(scope.run(stacksOf, { input: search })).toEqual(["src", "three"]);
  expect(scope.run(picksOf, { input: search }).board).toEqual({ theme: "dark" });
});

test("SPEC-cases decision 7: the address of a tab keeps its other keys and holds cases.<id>=stack only for each stacked group", async () => {
  const scope = await app();
  const search = "?theme=dark&cases.old=stack&f.a.theme=light";

  expect(scope.run(searchWithStacks, { input: { search, stacks: ["src"] } })).toBe(
    "?theme=dark&f.a.theme=light&cases.src=stack",
  );
  expect(scope.run(searchWithStacks, { input: { search: "?cases.src=stack", stacks: [] } })).toBe(
    "",
  );
});
