import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { exits } from "@tinkered/cli/test";
import { createScope, operation, transport } from "@tinkered/core";
import type { Scope } from "@tinkered/core";
import { memory } from "@tinkered/core/testing";
import { ScopeProvider } from "@tinkered/react";
import { createRoot } from "react-dom/client";
import { expect, onTestFinished, test } from "vite-plus/test";
import { page } from "vite-plus/test/browser/context";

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
import { nameKey, tabMeta } from "@/viewer/gate";

import { frameOnPage } from "./frame-page";

const canvas = "studio";
const live = "e".repeat(32);
const pass = "5".repeat(32);
const person = "lagz0ne";
const serverNow = 1_800_000_000_000;
const startUrl = location.href;
const moduleName = "a".repeat(64);

const hashOf = (n: number) => n.toString(16).padStart(64, "0");

const sizes = [
  [
    { width: 360, height: 200 },
    { width: 300, height: 260 },
    ...Array.from({ length: 5 }, () => ({ width: 300, height: 200 })),
  ],
  Array.from({ length: 7 }, () => ({ width: 300, height: 200 })),
];

const sectionNames = ["Sign in", "Home"];

const rows: BoardFrame[] = sizes.flatMap((row, section) =>
  row.map((size, order) => ({
    canvas,
    key: `s${section}.f${order}`,
    screen: sectionNames[section] ?? "",
    state: `state-${order}`,
    role: "owner",
    note: "",
    ...size,
    page: "Studio",
    pageOrder: 0,
    section: sectionNames[section] ?? "",
    sectionOrder: section,
    order,
    module: moduleName,
    hash: hashOf(section * 100 + order + 1),
  })),
);

const world = { asked: [] as string[], watched: [] as string[] };

const me = operation({
  label: "test.stageCanvasMe",
  input: userApi["users.me"].input,
  run: () => ({ kind: "me" as const, name: person, owner: true }),
});

const loginEnd = operation({
  label: "test.stageCanvasLoginEnd",
  input: userApi["login.end"].input,
  run: () => ({ kind: "ended" as const }),
});

const open = operation({
  label: "test.stageCanvasShareOpen",
  input: shareApi["share.open"].input,
  run: () => ({ kind: "open" as const, canvas, pass }),
});

const nameIt = operation({
  label: "test.stageCanvasShareName",
  input: passApi["share.name"].input,
  run: (_, { input }) => ({ kind: "named" as const, name: input.name }),
});

const answer = operation({
  label: "test.stageCanvasAnswer",
  input: stageContracts["stage.answer"].input,
  run: (_, { input }) => {
    world.asked.push(input.key);
    const row = rows.find((one) => one.key === input.key);
    return row
      ? { kind: "found" as const, hash: row.hash, value: { kind: "name" }, replies: {} }
      : { kind: "gone" as const };
  },
});

const heads = operation({
  label: "test.stageCanvasHeads",
  input: stageContracts["stage.heads"].input,
  run: () => ({ rev: 0, hashes: {} }),
});

const missing = operation({
  label: "test.stageCanvasMissing",
  input: stageContracts["stage.missing"].input,
  run: () => ({ missing: [] }),
});

const apply = operation({
  label: "test.stageCanvasApply",
  input: stageContracts["stage.apply"].input,
  run: () => ({ kind: "same" as const, rev: 0 }),
});

const seed = operation({
  label: "test.stageCanvasSeed",
  depends: {
    cells: frameCells.controller,
    list: pages.controller,
    clocks: serverClock.controller,
    stageRows: stageFrames.controller,
    stageList: stagePages.controller,
  },
  run: ({ cells, list, clocks, stageRows, stageList }) => {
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
    clocks.set({ canvas, now: serverNow });
    for (const row of rows) stageRows.set(row);
    stageList.set({ canvas, page: "Studio", order: 0, frames: rows.length });
  },
});

