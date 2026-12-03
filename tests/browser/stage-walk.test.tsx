import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { exits } from "@tinkered/cli/test";
import { createScope, operation } from "@tinkered/core";
import type { Scope } from "@tinkered/core";
import { memory } from "@tinkered/core/testing";
import { ScopeProvider } from "@tinkered/react";
import { createRoot } from "react-dom/client";
import { expect, onTestFinished, test } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser/context";

import { access } from "@/access";
import { userApi } from "@/access/contract";
import { frames } from "@/frames";
import { frames as frameCells, pages } from "@/frames/contract";
import { passApi, shareApi } from "@/frames/share";
import { home as homeApp } from "@/home";
import { queue } from "@/queue";
import { serverClock } from "@/queue/cells";
import { routeTree } from "@/routes";
import { stage } from "@/stage";
import { stageContracts, stageFrames, stagePages } from "@/stage/contract";
import type { BoardFrame } from "@/stage/contract";
import { placeStagePin, stagePinDraft, stagePinFor, startStagePin } from "@/stage/pins";
import { stageMark } from "@/stage/reply";
import {
  startStageWalk,
  walkBack,
  walkClose,
  walkCompare,
  walkEscape,
  walkHeard,
  walkTarget,
} from "@/stage/walk";
import { stageWalk } from "@/stage/walking";
import { tabMeta } from "@/viewer/gate";

import { frameOnPage } from "./frame-page";

const canvas = "create";

const hashOf = (n: number) => n.toString(16).padStart(64, "0");

type Extra = Partial<BoardFrame> & Pick<BoardFrame, "key" | "screen" | "state">;

const rowOf = (n: number, extra: Extra): BoardFrame => ({
  canvas,
  role: "lead",
  note: "",
  width: 360,
  height: 300,
  page: "Project",
  pageOrder: 0,
  section: extra.screen,
  sectionOrder: n,
  order: 0,
  module: "a".repeat(64),
  hash: hashOf(n + 1),
  ...extra,
});

const projects = rowOf(0, {
  key: "lead.projects.shown",
  screen: "projects",
  state: "shown",
  path: "/projects",
});

const failed = rowOf(1, {
  key: "lead.projects.failed",
  screen: "projects",
  state: "failed",
  path: "/projects",
  order: 1,
  sectionOrder: 0,
});

const assets = rowOf(2, {
  key: "lead.assets.shown",
  screen: "assets",
  state: "shown",
  path: "/projects/$id/assets",
});

const visitorAssets = rowOf(3, {
  key: "visitor.assets.shown",
  screen: "assets",
  state: "shown",
  role: "visitor",
  path: "/projects/$id/assets",
  sectionOrder: 0,
});

const oneProject = rowOf(4, {
  key: "lead.project.shown",
  screen: "project",
  state: "shown",
  path: "/projects/$id",
});

const newProject = rowOf(5, {
  key: "lead.new.shown",
  screen: "new",
  state: "shown",
  path: "/projects/new",
});

const wide = rowOf(6, {
  key: "lead.wide.shown",
  screen: "wide",
  state: "shown",
  width: 6000,
  height: 4000,
});

const assetsLong = rowOf(7, {
  key: "lead.assets.shown@long",
  screen: "assets",
  state: "shown",
  path: "/projects/$id/assets",
  variant: "long",
});

const assetsPhone = rowOf(8, {
  key: "lead.assets.shown@base-390x844",
  screen: "assets",
  state: "shown",
  path: "/projects/$id/assets",
  variant: "base-390x844",
  width: 390,
  height: 844,
});

const seeded = [
  projects,
  failed,
  assets,
  visitorAssets,
  oneProject,
  newProject,
  wide,
  assetsLong,
  assetsPhone,
];

const person = "lagz0ne";
const startUrl = location.href;

const me = operation({
  label: "test.stageWalkMe",
  input: userApi["users.me"].input,
  run: () => ({ kind: "me" as const, name: person, owner: true }),
});

const loginEnd = operation({
  label: "test.stageWalkLoginEnd",
  input: userApi["login.end"].input,
  run: () => ({ kind: "ended" as const }),
});

const open = operation({
  label: "test.stageWalkShareOpen",
  input: shareApi["share.open"].input,
  run: () => ({ kind: "open" as const, canvas, pass: "5".repeat(32) }),
});

