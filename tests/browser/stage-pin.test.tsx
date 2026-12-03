import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { exits } from "@tinkered/cli/test";
import { capsule, createScope, operation, rpc } from "@tinkered/core";
import type { Scope } from "@tinkered/core";
import { memory } from "@tinkered/core/testing";
import { ScopeProvider } from "@tinkered/react";
import { createRoot } from "react-dom/client";
import { expect, onTestFinished, test } from "vite-plus/test";
import { page } from "vite-plus/test/browser/context";
import { z } from "zod";

import { access } from "@/access";
import { userApi } from "@/access/contract";
import { frames } from "@/frames";
import { frames as frameCells, pages } from "@/frames/contract";
import { passApi, shareApi } from "@/frames/share";
import { home as homeApp } from "@/home";
import { queue } from "@/queue";
import { requests, serverClock } from "@/queue/cells";
import type { Request } from "@/queue/cells";
import { addInput } from "@/queue/contract";
import { routeTree } from "@/routes";
import { stage } from "@/stage";
import { stageContracts, stageFrames, stagePages } from "@/stage/contract";
import type { BoardFrame } from "@/stage/contract";
import { cancelStagePin, placeStagePin, stagePinDraft, startStagePin } from "@/stage/pins";
import { tabMeta } from "@/viewer/gate";

import { frameOnPage } from "./frame-page";

const canvas = "ia";

const stagePage = "stage:First visit";

const rowOf = (key: string, role: string, hash = 1): BoardFrame => ({
  canvas,
  key,
  screen: "home",
  state: "shown",
  role,
  note: "",
  width: 1000,
  height: 800,
  page: "First visit",
  pageOrder: 0,
  section: "Home",
  sectionOrder: 0,
  order: role === "owner" ? 0 : 1,
  module: "a".repeat(64),
  hash: hash.toString(16).padStart(64, "0"),
});

type AddInput = z.infer<typeof addInput>;

type Plan = "added" | "gone" | "fail";

const world = { adds: [] as AddInput[], plan: [] as Plan[], keys: new Map<string, number>() };

const requestOf = (n: number, stageKey: string, x: number, y: number): Request => ({
  canvas,
  id: `r${n}`,
  n,
  frameId: null,
  version: null,
  kit: 1,
  x,
  y,
  page: null,
  stageKey,
  stageRev: 1,
  author: "Lan",
  key: `key-${n}`.padEnd(16, "-"),
  status: "open",
  claimedBy: null,
  claimedUntil: null,
  claimedAt: null,
  tries: 0,
  queuedAt: 1,
  acceptedBy: null,
  created: 1,
  updated: 1,
});

const add = operation({
  label: "test.stageRequestAdd",
  input: addInput,
  depends: { rows: requests.controller },
  run: ({ rows }, { input }) => {
    world.adds.push(input);
    const seen = world.keys.get(input.key);
    if (seen !== undefined) return { kind: "added" as const, n: seen };

    const plan = world.plan.shift() ?? "added";
    if (plan === "fail") throw new Error("the stub server fails");
    if (plan === "gone" || !("stage" in input)) return { kind: "gone" as const };

    const n = world.keys.size + 1;
    world.keys.set(input.key, n);
    rows.set(requestOf(n, input.stage, input.x, input.y));
    return { kind: "added" as const, n };
  },
});

const addOnly = capsule({
  label: "test.stageQueue",
  exports: {
    viewer: rpc({
      "request.add": {
        input: addInput,
        output: z.discriminatedUnion("kind", [
          z.object({ kind: z.literal("added"), n: z.number() }),
          z.object({ kind: z.literal("gone") }),
        ]),
      },
    }),
  },
});

const write = operation({
  label: "test.stagePinWrite",
  input: z.object({ set: z.custom<BoardFrame[]>(), drop: z.array(z.string()) }),
  depends: { cells: stageFrames.controller, pages: stagePages.controller },
  run: ({ cells, pages }, { input }) => {
    for (const row of input.set) cells.set(row);
    for (const key of input.drop) cells.delete({ canvas, page: "First visit", key });
    pages.set({ canvas, page: "First visit", order: 0, frames: 2 });
  },
});

const seedRequest = operation({
  label: "test.stagePinSeed",
  input: z.custom<Request>(),
  depends: { rows: requests.controller },
  run: ({ rows }, { input }) => rows.set(input),
});

const notFound = operation({
  label: "test.stagePinAnswer",
  input: stageContracts["stage.answer"].input,
  run: () => ({ kind: "gone" as const }),
});

const person = "lagz0ne";
const startUrl = location.href;

const me = operation({
  label: "test.stagePinMe",
  input: userApi["users.me"].input,
  run: () => ({ kind: "me" as const, name: person, owner: true }),
});

const loginEnd = operation({
  label: "test.stagePinLoginEnd",
  input: userApi["login.end"].input,
  run: () => ({ kind: "ended" as const }),
});

const open = operation({
  label: "test.stagePinShareOpen",
  input: shareApi["share.open"].input,
  run: () => ({ kind: "open" as const, canvas, pass: "5".repeat(32) }),
});