async function serve() {
  world.asked.length = 0;
  world.watched.length = 0;
  localStorage.removeItem(nameKey);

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

  server.run(seed);
  onTestFinished(async () => {
    history.replaceState(history.state, "", startUrl);
    await server.close();
  });
  return server;
}

const countWatch = operation({
  label: "test.stageCanvasWatch",
  input: transport.watchInput,
  depends: { inner: memory.client.watch },
  run: ({ inner }, { input }) => {
    world.watched.push(JSON.stringify({ address: input.address, value: input.value }));
    return inner.run({ input });
  },
});

function address(key: string | null) {
  const url = new URL(startUrl);
  if (key !== null) url.searchParams.set("page", key);
  history.replaceState(history.state, "", url);
}

async function tab(server: Scope.Handle, path: string) {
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
      stage.board({ read: { call: memory.client.call, watch: countWatch } }),
      stage.api({ remote: memory.client }),
    ],
  }).ready;

  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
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

const region = (host: Element) => {
  const found = host.querySelector<HTMLElement>('[aria-label="Frames"]');
  if (!found) throw new Error("no region of frames");
  return found;
};

const shells = (host: Element) => [
  ...host.querySelectorAll<HTMLElement>('[aria-label="Frames"] [role="group"]'),
];

const shellOf = (host: Element, id: string) => shells(host).find((s) => s.dataset.id === id);

const idsOf = (host: Element) =>
  shells(host)
    .map((s) => s.dataset.id ?? "")
    .toSorted((a, b) => a.localeCompare(b));

const liveIds = (host: Element) =>
  [...host.querySelectorAll<HTMLIFrameElement>('[aria-label="Frames"] iframe')]
    .map((one) => one.dataset.id ?? "")
    .toSorted((a, b) => a.localeCompare(b));

const scaleOf = (host: Element) => {
  const world = host.querySelector<HTMLElement>(".e-world");
  return Number(/scale\(([^)]+)\)/.exec(world?.style.transform ?? "")?.[1] ?? "NaN");
};

const addressPage = () => new URLSearchParams(location.search).get("page");

const pagesButton = () => page.getByRole("button", { name: "Pages" });

const pagesMenu = () => page.getByRole("menu", { name: "Pages" });

const stageKeys = rows.map((row) => row.key).toSorted((a, b) => a.localeCompare(b));

test("the page list shows the canvas pages first, then each stage page with the mark stage; a pick of a stage page names stage:<page> in the address and shows its frames (decision 29)", async () => {
  address(null);
  const t = await tab(await serve(), `/c/${canvas}`);
  await expect.poll(() => idsOf(t.host)).toEqual(["home1"]);
  await expect.poll(addressPage).toBe("page-1");

  await pagesButton().click();
  await expect.element(pagesMenu()).toBeVisible();
  const items = pagesMenu().getByRole("menuitemradio");
  await expect
    .poll(() => items.elements().map((one) => one.getAttribute("aria-label")))
    .toEqual(["Page 1, 1 frame", "Studio, stage page, 14 frames"]);
  expect(items.last().element().textContent).toContain("stage");
  expect(items.first().element().textContent).not.toContain("stage");

  await items.last().click();
  await expect.poll(() => idsOf(t.host)).toEqual(stageKeys);
  expect(addressPage()).toBe("stage:Studio");
  await expect.element(pagesButton()).toHaveTextContent("Studio");
});