const nameIt = operation({
  label: "test.stageWalkShareName",
  input: passApi["share.name"].input,
  run: (_, { input }) => ({ kind: "named" as const, name: input.name }),
});

const heads = operation({
  label: "test.stageWalkHeads",
  input: stageContracts["stage.heads"].input,
  run: () => ({ rev: 0, hashes: {} }),
});

const missing = operation({
  label: "test.stageWalkMissing",
  input: stageContracts["stage.missing"].input,
  run: () => ({ missing: [] }),
});

const apply = operation({
  label: "test.stageWalkApply",
  input: stageContracts["stage.apply"].input,
  run: () => ({ kind: "same" as const, rev: 0 }),
});

const seedCanvas = operation({
  label: "test.stageWalkSeedCanvas",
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

async function serve(rows: BoardFrame[]) {
  const byKey = new Map(rows.map((row) => [row.key, row]));
  const answer = operation({
    label: "test.walkAnswer",
    input: stageContracts["stage.answer"].input,
    run: (_, { input }) => {
      const row = byKey.get(input.key);
      return row
        ? { kind: "found" as const, hash: row.hash, value: { kind: row.state }, replies: {} }
        : { kind: "gone" as const };
    },
  });
  const write = operation({
    label: "test.walkWrite",
    depends: { frames: stageFrames.controller, pages: stagePages.controller },
    run: ({ frames, pages }) => {
      for (const row of rows) frames.set(row);
      pages.set({ canvas, page: "Project", order: 0, frames: rows.length });
    },
  });

  address("stage:Project");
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
          "stage.answer": answer,
          "stage.heads": heads,
          "stage.missing": missing,
          "stage.apply": apply,
        },
      }),
      memory.server({
        services: [
          access.user,
          frames.board,
          frames.viewer,
          frames.pass,
          homeApp.board,
          stage.board,
          stage.api,
        ],
      }),
    ],
  }).ready;
  server.run(seedCanvas);
  server.run(write);
  onTestFinished(async () => {
    history.replaceState(history.state, "", startUrl);
    await server.close();
  });

  return tab(server);
}

const mapFrames = (host: Element) => shells(host).length;

const walkShown = () => document.querySelector(".e-stage-walk") !== null;

const shownKey = () =>
  document.querySelector<HTMLElement>(".e-stage-walk-frame")?.dataset.key ?? null;

const steps = () =>
  [...document.querySelectorAll('[aria-label="Steps"] li')].map((one) => one.textContent);

async function walkFrame() {
  await expect.poll(() => document.querySelector(".e-stage-walk-box iframe")).not.toBeNull();
  const frame = document.querySelector(".e-stage-walk-box iframe");
  if (!(frame instanceof HTMLIFrameElement)) throw new Error("no frame in the walk");
  return frame;
}

async function tell(data: unknown) {
  const frame = await walkFrame();
  dispatchEvent(new MessageEvent("message", { data, source: frame.contentWindow }));
}

test("Walk on a frame of a stage page opens the player over the page; a link click shows the frame of its path for the same role, a link with no frame keeps the step, and Back shows the step before (decision 33)", async () => {
  const { scope: client, host } = await serve(seeded.filter((row) => row !== wide));

  await expect.poll(() => mapFrames(host)).toBe(6);
  await expect
    .poll(() => host.querySelector('iframe[data-id="lead.projects.shown"]'))
    .not.toBeNull();
  const onMap = host.querySelector('iframe[data-id="lead.projects.shown"]');
  if (!(onMap instanceof HTMLIFrameElement)) throw new Error("no frame on the map");
  dispatchEvent(
    new MessageEvent("message", {
      data: { easel: stageMark, kind: "go", href: "/projects/p1/assets" },
      source: onMap.contentWindow,
    }),
  );
  expect(walkShown()).toBe(false);

  await page.getByRole("button", { name: "Walk from lead.projects.shown" }).click();
  await expect.poll(shownKey).toBe("lead.projects.shown");
  await expect.element(page.getByRole("region", { name: "Walk" })).toBeVisible();
  expect(document.querySelector(".e-stage-walk-box")?.getBoundingClientRect().width).toBeCloseTo(
    360,
    0,
  );

  await tell({ easel: stageMark, kind: "go", href: "/projects" });
  await tell({ easel: stageMark, kind: "go", href: "/projects/p1/assets?tab=files" });
  await expect.poll(shownKey).toBe("lead.assets.shown");
  expect(steps()).toEqual(["projects · shown", "assets · shown"]);

  await tell({ easel: stageMark, kind: "go", href: "/help" });
  await expect
    .element(page.getByRole("region", { name: "Walk" }).getByRole("status"))
    .toHaveTextContent("No frame has /help. The step stays.");
  expect(shownKey()).toBe("lead.assets.shown");

  await page.getByRole("button", { name: "Back" }).click();
  await expect.poll(shownKey).toBe("lead.projects.shown");
  expect(steps()).toEqual(["projects · shown"]);
  await expect.element(page.getByRole("button", { name: "Back" })).toBeDisabled();
  expect(client.run(walkBack)).toEqual({ kind: "first" });

  await page.getByRole("button", { name: "Close" }).click();
  await expect.poll(walkShown).toBe(false);
  expect(mapFrames(host)).toBe(6);
});

