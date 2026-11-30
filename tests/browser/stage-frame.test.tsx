import { exits } from "@tinkered/cli/test";
import { createScope, data, operation, rpc } from "@tinkered/core";
import { useData, useRun } from "@tinkered/react";
import { expect, onTestFinished, test } from "vite-plus/test";
import { page } from "vite-plus/test/browser/context";
import { z } from "zod";

import { stageMount } from "@/stage/frame";
import { stageDataId, stageShownMark } from "@/stage/reply";

const tool = await createScope({ capsules: [exits({ store: localStorage })] }).ready;

const api = rpc({
  "fixture.stageGo": {
    input: z.object({}),
    output: z.object({ kind: z.string() }),
  },
});

const step = data<{ kind: string }>({ label: "fixture.stageStep", initial: { kind: "idle" } });

const go = operation({
  label: "fixture.stagePress",
  depends: { call: api["fixture.stageGo"], step: step.controller },
  run: async ({ call, step }) => step.set(await call.run({ input: {} })),
});

function Screen() {
  const now = useData(step);
  const press = useRun(go);
  return (
    <main>
      <p role="status">{now.kind}</p>
      <button type="button" onClick={() => press.run()}>
        Go
      </button>
    </main>
  );
}

function hostWith(json: string | null) {
  const host = document.body.appendChild(document.createElement("div"));
  const element = document.createElement("script");
  element.type = "application/json";
  element.id = stageDataId;
  element.textContent = json;

  if (json !== null) document.head.append(element);
  onTestFinished(() => {
    host.remove();
    element.remove();
    document.documentElement.removeAttribute(stageShownMark);
  });
  return host;
}

const examples = { "fixture.stageGo": { ok: true as const, value: { kind: "example" } } };

test("a stage frame with no answer in its document shows nothing and marks noAnswer", async () => {
  const host = hostWith(null);
  const input = { page: document, host, View: Screen, cell: step, actions: [go], examples };

  expect(await tool.run(stageMount, { input })).toEqual({ kind: "noAnswer" });
  expect(document.documentElement.getAttribute(stageShownMark)).toBe("noAnswer");
});

test("a stage frame starts at its value, and a click gets the recorded reply first, then the example of the map", async () => {
  const answer = {
    value: { kind: "waiting" },
    replies: { "fixture.stageGo": [{ ok: true, value: { kind: "done" } }] },
  };
  const host = hostWith(JSON.stringify(answer));
  const input = { page: document, host, View: Screen, cell: step, actions: [go], examples };

  expect(await tool.run(stageMount, { input })).toEqual({ kind: "shown" });
  expect(document.documentElement.getAttribute(stageShownMark)).toBe("shown");
  await expect.element(page.getByRole("status")).toHaveTextContent("waiting");

  await page.getByRole("button", { name: "Go" }).click();
  await expect.element(page.getByRole("status")).toHaveTextContent("done");

  await page.getByRole("button", { name: "Go" }).click();
  await expect.element(page.getByRole("status")).toHaveTextContent("example");
});