test("a stage page places each section as a row under its name: 80 px between frames, and the next row 160 px below the tallest frame of the row before (decision 30)", async () => {
  address("stage:Studio");
  const t = await tab(await serve(), `/c/${canvas}`);
  await expect.poll(() => idsOf(t.host)).toEqual(stageKeys);

  const placeOf = (key: string) => {
    const one = shellOf(t.host, key);
    return [one?.dataset.x, one?.dataset.y, one?.style.left, one?.style.width].join(" ");
  };
  expect(placeOf("s0.f0")).toBe("0 0 0px 360px");
  expect(placeOf("s0.f1")).toBe("440 0 440px 300px");
  expect(placeOf("s0.f2")).toBe("820 0 820px 300px");
  expect(placeOf("s1.f0")).toBe("0 420 0px 300px");
  expect(placeOf("s1.f1")).toBe("380 420 380px 300px");
  expect(shellOf(t.host, "s0.f1")?.dataset.h).toBe("260");

  const names = [...t.host.querySelectorAll<HTMLElement>(".e-section")].map(
    (one) => `${one.textContent} ${one.style.left} ${one.style.top}`,
  );
  expect(names).toEqual(["Sign in 0px 0px", "Home 0px 420px"]);
});

test("a stage frame in view gets its live document in a sandbox of allow-scripts allow-forms with its stage module, and stage.answer is asked only for the live frames (decision 32)", async () => {
  address("stage:Studio");
  const t = await tab(await serve(), `/c/${canvas}`);
  await expect.poll(() => idsOf(t.host)).toEqual(stageKeys);

  await expect.poll(() => liveIds(t.host).length).toBe(12);
  await expect
    .poll(() => world.asked.toSorted((a, b) => a.localeCompare(b)))
    .toEqual(liveIds(t.host));
  expect(world.asked.length).toBeLessThan(rows.length);

  for (const doc of t.host.querySelectorAll<HTMLIFrameElement>('[aria-label="Frames"] iframe')) {
    expect(doc.getAttribute("sandbox")).toBe("allow-scripts allow-forms");
    expect(doc.srcdoc).toContain(`/api/stage/m/${moduleName}`);
    expect(doc.srcdoc).toContain('easel:"painted"');
  }
  const cold = stageKeys.filter((key) => !liveIds(t.host).includes(key));
  expect(cold).toHaveLength(2);
  for (const key of cold) {
    expect(shellOf(t.host, key)?.querySelector(".e-card")?.textContent).toContain("as owner");
  }
});

test("a drag on a stage frame does not move it, and a zoom changes the scale of the world (decision 31)", async () => {
  address("stage:Studio");
  const t = await tab(await serve(), `/c/${canvas}`);
  await expect.poll(() => idsOf(t.host)).toEqual(stageKeys);
  await expect.poll(() => scaleOf(t.host)).toBeLessThan(1);

  const shell = shellOf(t.host, "s0.f1");
  if (!shell) throw new Error("no frame s0.f1");
  const box = shell.getBoundingClientRect();
  const from = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  const send = (type: string, x: number, y: number) =>
    region(t.host).dispatchEvent(
      new PointerEvent(type, { pointerId: 1, button: 0, clientX: x, clientY: y, bubbles: true }),
    );
  send("pointerdown", from.x, from.y);
  send("pointermove", from.x + 120, from.y + 60);
  send("pointerup", from.x + 120, from.y + 60);

  expect([shell.style.left, shell.style.top, shell.dataset.x, shell.dataset.y]).toEqual([
    "440px",
    "0px",
    "440",
    "0",
  ]);

  const before = scaleOf(t.host);
  window.dispatchEvent(
    new KeyboardEvent("keydown", {
      key: "=",
      code: "Equal",
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    }),
  );
  await expect.poll(() => scaleOf(t.host)).toBeGreaterThan(before);
});

test("the share viewer shows no stage page and reads no stage cell (decision 29)", async () => {
  address("stage:Studio");
  const t = await tab(await serve(), `/s/${live}`);
  await expect.poll(() => idsOf(t.host)).toEqual(["home1"]);
  await expect.poll(addressPage).toBe("page-1");

  await pagesButton().click();
  const items = pagesMenu().getByRole("menuitemradio");
  await expect
    .poll(() => items.elements().map((one) => one.getAttribute("aria-label")))
    .toEqual(["Page 1, 1 frame"]);
  expect(world.watched.filter((one) => one.includes("stage."))).toEqual([]);
  expect(world.asked).toEqual([]);
});