test("the player scales a frame larger than the window down to fit, and never scales a frame up", async () => {
  const { scope: client } = await serve(seeded);

  await client.run(startStageWalk, { input: wide });
  await expect.poll(shownKey).toBe("lead.wide.shown");
  const box = document.querySelector(".e-stage-walk-box")?.getBoundingClientRect();
  expect(box?.width).toBeLessThanOrEqual(innerWidth);
  expect(box?.height).toBeLessThanOrEqual(innerHeight);
  expect((box?.width ?? 0) / (box?.height ?? 1)).toBeCloseTo(6000 / 4000, 1);
});

test("a pick shows the frame of the new state; a state with no frame keeps the step, turns Request off and clears the pin mode, and Back shows the frame again", async () => {
  const { scope: client } = await serve(seeded);
  await client.run(startStageWalk, { input: projects });
  await expect.poll(shownKey).toBe("lead.projects.shown");

  await tell({
    easel: stageMark,
    kind: "waits",
    calls: [{ id: 4, call: "projects.list", kinds: ["failed", "empty"] }],
  });
  const answers = page.getByLabelText("Answers");
  await expect.element(answers.getByRole("button", { name: "failed" })).toBeVisible();
  await answers.getByRole("button", { name: "failed" }).click();
  await tell({ easel: stageMark, kind: "state", state: "failed" });
  await expect.poll(shownKey).toBe("lead.projects.failed");
  expect(steps()).toEqual(["projects · shown", "projects · failed"]);
  expect(document.querySelector('[aria-label="Answers"]')).toBeNull();

  await page.getByRole("button", { name: "Back" }).click();
  await expect.poll(shownKey).toBe("lead.projects.shown");
  const before = await walkFrame();
  client.run(startStagePin, { input: "lead.projects.shown" });
  await tell({ easel: stageMark, kind: "state", state: "empty" });
  await expect
    .element(page.getByRole("region", { name: "Walk" }).getByRole("status"))
    .toHaveTextContent(
      "The screen shows the state empty, and no frame has it. Request is off. Back shows the frame again.",
    );
  expect(client.controller(stagePinFor).get()).toBeNull();
  expect(document.querySelector(".e-stage-walk")?.textContent).not.toContain(
    "Request on lead · shown",
  );
  expect(shownKey()).toBe("lead.projects.shown");

  await page.getByRole("button", { name: "Back" }).click();
  await expect.poll(async () => (await walkFrame()) !== before).toBe(true);
  expect(document.querySelector('.e-stage-walk [role="status"]')).toBeNull();
  await expect.element(page.getByRole("button", { name: "Request on lead · shown" })).toBeVisible();
});

