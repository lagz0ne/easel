import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { expect, expectTypeOf, onTestFinished, test } from "vite-plus/test";

import { Behavior, type BehaviorRecord, Compare, Frame } from "@/embed/frame";

function shown(node: ReactNode) {
  const box = document.body.appendChild(document.createElement("div"));
  const root = createRoot(box);
  flushSync(() => root.render(node));
  onTestFinished(() => {
    root.unmount();
    box.remove();
  });

  return box;
}

function Badge({ tone, label }: { tone: "plain" | "danger"; label: string }) {
  return <b data-tone={tone}>{label}</b>;
}

function Unknown({ label }: { label: string }) {
  return <i>{label}</i>;
}

Reflect.set(Badge, "easelItem", "apps/app/src/ui/atoms/Badge.tsx#Badge");

const frameOf = (box: HTMLElement) => {
  const frame = box.querySelector("iframe");
  return {
    title: frame?.title,
    src: frame?.dataset.easelSrc,
    width: frame?.width,
    height: frame?.height,
  };
};

test("a frame of a route asks the route with its case and its option, at its width", () => {
  const box = shown(
    <Frame route="/_admin" case="admin" option="place" width={1024} height={700} />,
  );

  expect(frameOf(box)).toEqual({
    title: "admin · place at 1024",
    src: "/_admin?easel-case=admin&option=place",
    width: "1024",
    height: "700",
  });
  expect(frameOf(shown(<Frame route="/?tab=1" case="home" />)).src).toBe("/?tab=1&easel-case=home");
});

test("a frame of an item asks /_easel/item with the source of the item and its args", () => {
  const box = shown(<Frame item={Badge} args={{ tone: "danger", label: "Late" }} width={240} />);

  const src = new URL(frameOf(box).src ?? "", "http://easel.test");
  expect(src.pathname).toBe("/_easel/item");
  expect(src.searchParams.get("item")).toBe("apps/app/src/ui/atoms/Badge.tsx#Badge");
  expect(JSON.parse(src.searchParams.get("args") ?? "null")).toEqual({
    tone: "danger",
    label: "Late",
  });
  expect(frameOf(box)).toMatchObject({ title: "Badge at 240", width: "240", height: "200" });
});

test("a frame of an item that easel did not stamp gives one finding with its fix", () => {
  const box = shown(<Frame item={Unknown} args={{ label: "x" }} />);

  expect(box.textContent).toBe(
    "easel/frame-item Unknown has no source: import it from a file of src/ui",
  );
});

const badgeRecord = {
  item: Badge,
  states: {
    open: { args: { tone: "plain", label: "Open" } },
    late: { args: { tone: "danger", label: "Late" }, note: "past the due date" },
  },
  moves: [{ from: "open", to: "late", by: "the due date passes" }],
  hidden: ["a screen reader reads the tone"],
  rules: [
    { must: "show the label", test: "tests/ui/badge.test.tsx#shows the label" },
    { may: "shorten a long label" },
    { mustNot: "wrap the label" },
  ],
} satisfies BehaviorRecord<typeof Badge, "open" | "late">;

const listOf = (box: HTMLElement, name: string) =>
  [...box.querySelectorAll(`section[aria-label="${name}"] li`)].map((item) => item.textContent);

test("a frame of a state asks the item with the args of that state, and shows its note", () => {
  const box = shown(<Frame of={badgeRecord} state="late" width={240} />);

  const src = new URL(frameOf(box).src ?? "", "http://easel.test");
  expect(src.searchParams.get("item")).toBe("apps/app/src/ui/atoms/Badge.tsx#Badge");
  expect(JSON.parse(src.searchParams.get("args") ?? "null")).toEqual({
    tone: "danger",
    label: "Late",
  });
  expect(frameOf(box).title).toBe("Badge · late at 240");
  expect(box.querySelector(".easel-note")?.textContent).toBe(" · past the due date");
});

test("a frame of a state that a record has not gives one finding", () => {
  const loose: BehaviorRecord<typeof Badge, string> = badgeRecord;
  const box = shown(<Frame of={loose} state="gone" />);

  expect(box.textContent).toBe("easel/frame-state the record has no state gone");
});

test("the behavior of an item shows a frame for each state, the moves, the hidden behavior and the rules", () => {
  const box = shown(<Behavior of={badgeRecord} />);

  expect([...box.querySelectorAll("iframe")].map((frame) => frame.title)).toEqual([
    "Badge · open at 320",
    "Badge · late at 320",
  ]);
  expect(listOf(box, "moves")).toEqual(["open → late: the due date passes"]);
  expect(listOf(box, "hidden")).toEqual(["a screen reader reads the tone"]);
  expect(listOf(box, "rules")).toEqual([
    "1 must: show the label (test: tests/ui/badge.test.tsx#shows the label)",
    "2 may: shorten a long label",
    "3 must not: wrap the label",
  ]);
});

const shellOf = (box: HTMLElement, state: string) =>
  box
    .querySelector(`[data-easel-node=${state}] [data-slot=frame-shell]`)
    ?.getBoundingClientRect() ?? new DOMRect();

const arrowsOf = (box: HTMLElement) =>
  [...box.querySelectorAll<SVGGElement>("[data-easel-move]")].map((arrow) => ({
    move: arrow.dataset.easelMove,
    way: arrow.dataset.easelWay,
    by: arrow.textContent,
  }));

const lineOf = (box: HTMLElement, at: number) =>
  box.querySelectorAll("[data-easel-move] path")[at]?.getBoundingClientRect() ?? new DOMRect();

