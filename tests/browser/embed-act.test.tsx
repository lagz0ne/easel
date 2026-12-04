import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import { expect, onTestFinished, test } from "vite-plus/test";

import type { ActStep } from "@/embed/layers";
import { easelStage, stageAct } from "@/embed/stage";

async function stageWith(act: readonly ActStep[]) {
  const scope = await createScope({
    capsules: [exits({ store: localStorage }), easelStage({ act })],
  }).ready;
  onTestFinished(async () => {
    await scope.close();
  });
  return scope;
}

function button(id: string, later: number, clicks: string[]) {
  const made = document.createElement("button");
  made.id = id;

  const clicked = new Promise<string>((done) => {
    made.addEventListener("click", () => {
      clicks.push(id);
      done(id);
    });
  });

  setTimeout(() => document.body.append(made), later);
  onTestFinished(() => made.remove());
  return { clicked };
}

test("the act of a case clicks each step that fits the width of the frame, in order, and waits for an element that comes late", async () => {
  const clicks: string[] = [];
  button("fold", 120, clicks);
  button("cards", 0, clicks);
  button("menu", 0, clicks);
  const scope = await stageWith([]);

  const steps = [
    { click: "#fold", on: "wide" as const },
    { click: "#cards", on: "phone" as const },
    { click: "#menu" },
  ];
  expect(await scope.run(stageAct, { input: { steps, width: 1440, waitMs: 1000 } })).toEqual([
    { kind: "clicked", selector: "#fold" },
    { kind: "clicked", selector: "#menu" },
  ]);
  expect(await scope.run(stageAct, { input: { steps, width: 390, waitMs: 1000 } })).toEqual([
    { kind: "clicked", selector: "#cards" },
    { kind: "clicked", selector: "#menu" },
  ]);
  expect(clicks).toEqual(["fold", "menu", "cards", "menu"]);
});

test("a step whose element does not come in time says missing, and the next step still runs", async () => {
  const clicks: string[] = [];
  button("menu", 0, clicks);
  const scope = await stageWith([]);

  const steps = [{ click: "#gone" }, { click: "#menu" }];
  expect(await scope.run(stageAct, { input: { steps, width: 1440, waitMs: 100 } })).toEqual([
    { kind: "missing", selector: "#gone" },
    { kind: "clicked", selector: "#menu" },
  ]);
});

test("the stage of a case with act clicks after the scope starts, with no wait at start", async () => {
  const clicks: string[] = [];
  const opened = button("open", 50, clicks);
  await stageWith([{ click: "#open" }]);

  expect(await opened.clicked).toBe("open");
  expect(clicks).toEqual(["open"]);
});