test("Compare shows the frame of the step in each variant at one height; no step changes while it shows; Escape ends Compare, then the walk", async () => {
  const { scope: client, host } = await serve(seeded);
  await client.run(startStageWalk, { input: assets });
  await expect.poll(shownKey).toBe("lead.assets.shown");

  await page.getByRole("button", { name: "Compare" }).click();
  const cells = () =>
    [...document.querySelectorAll<HTMLElement>(".e-stage-walk-cell")].map((one) => one.dataset.key);
  await expect
    .poll(cells)
    .toEqual(["lead.assets.shown", "lead.assets.shown@base-390x844", "lead.assets.shown@long"]);
  expect(
    [...document.querySelectorAll(".e-stage-walk-cell figcaption")].map((one) => one.textContent),
  ).toEqual(["lead.assets.shown · 360x300", "base-390x844 · 390x844", "long · 360x300"]);
  await expect.element(page.getByRole("button", { name: "Back" })).toBeDisabled();
  const go = { easel: stageMark, kind: "go", href: "/projects" } as const;
  await expect(client.run(walkHeard, { input: { post: go, rows: seeded } })).resolves.toEqual({
    kind: "held",
  });

  await page.getByRole("button", { name: "Compare" }).click();
  await expect.poll(shownKey).toBe("lead.assets.shown");
  await expect(client.run(walkCompare, { input: { rows: seeded } })).resolves.toEqual({
    kind: "on",
  });
  await expect(client.run(walkCompare, { input: { rows: seeded } })).resolves.toEqual({
    kind: "off",
  });
  await page.getByRole("button", { name: "Compare" }).click();
  await expect.poll(cells).toHaveLength(3);

  page.getByRole("button", { name: "Compare" }).element().focus();
  await userEvent.keyboard("{Escape}");
  await expect.poll(shownKey).toBe("lead.assets.shown");
  page.getByRole("button", { name: "Close" }).element().focus();
  await userEvent.keyboard("{Escape}");
  await expect.poll(walkShown).toBe(false);
  expect(mapFrames(host)).toBe(7);
});

test("while a request pin is open, no link, pick, Back, Compare or Close changes the walk; Escape closes the pin first", async () => {
  const { scope: client } = await serve(seeded);
  await client.run(startStageWalk, { input: projects });
  await expect.poll(shownKey).toBe("lead.projects.shown");

  client.run(placeStagePin, { input: { canvas, stageKey: "lead.projects.shown", x: 10, y: 10 } });
  const go = { easel: stageMark, kind: "go", href: "/projects/p1/assets" } as const;
  await expect(client.run(walkHeard, { input: { post: go, rows: seeded } })).resolves.toEqual({
    kind: "held",
  });
  const state = { easel: stageMark, kind: "state", state: "failed" } as const;
  await expect(client.run(walkHeard, { input: { post: state, rows: seeded } })).resolves.toEqual({
    kind: "held",
  });
  expect(client.run(walkBack)).toEqual({ kind: "held" });
  await expect(client.run(walkCompare, { input: { rows: seeded } })).resolves.toEqual({
    kind: "held",
  });
  expect(client.run(walkClose)).toEqual({ kind: "held" });
  expect(shownKey()).toBe("lead.projects.shown");

  expect(client.run(walkEscape)).toEqual({ kind: "pinClosed" });
  expect(client.controller(stagePinDraft).get()).toBeNull();
  await expect(client.run(walkHeard, { input: { post: go, rows: seeded } })).resolves.toEqual({
    kind: "moved",
  });
  await expect.poll(shownKey).toBe("lead.assets.shown");
  await expect(client.run(walkHeard, { input: { post: go, rows: seeded } })).resolves.toEqual({
    kind: "same",
  });

  expect(client.run(walkEscape)).toEqual({ kind: "closed" });
  expect(client.controller(stageWalk).get()).toBeNull();
  expect(client.run(walkEscape)).toEqual({ kind: "notWalking" });
  expect(client.run(walkBack)).toEqual({ kind: "notWalking" });
  await expect(client.run(walkCompare, { input: { rows: seeded } })).resolves.toEqual({
    kind: "notWalking",
  });
  await expect(client.run(walkHeard, { input: { post: go, rows: seeded } })).resolves.toEqual({
    kind: "notWalking",
  });
});

test("a link goes to the route pattern with the fewest free parts, and to no frame when no pattern fits", async () => {
  const { scope: client } = await serve(seeded);

  expect(
    client.run(walkTarget, { input: { rows: seeded, from: projects, href: "/projects/new" } })?.key,
  ).toBe("lead.new.shown");
  expect(
    client.run(walkTarget, { input: { rows: seeded, from: projects, href: "/projects/p7" } })?.key,
  ).toBe("lead.project.shown");
  expect(
    client.run(walkTarget, {
      input: { rows: seeded, from: visitorAssets, href: "/projects/p7/assets" },
    })?.key,
  ).toBe("visitor.assets.shown");
  expect(
    client.run(walkTarget, { input: { rows: seeded, from: projects, href: "/nope/p7" } }),
  ).toBeNull();
});
