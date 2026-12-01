import { exits } from "@tinkered/cli/test";
import { createScope, operation, transport } from "@tinkered/core";
import type { Scope } from "@tinkered/core";
import { memory } from "@tinkered/core/testing";
import { ScopeProvider } from "@tinkered/react";
import { createRoot } from "react-dom/client";
import { expect, onTestFinished, test } from "vite-plus/test";
import { page } from "vite-plus/test/browser/context";
import { z } from "zod";

import { stage } from "@/stage";
import { stageFrames, stagePages, stageContracts } from "@/stage/contract";
import type { BoardFrame } from "@/stage/contract";
import { StageLayer, askAnswer, stageFormPolicy, stagePick, stageSandbox } from "@/stage/layer";
import { stageMark } from "@/stage/reply";

const canvas = "ia";

const hashOf = (n: number) => n.toString(16).padStart(64, "0");

const rowOf = (page: number, order: number, size = { width: 1024, height: 768 }): BoardFrame => ({
  canvas,
  key: `p${page}.f${order}`,
  screen: "sign-in",
  state: "name",
  role: "owner",
  note: "",
  ...size,
  page: `page-${String(page).padStart(2, "0")}`,
  pageOrder: page,
  section: `section-${Math.floor(order / 10)}`,
  sectionOrder: Math.floor(order / 10),
  order: order % 10,
  module: "a".repeat(64),
  hash: hashOf(page * 1000 + order),
});

type World = {
  rows: Map<string, BoardFrame>;
  asked: string[];
  watched: string[];
};

async function serve(seeded: BoardFrame[]) {
  const world: World = {
    rows: new Map(seeded.map((row) => [row.key, row])),
    asked: [],
    watched: [],
  };

  const answer = operation({
    label: "test.stageAnswer",
    input: stageContracts["stage.answer"].input,
    run: (_, { input }) => {
      world.asked.push(input.key);
      const row = world.rows.get(input.key);
      return row
        ? { kind: "found" as const, hash: row.hash, value: { kind: "name" }, replies: {} }
        : { kind: "gone" as const };
    },
  });

  const write = operation({
    label: "test.stageWrite",
    input: z.custom<BoardFrame[]>(),
    depends: { frames: stageFrames.controller, pages: stagePages.controller },
    run: ({ frames, pages }, { input }) => {
      for (const row of input) {
        world.rows.set(row.key, row);
        frames.set(row);
      }

      const counts = new Map<string, { order: number; frames: number }>();
      for (const row of world.rows.values()) {
        const was = counts.get(row.page) ?? { order: row.pageOrder, frames: 0 };
        counts.set(row.page, { ...was, frames: was.frames + 1 });
      }
      for (const [name, { order, frames: count }] of counts) {
        pages.set({ canvas, page: name, order, frames: count });
      }
    },
  });

  const heads = operation({
    label: "test.stageHeads",
    input: stageContracts["stage.heads"].input,
    run: () => ({ rev: 0, hashes: {} }),
  });

  const missing = operation({
    label: "test.stageMissing",
    input: stageContracts["stage.missing"].input,
    run: () => ({ missing: [] }),
  });

  const apply = operation({
    label: "test.stageApply",
    input: stageContracts["stage.apply"].input,
    run: () => ({ kind: "same" as const, rev: 0 }),
  });

  const server = await createScope({
    capsules: [
      exits({ store: localStorage }),
      stage.board({ serve: true }),
      stage.api({
        implement: {
          "stage.answer": answer,
          "stage.heads": heads,
          "stage.missing": missing,
          "stage.apply": apply,
        },
      }),
      memory.server({ services: [stage.board, stage.api] }),
    ],
  }).ready;

  const countWatch = operation({
    label: "test.stageWatch",
    input: transport.watchInput,
    depends: { inner: memory.client.watch },
    run: ({ inner }, { input }) => {
      world.watched.push(JSON.stringify({ address: input.address, value: input.value }));
      return inner.run({ input });
    },
  });

  const client = await createScope({
    capsules: [
      exits({ store: localStorage }),
      memory.client({ peer: server }),
      stage.board({ read: { call: memory.client.call, watch: countWatch } }),
      stage.api({ remote: memory.client }),
    ],
  }).ready;

  server.run(write, { input: seeded });
  onTestFinished(async () => {
    await client.close();
    await server.close();
  });
  return { world, server, client, write };
}

function shown(client: Scope.Handle) {
  const host = document.body.appendChild(document.createElement("div"));
  host.style.width = "100%";

  const root = createRoot(host);
  root.render(
    <ScopeProvider scope={client}>
      <StageLayer canvas={canvas} />
    </ScopeProvider>,
  );
  onTestFinished(() => {
    root.unmount();
    host.remove();
  });
  return host;
}

function nearWindow(element: Element) {
  const box = element.getBoundingClientRect();
  const ahead = innerHeight * 0.5;
  return (
    box.bottom > -ahead && box.top < innerHeight + ahead && box.right > 0 && box.left < innerWidth
  );
}

const keyOf = (element: Element) => element.getAttribute("data-key") ?? "";