const nameIt = operation({
  label: "test.stagePinShareName",
  input: passApi["share.name"].input,
  run: (_, { input }) => ({ kind: "named" as const, name: input.name }),
});

const heads = operation({
  label: "test.stagePinHeads",
  input: stageContracts["stage.heads"].input,
  run: () => ({ rev: 0, hashes: {} }),
});

const missing = operation({
  label: "test.stagePinMissing",
  input: stageContracts["stage.missing"].input,
  run: () => ({ missing: [] }),
});

const apply = operation({
  label: "test.stagePinApply",
  input: stageContracts["stage.apply"].input,
  run: () => ({ kind: "same" as const, rev: 0 }),
});

const seedCanvas = operation({
  label: "test.stagePinSeedCanvas",
  depends: { cells: frameCells.controller, list: pages.controller, clocks: serverClock.controller },
  run: ({ cells, list, clocks }) => {
    cells.set({
      canvas,
      id: "home1",
      page: "page-1",
      name: "Home",
      x: 0,
      y: 0,
      w: 400,
      h: 300,
      version: 1,
      status: "exploring",
    });
    list.set({ canvas, key: "page-1", name: "Page 1", order: 0, frames: 1 });
    clocks.set({ canvas, now: 1_800_000_000_000 });
  },
});

function address(key: string | null) {
  const url = new URL(startUrl);
  if (key !== null) url.searchParams.set("page", key);
  history.replaceState(history.state, "", url);
}

async function tab(server: Scope.Handle) {
  await page.viewport(1200, 800);

  const scope = await createScope({
    capsules: [
      exits({ store: localStorage }),
      memory.client({ peer: server, meta: tabMeta }),
      access.user({ remote: memory.client }),
      frames.board({ read: memory.client }),
      frames.viewer({ remote: memory.client }),
      frames.pass({ remote: memory.client }),
      queue.viewer({ remote: memory.client }),
      homeApp.board({ read: memory.client }),
      stage.board({ read: memory.client }),
      stage.api({ remote: memory.client }),
    ],
  }).ready;

  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [`/c/${canvas}`] }),
    context: { scope },
  });
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);

  onTestFinished(async () => {
    root.unmount();
    host.remove();
    await scope.close();
  });
  root.render(
    <ScopeProvider scope={scope}>
      <RouterProvider router={router} />
    </ScopeProvider>,
  );

  await expect.poll(() => shells(host).length).toBeGreaterThan(0);
  return { scope, host };
}

const shells = (host: Element) => [
  ...host.querySelectorAll<HTMLElement>('[aria-label="Frames"] [role="group"]'),
];

const shellOf = (host: Element, id: string) => shells(host).find((s) => s.dataset.id === id);

const addressPage = () => new URLSearchParams(location.search).get("page");

async function shown(at: string | null = stagePage) {
  world.adds.length = 0;
  world.plan.length = 0;
  world.keys.clear();
  address(at);

  const server = await createScope({
    capsules: [
      exits({ store: localStorage }),
      access.user({ implement: { "users.me": me, "login.end": loginEnd } }),
      frames.board({ serve: true }),
      frames.viewer({ implement: { "share.open": open } }),
      frames.pass({ implement: { "share.name": nameIt, "share.frame": frameOnPage } }),
      homeApp.board({ serve: true }),
      stage.board({ serve: true }),
      stage.api({
        implement: {
          "stage.answer": notFound,
          "stage.heads": heads,
          "stage.missing": missing,
          "stage.apply": apply,
        },
      }),
      addOnly.viewer({ implement: { "request.add": add } }),
      memory.server({
        services: [
          access.user,
          frames.board,
          frames.viewer,
          frames.pass,
          homeApp.board,
          stage.board,
          stage.api,
          addOnly.viewer,
        ],
      }),
    ],
  }).ready;
  server.run(seedCanvas);
  server.run(write, {
    input: { set: [rowOf("owner.home", "owner"), rowOf("lead.home", "lead")], drop: [] },
  });
  onTestFinished(async () => {
    history.replaceState(history.state, "", startUrl);
    await server.close();
  });

  const t = await tab(server);
  return { server, client: t.scope, host: t.host };
}

const requestButton = () => page.getByRole("button", { name: "Request", exact: true });
const pinArea = (key: string) => page.getByLabelText(`Place a pin on ${key}`);
const text = () => page.getByRole("textbox", { name: "Request text" });
const send = () => page.getByRole("button", { name: "Send" });
const cancel = () => page.getByRole("button", { name: "Cancel" });
const pinNumber = (n: number) => page.getByText(`#${n}`, { exact: true });

async function pinOnOwner() {
  await requestButton().click();
  await expect.element(requestButton()).toHaveAttribute("aria-pressed", "true");
  await expect.element(pinArea("owner.home")).toBeVisible();
  await pinArea("owner.home").click({ position: { x: 40, y: 40 } });
  await expect.element(text()).toBeVisible();
}

