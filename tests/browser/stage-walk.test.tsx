import { exits } from "@tinkered/cli/test";
import { createScope, operation } from "@tinkered/core";
import type { Scope } from "@tinkered/core";
import { memory } from "@tinkered/core/testing";
import { ScopeProvider } from "@tinkered/react";
import { createRoot } from "react-dom/client";
import { expect, onTestFinished, test } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser/context";

import { stage } from "@/stage";
import { stageContracts, stageFrames, stagePages } from "@/stage/contract";
import type { BoardFrame } from "@/stage/contract";
import { StageLayer } from "@/stage/layer";
import type { StagePinViews } from "@/stage/layer";
import { placeStagePin, stagePinDraft, stagePinFor, startStagePin } from "@/stage/pins";
import { stageMark } from "@/stage/reply";
import {
  StageWalkPlayer,
  WalkMark,
  walkBack,
  walkClose,
  walkCompare,
  walkEscape,
  walkHeard,
  walkTarget,
} from "@/stage/walk";
import { stageWalk } from "@/stage/walking";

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
  const heads = operation({
    label: "test.walkHeads",
    input: stageContracts["stage.heads"].input,
    run: () => ({ rev: 0, hashes: {} }),
  });
  const missing = operation({
    label: "test.walkMissing",
    input: stageContracts["stage.missing"].input,
    run: () => ({ missing: [] }),
  });
  const apply = operation({
    label: "test.walkApply",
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
  const client = await createScope({
    capsules: [
      exits({ store: localStorage }),
      memory.client({ peer: server }),
      stage.board({ read: { call: memory.client.call, watch: memory.client.watch } }),
      stage.api({ remote: memory.client }),
    ],
  }).ready;

  server.run(write);
  onTestFinished(async () => {
    await client.close();
    await server.close();
  });
  return client;
}

function NoPins() {
  return <></>;
}

function RequestButton({ row }: { row: BoardFrame }) {
  return <button type="button">Request on {row.key}</button>;
}

const pins: StagePinViews = { Over: NoPins, Under: RequestButton, Gone: NoPins };

const walkViews = { Mark: WalkMark, Player: StageWalkPlayer };

function shown(client: Scope.Handle) {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  root.render(
    <ScopeProvider scope={client}>
      <StageLayer canvas={canvas} pins={pins} walk={walkViews} />
    </ScopeProvider>,
  );
  onTestFinished(() => {
    root.unmount();
    host.remove();
  });
  return host;
}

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

test("Walk opens the player on a frame in place of the map; a link click shows the frame of its path for the same role, a link with no frame keeps the step, and Back shows the step before", async () => {
  const client = await serve(seeded);
  const host = shown(client);

  await expect.poll(() => host.querySelectorAll(".e-stage-frame").length).toBe(7);
  await expect
    .poll(() => host.querySelector('iframe[data-key="lead.projects.shown"]'))
    .not.toBeNull();
  const onMap = host.querySelector('iframe[data-key="lead.projects.shown"]');
  if (!(onMap instanceof HTMLIFrameElement)) throw new Error("no frame on the map");
  dispatchEvent(
    new MessageEvent("message", {
      data: { easel: stageMark, kind: "go", href: "/projects/p1/assets" },
      source: onMap.contentWindow,
    }),
  );
  expect(host.querySelector(".e-stage-walk")).toBeNull();

  await page.getByRole("button", { name: "Walk from lead.projects.shown" }).click();
  await expect.poll(shownKey).toBe("lead.projects.shown");
  expect(host.querySelectorAll(".e-stage-frame").length).toBe(0);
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
    .element(page.getByRole("status"))
    .toHaveTextContent("No frame has /help. The step stays.");
  expect(shownKey()).toBe("lead.assets.shown");

  await page.getByRole("button", { name: "Back" }).click();
  await expect.poll(shownKey).toBe("lead.projects.shown");
  expect(steps()).toEqual(["projects · shown"]);
  await expect.element(page.getByRole("button", { name: "Back" })).toBeDisabled();
  expect(client.run(walkBack)).toEqual({ kind: "first" });

  await page.getByRole("button", { name: "Close" }).click();
  await expect.poll(() => host.querySelectorAll(".e-stage-frame").length).toBe(7);
});

test("the player scales a frame larger than the window down to fit, and never scales a frame up", async () => {
  const client = await serve(seeded);
  shown(client);

  await page.getByRole("button", { name: "Walk from lead.wide.shown" }).click();
  await expect.poll(shownKey).toBe("lead.wide.shown");
  const box = document.querySelector(".e-stage-walk-box")?.getBoundingClientRect();
  expect(box?.width).toBeLessThanOrEqual(innerWidth);
  expect(box?.height).toBeLessThanOrEqual(innerHeight);
  expect((box?.width ?? 0) / (box?.height ?? 1)).toBeCloseTo(6000 / 4000, 1);
});

test("a pick shows the frame of the new state; a state with no frame keeps the step, turns Request off and clears the pin mode, and Back shows the frame again", async () => {
  const client = await serve(seeded);
  shown(client);
  await page.getByRole("button", { name: "Walk from lead.projects.shown" }).click();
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
    .element(page.getByRole("status"))
    .toHaveTextContent(
      "The screen shows the state empty, and no frame has it. Request is off. Back shows the frame again.",
    );
  expect(client.controller(stagePinFor).get()).toBeNull();
  expect(document.body.textContent).not.toContain("Request on lead.projects.shown");
  expect(shownKey()).toBe("lead.projects.shown");

  await page.getByRole("button", { name: "Back" }).click();
  await expect.poll(async () => (await walkFrame()) !== before).toBe(true);
  expect(document.querySelector('[role="status"]')).toBeNull();
  await expect
    .element(page.getByRole("button", { name: "Request on lead.projects.shown" }))
    .toBeVisible();
});

test("Compare shows the frame of the step in each variant at one height; no step changes while it shows; Escape ends Compare, then the walk", async () => {
  const client = await serve(seeded);
  const host = shown(client);
  await page.getByRole("button", { name: "Walk from lead.assets.shown" }).click();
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
  await expect.poll(() => host.querySelectorAll(".e-stage-frame").length).toBe(7);
});

test("while a request pin is open, no link, pick, Back, Compare or Close changes the walk; Escape closes the pin first", async () => {
  const client = await serve(seeded);
  shown(client);
  await page.getByRole("button", { name: "Walk from lead.projects.shown" }).click();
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
  const client = await serve(seeded);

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