test("W9: a stage of 1000 frames on 20 pages reads only the frame rows of the open page, and asks only for the answers of the frames in view or within half a window of it", async () => {
  const seeded = Array.from({ length: 20 }, (_page, p) =>
    Array.from({ length: 50 }, (_frame, f) => rowOf(p, f)),
  ).flat();
  const { world, client } = await serve(seeded);
  const host = shown(client);

  await expect.poll(() => host.querySelectorAll("figure").length).toBe(50);
  await expect.poll(() => world.asked.length).toBeGreaterThan(0);
  const frameReads = () => world.watched.filter((one) => one.includes("stage.frames"));
  expect(frameReads().every((one) => one.includes('"page-00"'))).toBe(true);

  const figures = [...host.querySelectorAll("figure")];
  const near = figures.filter(nearWindow).map(keyOf);
  expect(world.asked.length).toBeLessThan(50);
  expect(world.asked.every((key) => near.includes(key))).toBe(true);

  await expect.poll(() => host.querySelectorAll("iframe").length).toBe(world.asked.length);
  world.asked.splice(0);
  await page.getByRole("button", { name: /^page-07/ }).click();
  await expect.poll(() => host.querySelector("figure")?.getAttribute("data-key")).toBe("p7.f0");
  await expect.poll(() => world.asked.length).toBeGreaterThan(0);
  expect(
    frameReads()
      .filter((one) => !one.includes('"page-00"'))
      .every((one) => one.includes('"page-07"')),
  ).toBe(true);
  expect(world.asked.filter((key) => !key.startsWith("p7."))).toEqual([]);
});

test("a frame within half a window below the view loads its answer and its live document before a scroll, as a frame of the canvas does, and a frame further away does not", async () => {
  const seeded = Array.from({ length: 50 }, (_frame, f) => rowOf(0, f));
  const { world, client } = await serve(seeded);
  const host = shown(client);
  await expect.poll(() => host.querySelectorAll("figure").length).toBe(50);

  const figures = [...host.querySelectorAll("figure")];
  const topOf = (element: Element) => element.getBoundingClientRect().top;
  const ahead = figures
    .filter((one) => topOf(one) >= innerHeight && topOf(one) < innerHeight * 1.4)
    .map(keyOf);
  const far = figures.filter((one) => topOf(one) > innerHeight * 2).map(keyOf);
  expect(ahead.length).toBeGreaterThan(0);
  expect(far.length).toBeGreaterThan(0);

  await expect.poll(() => ahead.every((key) => world.asked.includes(key))).toBe(true);
  await expect
    .poll(() => ahead.every((key) => host.querySelector(`iframe[data-key="${key}"]`)))
    .toBe(true);
  expect(world.asked.filter((key) => far.includes(key))).toEqual([]);
});

test("W7: after a second stage write, the changed frame loads again and each other frame keeps its document", async () => {
  const small = { width: 200, height: 150 };
  const seeded = [0, 1, 2].map((order) => rowOf(0, order, small));
  const { server, client, write } = await serve(seeded);

  const loads = new Map<string, number>();
  const heard = (event: Event) => {
    const key = event.target instanceof HTMLIFrameElement ? event.target.dataset.key : undefined;
    if (key) loads.set(key, (loads.get(key) ?? 0) + 1);
  };
  document.addEventListener("load", heard, true);
  onTestFinished(() => document.removeEventListener("load", heard, true));
  shown(client);

  await expect.poll(() => [...loads.values()]).toEqual([1, 1, 1]);

  const [, changed] = seeded;
  if (!changed) throw new Error("no second frame");

  server.run(write, { input: [{ ...changed, hash: hashOf(9999), note: "a new note" }] });

  await expect.poll(() => loads.get("p0.f1")).toBe(2);
  expect(loads.get("p0.f0")).toBe(1);
  expect(loads.get("p0.f2")).toBe(1);
});

test("at a phone width, each frame fits in the window and no row scrolls sideways", async () => {
  await page.viewport(390, 800);
  onTestFinished(() => page.viewport(1280, 720));
  const seeded = [0, 1, 2].map((order) => rowOf(0, order));
  const { client } = await serve(seeded);
  const host = shown(client);

  await expect.poll(() => host.querySelectorAll("figure").length).toBe(3);
  const boxes = [...host.querySelectorAll(".e-stage-box")].map((one) =>
    one.getBoundingClientRect(),
  );
  expect(boxes.map((box) => box.width > 0 && box.right <= innerWidth)).toEqual([true, true, true]);
  const rows = [...host.querySelectorAll(".e-stage-row")];
  expect(rows.map((row) => row.scrollWidth <= row.clientWidth)).toEqual([true]);
});

