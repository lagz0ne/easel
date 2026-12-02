import { exits } from "@tinkered/cli/test";
import { createScope, data, operation, rpc } from "@tinkered/core";
import { useData, useRun } from "@tinkered/react";
import { expect, onTestFinished, test } from "vite-plus/test";
import { page } from "vite-plus/test/browser/context";
import { z } from "zod";

import { stageMount } from "@/stage/frame";
import { stageDataId, stageMark, stagePost, stageShownMark } from "@/stage/reply";
import type { StagePost } from "@/stage/reply";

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

function Links() {
  return (
    <nav>
      <a href="/projects/p1/assets?tab=files">Assets</a>
      <a href="https://example.test/help">Help</a>
    </nav>
  );
}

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

test("a click on a call with no recorded reply waits for the decision of the stage: the frame tells the call and its answer kinds, a pick gives the reply of that kind, and the new state goes to the stage", async () => {
  const host = hostWith(JSON.stringify({ value: { kind: "waiting" }, replies: {} }));
  const choices = {
    "fixture.stageGo": [
      { kind: "started", reply: { ok: true as const, value: { kind: "code" } } },
      { kind: "slow", reply: { ok: true as const, value: { kind: "slow" } } },
    ],
  };
  const heard: StagePost[] = [];
  const hear = (event: MessageEvent) => {
    const post = stagePost.safeParse(event.data);
    if (post.success) heard.push(post.data);
  };
  addEventListener("message", hear);
  onTestFinished(() => removeEventListener("message", hear));

  const input = {
    page: document,
    host,
    View: Screen,
    cell: step,
    actions: [go],
    examples,
    choices,
    to: window,
  };
  expect(await tool.run(stageMount, { input })).toEqual({ kind: "shown" });

  await page.getByRole("button", { name: "Go" }).click();
  await expect.poll(() => heard.find((post) => post.kind === "waits")).toBeDefined();
  const waits = heard.find((post) => post.kind === "waits");
  if (waits?.kind !== "waits") throw new Error("no waits");
  const [wait] = waits.calls;
  expect(wait).toMatchObject({ call: "fixture.stageGo", kinds: ["started", "slow"] });
  if (!wait) throw new Error("no wait");

  postMessage({ easel: stageMark, kind: "answer", id: wait.id, answer: "nothing" }, "*");
  postMessage({ easel: stageMark, kind: "answer", id: wait.id, answer: "started" }, "*");
  await expect.element(page.getByRole("status")).toHaveTextContent("code");
  await expect.poll(() => heard).toContainEqual({ easel: stageMark, kind: "state", state: "code" });
  expect(heard).toContainEqual({ easel: stageMark, kind: "waits", calls: [] });
});

test("a link click in a stage frame posts go with its path to the stage and does not follow the link; a link to another site posts nothing", async () => {
  const host = hostWith(JSON.stringify({ replies: {} }));
  const heard: StagePost[] = [];
  const hear = (event: MessageEvent) => {
    const post = stagePost.safeParse(event.data);
    if (post.success) heard.push(post.data);
  };
  addEventListener("message", hear);
  onTestFinished(() => removeEventListener("message", hear));

  const input = { page: document, host, View: Links, actions: [], examples: {}, to: window };
  expect(await tool.run(stageMount, { input })).toEqual({ kind: "shown" });
  const before = location.href;

  await page.getByRole("link", { name: "Assets" }).click();
  await expect
    .poll(() => heard)
    .toContainEqual({ easel: stageMark, kind: "go", href: "/projects/p1/assets?tab=files" });
  await page.getByRole("link", { name: "Help" }).click();
  expect(location.href).toBe(before);
  expect(heard.filter((post) => post.kind === "go")).toHaveLength(1);
});