test("the drawing of a behavior puts a state after the state of its move, with an arrow between the frames", () => {
  const box = shown(<Behavior of={badgeRecord} width={200} height={80} />);

  const open = shellOf(box, "open");
  const late = shellOf(box, "late");
  const line = lineOf(box, 0);
  expect(late.top).toBe(open.top);
  expect(late.left).toBeGreaterThan(open.right + 100);
  expect(arrowsOf(box)).toEqual([{ move: "open late", way: "forward", by: "the due date passes" }]);
  expect(line.left).toBeGreaterThanOrEqual(open.right - 1);
  expect(line.right).toBeLessThanOrEqual(late.left + 1);
});

const loopRecord = {
  item: Badge,
  states: { ...badgeRecord.states, gone: { args: { tone: "plain", label: "Gone" } } },
  moves: [
    { from: "open", to: "late", by: "the due date passes" },
    { from: "late", to: "open", by: "a person pays" },
    { from: "late", to: "late", by: "a day passes" },
  ],
} satisfies BehaviorRecord<typeof Badge, "open" | "late" | "gone">;

test("a move back goes under the frames, a move to the same state loops beside it, and a state with no move in comes last", () => {
  const box = shown(<Behavior of={loopRecord} width={200} height={80} />);

  expect(arrowsOf(box).map((arrow) => [arrow.move, arrow.way])).toEqual([
    ["open late", "forward"],
    ["late open", "back"],
    ["late late", "self"],
  ]);
  expect(lineOf(box, 1).bottom).toBeGreaterThan(shellOf(box, "open").bottom + 8);
  expect(lineOf(box, 2).left).toBeGreaterThanOrEqual(shellOf(box, "late").right - 1);
  expect(shellOf(box, "gone").left).toBeGreaterThan(shellOf(box, "late").right);
});

const pinnedRecord = {
  ...badgeRecord,
  rules: [{ must: "show the label" }, { mustNot: "wrap the label", on: "late" }],
} satisfies BehaviorRecord<typeof Badge, "open" | "late">;

test("each rule has a numbered pin: on the frame of its state, or on the drawing when it names no state", () => {
  const box = shown(<Behavior of={pinnedRecord} />);

  const pins = (at: string) =>
    [...box.querySelectorAll(`${at} [data-easel-pin=rule]`)].map((pin) => pin.textContent);
  expect(pins("[data-easel-node=late]")).toEqual(["2"]);
  expect(pins("[data-easel-node=open]")).toEqual([]);
  expect(pins("[data-easel-pins=all]")).toEqual(["1"]);
  expect(listOf(box, "rules")).toEqual(["1 must: show the label", "2 must not: wrap the label"]);
  expectTypeOf<
    NonNullable<BehaviorRecord<typeof Badge, "open" | "late">["rules"]>[number]["on"]
  >().toEqualTypeOf<"open" | "late" | undefined>();
});

test("a record with no moves, hidden behavior or rules says none for each", () => {
  const box = shown(<Behavior of={{ item: Badge, states: { open: badgeRecord.states.open } }} />);

  expect([...box.querySelectorAll("section p")].map((line) => line.textContent)).toEqual([
    "none",
    "none",
    "none",
  ]);
});

const cellsOf = (box: HTMLElement) =>
  [...box.querySelectorAll<HTMLElement>("tbody tr")].map((row) => [
    row.dataset.easelState,
    ...[...row.querySelectorAll("iframe")].map((frame) => frame.dataset.easelSrc),
  ]);

test("a compare grid of a screen has one row for each state and one column for src, each option and what was given", () => {
  const box = shown(
    <Compare
      rows={[
        { name: "list", route: "/_admin", case: "admin" },
        { name: "empty", route: "/_admin", case: "admin-empty" },
      ]}
      columns={["src", "place", { given: "doop" }]}
    />,
  );

  expect([...box.querySelectorAll("thead th")].map((head) => head.textContent)).toEqual([
    "state",
    "src",
    "place",
    "given doop",
  ]);
  expect(cellsOf(box)).toEqual([
    [
      "list",
      "/_admin?easel-case=admin",
      "/_admin?easel-case=admin&option=place",
      "/_easel/given?name=doop&state=list",
    ],
    [
      "empty",
      "/_admin?easel-case=admin-empty",
      "/_admin?easel-case=admin-empty&option=place",
      "/_easel/given?name=doop&state=empty",
    ],
  ]);
  expect(box.querySelector("iframe")?.title).toBe("list · src");
});

test("a compare grid of an item has one row for each state of its record", () => {
  const box = shown(<Compare rows={badgeRecord} columns={["src", "bold"]} width={200} />);

  const rows = cellsOf(box).map(([name, ...cells]) => [
    name,
    ...cells.map((cell) => new URL(cell ?? "", "http://easel.test").searchParams.get("option")),
  ]);
  expect(rows).toEqual([
    ["open", null, "bold"],
    ["late", null, "bold"],
  ]);
  expect(box.querySelector("iframe")?.width).toBe("200");
});

test("each row of a compare grid has a verdict pin on its src frame", () => {
  const box = shown(<Compare rows={badgeRecord} columns={["bold", "src"]} />);

  const rows = [...box.querySelectorAll<HTMLElement>("tbody tr")].map((row) => [
    row.querySelectorAll("[data-easel-pin=verdict]").length,
    row.querySelector("[data-easel-state-frame] [data-easel-pin=verdict]") !== null,
  ]);
  expect(rows).toEqual([
    [1, true],
    [1, true],
  ]);
});