test("a frame that leaves the view and comes back keeps its document and does not load again", async () => {
  const seeded = Array.from({ length: 12 }, (_frame, order) => rowOf(0, order));
  const { client } = await serve(seeded);

  const loads = new Map<string, number>();
  const heard = (event: Event) => {
    const key = event.target instanceof HTMLIFrameElement ? event.target.dataset.key : undefined;
    if (key) loads.set(key, (loads.get(key) ?? 0) + 1);
  };
  document.addEventListener("load", heard, true);
  onTestFinished(() => {
    document.removeEventListener("load", heard, true);
    scrollTo(0, 0);
  });
  shown(client);

  await expect.poll(() => loads.get("p0.f0")).toBe(1);
  scrollTo(0, document.body.scrollHeight);
  await expect.poll(() => loads.get("p0.f11")).toBe(1);
  scrollTo(0, 0);
  await expect.poll(() => document.querySelector('figure[data-key="p0.f0"] iframe')).not.toBeNull();
  expect(loads.get("p0.f0")).toBe(1);
});

test("a frame that waits on a call shows the decision: the call and its answer kinds; its new state marks the frame of that state; Back loads the frame again", async () => {
  const small = { width: 200, height: 150 };
  const seeded = [
    { ...rowOf(0, 0, small), state: "name" },
    { ...rowOf(0, 1, small), state: "code" },
  ];
  const { client } = await serve(seeded);

  const loads = new Map<string, number>();
  const heard = (event: Event) => {
    const key = event.target instanceof HTMLIFrameElement ? event.target.dataset.key : undefined;
    if (key) loads.set(key, (loads.get(key) ?? 0) + 1);
  };
  document.addEventListener("load", heard, true);
  onTestFinished(() => document.removeEventListener("load", heard, true));
  const host = shown(client);

  await expect.poll(() => [...loads.values()]).toEqual([1, 1]);
  const frame = host.querySelector('iframe[data-key="p0.f0"]');
  if (!(frame instanceof HTMLIFrameElement)) throw new Error("no frame p0.f0");
  const from = frame.contentWindow;
  const tell = (data: unknown) =>
    dispatchEvent(new MessageEvent("message", { data, source: from }));

  tell({
    easel: stageMark,
    kind: "waits",
    calls: [{ id: 3, call: "login.start", kinds: ["started", "refused"] }],
  });
  const decision = page.getByLabelText("Decision of p0.f0");
  const said = () => host.querySelector('[aria-label="Decision of p0.f0"]')?.textContent ?? "";
  await expect.poll(said).toContain("login.start");
  await expect.element(decision.getByRole("button", { name: "refused" })).toBeVisible();
  await decision.getByRole("button", { name: "started" }).click();

  expect(client.run(stagePick, { input: { key: "p0.f0", id: 3, answer: "started" } })).toEqual({
    kind: "sent",
  });
  expect(client.run(stagePick, { input: { key: "p9.f9", id: 3, answer: "started" } })).toEqual({
    kind: "gone",
  });

  tell({ easel: stageMark, kind: "waits", calls: [] });
  tell({ easel: stageMark, kind: "state", state: "code" });
  await expect.poll(said).toContain("→ code");
  await expect
    .poll(() => host.querySelector('figure[data-key="p0.f1"]')?.hasAttribute("data-marked"))
    .toBe(true);

  await decision.getByRole("button", { name: "Back" }).click();
  await expect.poll(() => loads.get("p0.f0")).toBe(2);
  expect(host.querySelector("[data-marked]")).toBeNull();
  expect(loads.get("p0.f1")).toBe(1);
});

test("a canvas with no stage says how to make one", async () => {
  const { client } = await serve([]);
  shown(client);

  await expect
    .element(page.getByRole("status"))
    .toHaveTextContent("This canvas has no stage. Run easel stage put ia.");
});

test("a frame asks for its answer one time: a second ask, or an ask for a frame that is gone, is skipped", async () => {
  const kept = rowOf(0, 0);
  const { world, client } = await serve([kept]);

  await expect(client.run(askAnswer, { input: kept })).resolves.toEqual({ kind: "kept" });
  await expect(client.run(askAnswer, { input: kept })).resolves.toEqual({ kind: "skipped" });
  await expect(client.run(askAnswer, { input: rowOf(0, 1) })).resolves.toEqual({ kind: "skipped" });
  expect(world.asked).toEqual(["p0.f0", "p0.f1"]);
});

test("a stage frame runs the submit code of its form, and no form in it can post to the server", async () => {
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", stageSandbox);

  const heard: unknown[] = [];
  const hear = (event: MessageEvent) => heard.push(event.data);
  addEventListener("message", hear);
  onTestFinished(() => {
    removeEventListener("message", hear);
    frame.remove();
  });

  frame.srcdoc = [
    `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="${stageFormPolicy}"></head><body>`,
    '<form id="kept" action="/auth/out" method="post"><button>Kept</button></form>',
    '<form id="sent" action="/auth/out" method="post"><button>Sent</button></form>',
    "<script>",
    'document.getElementById("kept").addEventListener("submit", (event) => { event.preventDefault(); parent.postMessage("kept", "*"); });',
    'document.getElementById("sent").addEventListener("submit", () => parent.postMessage("sent", "*"));',
    'document.querySelector("#kept button").click(); document.querySelector("#sent button").click();',
    'setTimeout(() => parent.postMessage("still here", "*"), 300);',
    "</script></body></html>",
  ].join("");
  document.body.append(frame);

  await expect.poll(() => heard).toEqual(["kept", "sent", "still here"]);
});
