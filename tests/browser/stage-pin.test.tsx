import { exits } from "@tinkered/cli/test";
import { capsule, createScope, operation, rpc } from "@tinkered/core";
import { memory } from "@tinkered/core/testing";
import { ScopeProvider } from "@tinkered/react";
import { createRoot } from "react-dom/client";
import { expect, onTestFinished, test } from "vite-plus/test";
import { page } from "vite-plus/test/browser/context";
import { z } from "zod";

import { frames } from "@/frames";
import { queue } from "@/queue";
import { requests } from "@/queue/cells";
import type { Request } from "@/queue/cells";
import { addInput } from "@/queue/contract";
import { stage } from "@/stage";
import { stageContracts, stageFrames, stagePages } from "@/stage/contract";
import type { BoardFrame } from "@/stage/contract";
import { StageLayer } from "@/stage/layer";
import {
  cancelStagePin,
  placeStagePin,
  StageGonePins,
  StagePinBar,
  StagePins,
  stagePinDraft,
  startStagePin,
} from "@/stage/pins";

const canvas = "ia";

const pinViews = { Over: StagePins, Under: StagePinBar, Gone: StageGonePins };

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

async function shown() {
  world.adds.length = 0;
  world.plan.length = 0;
  world.keys.clear();
  await page.viewport(1200, 800);

  const server = await createScope({
    capsules: [
      exits({ store: localStorage }),
      frames.board({ serve: true }),
      stage.board({ serve: true }),
      stage.api({
        implement: {
          "stage.answer": notFound,
          "stage.heads": operation({
            label: "test.stagePinHeads",
            input: stageContracts["stage.heads"].input,
            run: () => ({ rev: 0, hashes: {} }),
          }),
          "stage.missing": operation({
            label: "test.stagePinMissing",
            input: stageContracts["stage.missing"].input,
            run: () => ({ missing: [] }),
          }),
          "stage.apply": operation({
            label: "test.stagePinApply",
            input: stageContracts["stage.apply"].input,
            run: () => ({ kind: "same" as const, rev: 0 }),
          }),
        },
      }),
      addOnly.viewer({ implement: { "request.add": add } }),
      memory.server({ services: [frames.board, stage.board, stage.api, addOnly.viewer] }),
    ],
  }).ready;
  server.run(write, {
    input: { set: [rowOf("owner.home", "owner"), rowOf("lead.home", "lead")], drop: [] },
  });

  const client = await createScope({
    capsules: [
      exits({ store: localStorage }),
      memory.client({ peer: server }),
      frames.board({ read: memory.client }),
      stage.board({ read: memory.client }),
      stage.api({ remote: memory.client }),
      queue.viewer({ remote: memory.client }),
    ],
  }).ready;

  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  root.render(
    <ScopeProvider scope={client}>
      <StageLayer canvas={canvas} pins={pinViews} />
    </ScopeProvider>,
  );
  onTestFinished(async () => {
    root.unmount();
    host.remove();
    await client.close();
    await server.close();
  });
  await expect.element(requestOn("owner")).toBeVisible();
  return { server, client };
}

const requestOn = (role: string) =>
  page.getByRole("button", { name: `Request on ${role} · shown` });

const pinArea = (key: string) => page.getByLabelText(`Place a pin on ${key}`);
const text = () => page.getByRole("textbox", { name: "Request text" });
const send = () => page.getByRole("button", { name: "Send" });
const cancel = () => page.getByRole("button", { name: "Cancel" });
const pinNumber = (n: number) => page.getByText(`#${n}`, { exact: true });

async function pinOnOwner() {
  await requestOn("owner").click();
  await expect.element(requestOn("owner")).toHaveAttribute("aria-pressed", "true");
  await pinArea("owner.home").click({ position: { x: 40, y: 40 } });
  await expect.element(text()).toBeVisible();
}

test("Request, a click on a stage frame, a text and Send add a request on the stage key at the place of the click, and pin #1 shows there (SR1, stage-pin)", async () => {
  await shown();
  await pinOnOwner();
  await text().fill("Move the title up.");
  await send().click();

  await expect.element(pinNumber(1)).toBeVisible();
  expect(text().elements()).toHaveLength(0);
  expect(world.adds).toHaveLength(1);
  expect(world.adds[0]).toMatchObject({
    canvas,
    frameId: null,
    version: null,
    stage: "owner.home",
    x: 100,
    y: 100,
    text: "Move the title up.",
  });
  expect(requestOn("owner").element()).toHaveAttribute("aria-pressed", "false");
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
  expect(await client.run(placeStagePin, { input: place })).toEqual({ kind: "held" });
  expect(await client.run(startStagePin, { input: "lead.home" })).toEqual({ kind: "held" });
  expect(await client.run(cancelStagePin)).toEqual({ kind: "held" });
  expect(client.resolve(stagePinDraft)).toEqual(held);

  world.plan.push("gone");
  await send().click();
  await expect.element(cancel()).toBeVisible();
  await cancel().click();
  expect(text().elements()).toHaveLength(0);
  expect(requestOn("owner").element()).toHaveAttribute("aria-pressed", "false");
});