test("on a stage page of the canvas, Request in the dock, a click on a stage frame, a text and Send add a request on the stage key at the place of the click, and pin #1 shows there (SR1, decision 33, stage-pin)", async () => {
  await shown();
  await pinOnOwner();
  const area = pinArea("owner.home").element().getBoundingClientRect();
  await text().fill("Move the title up.");
  await send().click();

  await expect.element(pinNumber(1)).toBeVisible();
  expect(text().elements()).toHaveLength(0);
  expect(world.adds).toHaveLength(1);
  const sent = world.adds[0];
  if (!sent) throw new Error("no add");

  expect(sent).toMatchObject({
    canvas,
    frameId: null,
    version: null,
    stage: "owner.home",
    text: "Move the title up.",
  });
  expect(Math.abs(sent.x - (40 / area.width) * 1000)).toBeLessThan(3);
  expect(Math.abs(sent.y - (40 / area.height) * 800)).toBeLessThan(3);
  await expect.element(requestButton()).toHaveAttribute("aria-pressed", "false");
  expect(pinArea("owner.home").elements()).toHaveLength(0);
});

test("a stage write that changes the member keeps the pin at its place, and a write that drops the key shows the request as frame gone (SR2, APinKeepsItsPlace, APinOnAGoneKeyShowsGone)", async () => {
  const { server } = await shown();
  server.run(seedRequest, { input: requestOf(1, "lead.home", 250, 400) });
  await expect.element(pinNumber(1)).toBeVisible();
  const placeOf = () => {
    const pin = pinNumber(1).element();
    return pin instanceof HTMLElement ? [pin.style.left, pin.style.top] : [];
  };
  expect(placeOf()).toEqual(["25%", "50%"]);

  server.run(write, { input: { set: [rowOf("lead.home", "lead", 2)], drop: [] } });
  await expect.element(pinNumber(1)).toBeVisible();
  expect(placeOf()).toEqual(["25%", "50%"]);

  server.run(write, { input: { set: [], drop: ["lead.home"] } });
  const gone = page.getByRole("region", { name: "Requests on gone stage frames" });
  await expect.element(gone).toHaveTextContent("#1: frame gone (lead.home)");
});

test("an add on a gone key keeps the text and says so; a failed send keeps the text and hides Cancel, and the next Send has the same key (viewer-pin-post)", async () => {
  await shown();
  await pinOnOwner();
  await send().click();
  expect(world.adds).toHaveLength(0);

  await text().fill("Move the title up.");
  world.plan.push("gone", "fail");
  await send().click();
  await expect.element(page.getByText("This frame is gone. Nothing was sent.")).toBeVisible();
  await expect.element(text()).toHaveValue("Move the title up.");

  await send().click();
  await expect.element(page.getByText(/The save is not known/)).toBeVisible();
  expect(cancel().elements()).toHaveLength(0);
  await expect.element(text()).toHaveValue("Move the title up.");

  await send().click();
  await expect.element(pinNumber(1)).toBeVisible();
  const keys = world.adds.map((one) => one.key);
  expect(keys).toHaveLength(3);
  expect(new Set(keys).size).toBe(1);
});

test("while the save is not known, a new pin, a new Request and Cancel change nothing; after it, Cancel closes the pin", async () => {
  const { client } = await shown();
  await pinOnOwner();
  await text().fill("Move the title up.");
  world.plan.push("fail");
  await send().click();
  await expect.element(page.getByText(/The save is not known/)).toBeVisible();
  const held = client.resolve(stagePinDraft);

  const place = { canvas, stageKey: "lead.home", x: 1, y: 1 };
  expect(client.run(placeStagePin, { input: place })).toEqual({ kind: "held" });
  expect(client.run(startStagePin, { input: "lead.home" })).toEqual({ kind: "held" });
  expect(client.run(cancelStagePin)).toEqual({ kind: "held" });
  expect(client.resolve(stagePinDraft)).toEqual(held);

  world.plan.push("gone");
  await send().click();
  await expect.element(cancel()).toBeVisible();
  await cancel().click();
  expect(text().elements()).toHaveLength(0);
});

test("a request on a stage frame is not a pin of a canvas page; the Requests panel names its stage frame, and a pick turns to its stage page and marks the frame (decision 33)", async () => {
  const { server, host } = await shown("page-1");
  server.run(seedRequest, { input: requestOf(1, "lead.home", 250, 400) });
  await expect.poll(() => shellOf(host, "home1")).toBeTruthy();

  await page.getByRole("button", { name: "Requests", exact: true }).click();
  const row = page.getByRole("button", { name: /#1/ });
  await expect.element(row.getByText("On the stage frame lead.home")).toBeVisible();
  expect(page.getByRole("button", { name: "Request #1" }).elements()).toHaveLength(0);

  await row.click();
  await expect.poll(addressPage).toBe(stagePage);
  await expect.poll(() => shellOf(host, "lead.home")?.hasAttribute("data-found")).toBe(true);
  await expect.element(pinNumber(1)).toBeVisible();
});
