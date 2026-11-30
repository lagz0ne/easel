import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import { expect, onTestFinished, test } from "vite-plus/test";
import { page } from "vite-plus/test/browser/context";

import { HomeShown, OpenShown, homeScope, openScope } from "@/ia/frames";
import { exampleCall } from "@/map/trial";
import { stageMount, stageWatch, watchedOf } from "@/stage/frame";
import { stageDataId, stageMark, stagePost, stageShownMark } from "@/stage/reply";
import type { StagePost } from "@/stage/reply";

const tool = await createScope({ capsules: [exits({ store: localStorage })] }).ready;

function hostWith(answer: unknown) {
  const host = document.body.appendChild(document.createElement("div"));
  const element = document.createElement("script");
  element.type = "application/json";
  element.id = stageDataId;
  element.textContent = JSON.stringify(answer);

  document.head.append(element);
  onTestFinished(() => {
    host.remove();
    element.remove();
    document.documentElement.removeAttribute(stageShownMark);
  });
  return host;
}

const where = { read: "where", part: {} };

const shop = {
  canvas: "shop",
  name: "Shop",
  frames: 2,
  pages: 1,
  changed: 1_800_000_000_000,
  inbox: 0,
};

const waiting = {
  code: "BXJM-NJBL",
  name: "eve",
  since: 1_800_000_000_000,
  expiresAt: 1_800_000_600_000,
  browser: false,
  user: false,
};

test("a home frame of the owner draws the canvases and the code that waits from its recorded replies", async () => {
  const answer = {
    replies: {
      "users.me": [{ ok: true, value: { kind: "me", name: "ann", owner: true } }],
      rows: [{ ok: true, value: where }],
      "rows.ask": [{ ok: true, value: [shop] }],
      codes: [{ ok: true, value: where }],
      "codes.ask": [{ ok: true, value: [waiting] }],
    },
  };
  const host = hostWith(answer);
  const input = {
    page: document,
    host,
    View: HomeShown,
    frameScope: homeScope,
    actions: [],
    examples: {},
  };

  expect(await tool.run(stageMount, { input })).toEqual({ kind: "shown" });
  await expect.element(page.getByRole("link", { name: /^Shop/ })).toBeVisible();
  await expect
    .element(page.getByRole("button", { name: "Approve BXJM-NJBL of eve" }))
    .toBeVisible();
  await expect.element(page.getByText("ann (owner)")).toBeVisible();
});

test("in a home frame of the owner, Approve waits for the decision of the stage: the frame tells users.approve and its answer kinds, and a pick gives it the reply", async () => {
  const answer = {
    replies: {
      "users.me": [{ ok: true, value: { kind: "me", name: "ann", owner: true } }],
      rows: [{ ok: true, value: where }],
      "rows.ask": [{ ok: true, value: [shop] }],
      codes: [{ ok: true, value: where }],
      "codes.ask": [{ ok: true, value: [waiting] }],
    },
  };
  const approved = { ok: true as const, value: { kind: "approved", name: "eve", owner: false } };
  const choices = { "users.approve": [{ kind: "approved", reply: approved }] };
  const heard: StagePost[] = [];
  const hear = (event: MessageEvent) => {
    const post = stagePost.safeParse(event.data);
    if (post.success) heard.push(post.data);
  };
  addEventListener("message", hear);
  onTestFinished(() => removeEventListener("message", hear));

  const host = hostWith(answer);
  const input = {
    page: document,
    host,
    View: HomeShown,
    frameScope: homeScope,
    actions: [],
    examples: {},
    choices,
    to: window,
  };
  expect(await tool.run(stageMount, { input })).toEqual({ kind: "shown" });

  await page.getByRole("button", { name: "Approve BXJM-NJBL of eve" }).click();
  await expect
    .poll(() => heard.find((post) => post.kind === "waits" && post.calls.length > 0))
    .toBeDefined();
  const waits = heard.find((post) => post.kind === "waits" && post.calls.length > 0);
  if (waits?.kind !== "waits") throw new Error("no waits");
  const [wait] = waits.calls;
  expect(wait).toMatchObject({ call: "users.approve", kinds: ["approved"] });
  if (!wait) throw new Error("no wait");

  postMessage({ easel: stageMark, kind: "answer", id: wait.id, answer: "approved" }, "*");
  await expect.poll(() => heard.at(-1)).toEqual({ easel: stageMark, kind: "waits", calls: [] });
});

test("an open frame shows the page of a sign-in link that does not work, with no change to the address of the page", async () => {
  const before = location.href;
  const host = hostWith({ replies: {} });
  const input = {
    page: document,
    host,
    View: OpenShown,
    frameScope: openScope,
    actions: [],
    examples: {},
  };

  expect(await tool.run(stageMount, { input })).toEqual({ kind: "shown" });
  await expect
    .element(page.getByRole("heading", { name: "This sign-in link does not work" }))
    .toBeVisible();
  expect(location.href).toBe(before);
});

test("the frame scope of each screen of easel gives its capsules for the remote of the frame", async () => {
  const remote = { call: exampleCall, watch: stageWatch };
  const home = tool.run(homeScope, { input: remote });
  const open = tool.run(openScope, { input: remote });

  expect(home.capsules).toHaveLength(5);
  expect(open.capsules).toHaveLength(2);
  expect(open.tags).toHaveLength(1);
});

test("a frame watch pushes each recorded reply of its address, then holds until the frame leaves", async () => {
  const ack = { ok: true as const, value: where };
  const frame = await createScope({
    capsules: [exits({ store: localStorage })],
    tags: [{ tag: watchedOf, value: (address: string) => (address === "rows" ? [ack] : []) }],
  }).ready;
  onTestFinished(async () => {
    await frame.close();
  });

  const pushed: unknown[] = [];
  const left = new AbortController();
  const push = pushed.push.bind(pushed);
  const watching = frame.run(stageWatch, {
    input: { address: "rows", value: where, meta: {}, push, left: left.signal },
  });
  const held = { done: false };
  void watching.then(() => {
    held.done = true;
  });

  await expect.poll(() => pushed).toEqual([ack]);
  expect(held.done).toBe(false);
  left.abort();
  await watching;
  expect(held.done).toBe(true);
});
