import { exits } from "@tinkered/cli/test";
import { capsule, createScope, operation, rpc } from "@tinkered/core";
import type { Scope } from "@tinkered/core";
import { makeTestClock, memory, preset } from "@tinkered/core/testing";
import { ScopeProvider } from "@tinkered/react";
import { createRoot } from "react-dom/client";
import { expect, onTestFinished, test } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser/context";
import { z } from "zod";

import { frames } from "@/frames";
import { sectionHead, sections } from "@/frames/arrange";
import { frames as frameCells, framesBoard } from "@/frames/contract";
import { kit as kitCells } from "@/kit/cells";
import { queue } from "@/queue";
import { messages, requests, serverClock } from "@/queue/cells";
import { requestContracts } from "@/queue/contract";
import { Canvas } from "@/viewer/canvas";
import { drafts, pickPlace, requestMode } from "@/viewer/draft";
import { nameKey } from "@/viewer/gate";
import { pickBoard, pickFrame, switchPicks } from "@/viewer/switches";

const canvas = "home";
const restMs = 120;
const startUrl = location.href;

const offer = `{easel:"axes",locales:[],config:{theme:{values:["light","dark"],default:"light",name:"theme"}},fixtures:["empty","many"]}`;

const appJs = (id: string) =>
  `const me=Math.random();let port=null;const hello=()=>{if(port)return;parent.postMessage({easel:"hello"},"*");setTimeout(hello,50)};addEventListener("message",(e)=>{if(e.source!==parent)return;if(e.ports[0]){port?.close();port=e.ports[0];port.postMessage(${offer})}const d=e.data;if(d&&typeof d.probe==="number")parent.postMessage({probe:d.probe,id:${JSON.stringify(id)},me,axes:document.getElementById("easel-axes").textContent},"*")});parent.postMessage({drawn:${JSON.stringify(id)},me,axes:document.getElementById("easel-axes")?.textContent??""},"*");const tell=()=>parent.postMessage({shownAxes:${JSON.stringify(id)},axes:document.getElementById("easel-axes")?.textContent??""},"*");new MutationObserver(tell).observe(document.documentElement,{subtree:true,childList:true,characterData:true});tell();hello();`;

const noRuntime = { address: "/api/runtime/1/none/", imports: {} };

const sourceId = "src";

const shownCase = z.object({
  name: z.string(),
  fixture: z.string().nullable(),
  switches: z.record(z.string(), z.string()),
});

const servedIds = new Set<string>();

const loadDocs = operation({
  label: "test.loadCaseDocs",
  input: z.object({ canvas: z.string() }).catchall(z.unknown()),
  run: (_, { input }) => {
    const id = typeof input.id === "string" ? input.id : "";
    if (!servedIds.has(id)) return [];

    const app = { js: appJs(id), kit: 1, runtime: noRuntime };
    return [{ canvas: input.canvas, id, version: 1, html: "", css: "", app }];
  },
});

const put = operation({
  label: "test.putCaseFrame",
  input: z.object({ id: z.string(), x: z.number(), shown: shownCase.nullable() }),
  depends: { cells: frameCells.controller, invalidate: framesBoard.invalidate },
  run: async ({ cells, invalidate }, { input: { id, x, shown } }) => {
    servedIds.add(id);
    cells.set({
      id,
      x,
      y: 0,
      canvas,
      page: "page-1",
      name: `Frame ${id}`,
      w: 320,
      h: 200,
      version: 1,
      status: "exploring",
      case: shown === null ? null : { source: sourceId, ...shown },
    });
    await invalidate.run({ input: { docs: { canvas, id } } });
  },
});

const setKit = operation({
  label: "test.setCaseKit",
  depends: { cells: kitCells.atScope.controller },
  run: async ({ cells }) =>
    cells.set({ canvas, kit: 1, look: ":root{}", css: "", pieces: [], texts: {} }),
});

const groupName = "Frame src · cases";

const putSection = operation({
  label: "test.putCaseSection",
  input: z.object({ w: z.number() }),
  depends: { cells: sections.controller },
  run: async ({ cells }, { input: { w } }) =>
    cells.set({
      canvas,
      page: "page-1",
      key: "src-cases",
      name: groupName,
      x: -40,
      y: -160,
      w,
      h: 400,
    }),
});

const manyCase = { name: "many", fixture: "many", switches: {} };

const darkEmptyCase = { name: "dark-empty", fixture: "empty", switches: { theme: "dark" } };

async function boot(manyId = "many") {
  servedIds.clear();
  sentTo.length = 0;
  const server = await createScope({
    capsules: [
      exits({ store: localStorage }),
      frames.board({ serve: true, load: { docs: loadDocs } }),
      addOnly.viewer({ implement: { "request.add": addOnCase } }),
      memory.server({ services: [frames.board, addOnly.viewer] }),
    ],
  }).ready;
  onTestFinished(async () => {
    await server.close();
  });
  await server.run(setKit);
  await server.run(put, { input: { id: sourceId, x: 0, shown: null } });
  await server.run(put, { input: { id: manyId, x: 400, shown: manyCase } });
  await server.run(put, { input: { id: "dark-empty", x: 800, shown: darkEmptyCase } });

  return server;
}

function address(search: string) {
  const url = new URL(startUrl);
  url.search = search;
  history.replaceState(history.state, "", url);
  onTestFinished(() => history.replaceState(history.state, "", startUrl));
}

let tabsOpened = 0;

async function tab(server: Scope.Handle) {
  await page.viewport(1400, 800);
  const clock = makeTestClock();
  const scope = await createScope({
    clock,
    capsules: [
      exits({ store: localStorage }),
      memory.client({ peer: server }),
      frames.board({ read: memory.client }),
      queue.viewer({ remote: memory.client }),
    ],
  }).ready;
  const host = document.body.appendChild(document.createElement("div"));
  host.dataset.testid = `tab-${++tabsOpened}`;
  const root = createRoot(host);
  onTestFinished(async () => {
    root.unmount();
    await scope.close();
  });
  root.render(
    <ScopeProvider scope={scope}>
      <Canvas canvas={canvas} opening={<p>Opening</p>} />
    </ScopeProvider>,
  );

  return { clock, scope, host };
}

const rafs = (n: number) =>
  new Promise<void>((done) => {
    const step = (left: number) => (left ? requestAnimationFrame(() => step(left - 1)) : done());
    step(n);
  });

const region = () => page.getByRole("region", { name: "Frames" }).element();

const docs = () => [
  ...region().querySelectorAll<HTMLIFrameElement>("iframe.e-doc:not([data-closing])"),
];

const docOf = (id: string) => docs().find((d) => d.dataset.id === id);

async function rested(at: Awaited<ReturnType<typeof tab>>, n: number) {
  await expect.poll(() => region().querySelectorAll('[role="group"]').length).toBe(n);
  await rafs(2);
  at.clock.advance(restMs);
  await rafs(n + 6);
  await expect.poll(() => docs().length).toBe(n);
}

const probeAnswer = z.object({
  probe: z.number(),
  id: z.string(),
  me: z.number(),
  axes: z.string(),
});

let probes = 0;

function probe(id: string) {
  const asked = ++probes;
  return new Promise<z.infer<typeof probeAnswer> | null>((done) => {
    const answer = (event: MessageEvent) => {
      const read = probeAnswer.safeParse(event.data);
      if (!read.success || read.data.probe !== asked) return;
      removeEventListener("message", answer);
      done(read.data);
    };
    addEventListener("message", answer);
    setTimeout(() => {
      removeEventListener("message", answer);
      done(null);
    }, 500);
    docOf(id)?.contentWindow?.postMessage({ probe: asked }, "*");
  });
}

async function answerOf(id: string) {
  const last: { answer: z.infer<typeof probeAnswer> | null } = { answer: null };
  await expect
    .poll(async () => {
      last.answer = await probe(id);
      return last.answer;
    })
    .not.toBeNull();
  return last.answer;
}

const axesOf = async (id: string) => (await answerOf(id))?.axes ?? "";

const shownAxesPost = z.object({ shownAxes: z.string(), axes: z.string() });

function watchShownAxes() {
  const latest = new Map<string, string>();
  const keep = (event: MessageEvent) => {
    const read = shownAxesPost.safeParse(event.data);
    if (read.success) latest.set(read.data.shownAxes, read.data.axes);
  };
  addEventListener("message", keep);
  onTestFinished(() => removeEventListener("message", keep));
  return (id: string) => latest.get(id) ?? "";
}

const drawnOf = async (id: string) => (await answerOf(id))?.me ?? -1;

const statesButton = () => page.getByRole("button", { name: "States" });
const statesMenu = () => page.getByRole("menu", { name: "States" });
const addressOf = (name: string) => new URLSearchParams(location.search).get(name);

const frameButton = (id: string) => page.getByRole("button", { name: `States of Frame ${id}` });
const frameMenu = (id: string) => page.getByRole("menu", { name: `States of Frame ${id}` });

async function chooseState(name: string, value: string) {
  await statesButton().click();
  await statesMenu()
    .getByRole("menuitemradio", { name: `${name} ${value}` })
    .click();
  await expect.poll(() => statesMenu().elements()).toHaveLength(0);
}

async function chooseFrameState(id: string, name: string, value: string) {
  await frameButton(id).click();
  await frameMenu(id)
    .getByRole("menuitemradio", { name: `${name} ${value}` })
    .click();
  await expect.poll(() => frameMenu(id).elements()).toHaveLength(0);
}

async function useTheBoardText(id: string, name: string) {
  await frameButton(id).click();
  await expect.poll(() => frameMenu(id).elements()).toHaveLength(1);
  const item = frameMenu(id).getByRole("menuitemradio", { name: `${name} Use the board` });
  const text = item.element().textContent ?? "";

  await frameButton(id).click();
  await expect.poll(() => frameMenu(id).elements()).toHaveLength(0);
  return text;
}

const manyAxes = (theme: string) =>
  theme === "light"
    ? '{"fixture":"many","config":{}}'
    : `{"fixture":"many","config":{"theme":"${theme}"}}`;

const darkEmptyAxes = '{"fixture":"empty","config":{"theme":"dark"}}';

test("SPEC-cases decision 4: a case frame draws the code of its source frame with the fixture and the switches of its case; the source frame keeps its own data; the address gets no value of a case", async () => {
  address("");
  const server = await boot();
  const at = await tab(server);
  await rested(at, 3);

  await expect.poll(() => axesOf("many"), { timeout: 5_000 }).toBe(manyAxes("light"));
  await expect.poll(() => axesOf("dark-empty")).toBe(darkEmptyAxes);
  expect(await axesOf(sourceId)).toBe("{}");
  expect(addressOf("fixture")).toBeNull();
  expect(addressOf("theme")).toBeNull();
  expect(await useTheBoardText("many", "fixture")).toContain("many");
});

test("SPEC-cases decision 4: one pick of dark on the board changes each case frame that does not set theme; a case that sets theme keeps its value; the frame that is not a case follows the board", async () => {
  address("");
  const server = await boot();
  const at = await tab(server);
  await rested(at, 3);
  await expect.poll(() => axesOf("many"), { timeout: 5_000 }).toBe(manyAxes("light"));
  await expect.poll(() => axesOf("dark-empty")).toBe(darkEmptyAxes);
  const darkEmpty = await drawnOf("dark-empty");

  await chooseState("theme", "dark");
  await expect.poll(() => axesOf("many"), { timeout: 5_000 }).toBe(manyAxes("dark"));
  await expect.poll(() => axesOf(sourceId), { timeout: 5_000 }).toBe('{"config":{"theme":"dark"}}');
  expect(await axesOf("dark-empty")).toBe(darkEmptyAxes);
  expect(await drawnOf("dark-empty")).toBe(darkEmpty);
  expect(addressOf("theme")).toBe("dark");
  expect(addressOf("fixture")).toBeNull();

  await chooseState("theme", "light");
  await expect.poll(() => axesOf("many"), { timeout: 5_000 }).toBe(manyAxes("light"));
  expect(await axesOf("dark-empty")).toBe(darkEmptyAxes);
});

test("SPEC-cases decision 4: a pick on one case frame wins over its case and changes only that frame; Use the board gives back the value of the case, not the board value", async () => {
  address("?fixture=empty");
  const server = await boot();
  const at = await tab(server);
  await rested(at, 3);
  await expect.poll(() => axesOf("many"), { timeout: 5_000 }).toBe(manyAxes("light"));
  await expect
    .poll(() => axesOf(sourceId), { timeout: 5_000 })
    .toBe('{"fixture":"empty","config":{}}');
  const [source, darkEmpty] = [await drawnOf(sourceId), await drawnOf("dark-empty")];

  await chooseFrameState("many", "fixture", "initial");
  await expect.poll(() => axesOf("many"), { timeout: 5_000 }).toBe("{}");
  expect(frameButton("many").element().hasAttribute("data-own")).toBe(true);
  expect(addressOf("f.many.fixture")).toBe("initial");
  expect(await drawnOf(sourceId)).toBe(source);
  expect(await drawnOf("dark-empty")).toBe(darkEmpty);
  expect(await axesOf("dark-empty")).toBe(darkEmptyAxes);

  expect(await useTheBoardText("many", "fixture")).toContain("many");
  await chooseFrameState("many", "fixture", "Use the board");
  await expect.poll(() => axesOf("many"), { timeout: 5_000 }).toBe(manyAxes("light"));
  expect(frameButton("many").element().hasAttribute("data-own")).toBe(false);
  expect(addressOf("f.many.fixture")).toBeNull();
  expect(addressOf("fixture")).toBe("empty");
  expect(await drawnOf(sourceId)).toBe(source);
});

const shellsIn = (host: HTMLElement) => host.querySelectorAll('[role="group"]').length;

const viewButton = (name: string) => page.getByRole("button", { name, exact: true });

const boxText = (el: Element | null) => {
  if (!(el instanceof HTMLElement)) return "none";
  const r = el.getBoundingClientRect();
  const { x, y, w, h } = el.dataset;
  return JSON.stringify({ x, y, w, h, at: [r.x, r.y, r.width, r.height] });
};

const boxesOf = (host: HTMLElement) => ({
  source: boxText(host.querySelector(`[role="group"][data-id="${sourceId}"]`)),
  section: boxText(host.querySelector('[data-section="src-cases"]')),
});

const edgesIn = (host: HTMLElement) =>
  [...host.querySelectorAll<HTMLElement>("[data-case-edge]")].map((e) => [
    e.style.left,
    e.style.top,
  ]);

const askedAt = 1_800_000_000_000;

const askOn = operation({
  label: "test.askOnCaseFrame",
  input: z.object({
    n: z.number(),
    frameId: z.string(),
    status: z.enum(["open", "closed"]),
    x: z.number().optional(),
    y: z.number().optional(),
  }),
  depends: {
    rows: requests.controller,
    thread: messages.controller,
    clocks: serverClock.controller,
  },
  run: async ({ rows, thread, clocks }, { input: { n, frameId, status, x, y } }) => {
    clocks.set({ canvas, now: askedAt });
    rows.set({
      canvas,
      id: `r${n}`,
      n,
      page: "page-1",
      stageKey: null,
      stageRev: null,
      frameId,
      version: 1,
      kit: 1,
      x: x ?? 40,
      y: y ?? 50,
      author: "Mai",
      key: `key-${n}`.padEnd(16, "-"),
      status,
      claimedBy: null,
      claimedUntil: null,
      claimedAt: null,
      tries: 0,
      queuedAt: askedAt,
      acceptedBy: null,
      created: askedAt,
      updated: askedAt,
    });
    thread.set({
      canvas,
      id: `m${n}`,
      request: `r${n}`,
      kind: "ask",
      from: "Mai",
      text: `Ask ${n}`,
      html: null,
      options: null,
      option: null,
      before: null,
      after: null,
      beforeKit: null,
      afterKit: null,
      created: askedAt,
    });
  },
});

const sentTo: Array<string | null> = [];

const addOnCase = operation({
  label: "test.addOnCase",
  input: requestContracts["request.add"].input,
  depends: { askOn },
  run: async ({ askOn }, { input }) => {
    sentTo.push(input.frameId);
    const n = 10 + sentTo.length;
    const at = { x: input.x ?? 40, y: input.y ?? 50 };
    await askOn.run({ input: { n, frameId: input.frameId ?? sourceId, status: "open", ...at } });
    return { kind: "added" as const, n };
  },
});

const addOnly = capsule({
  label: "test.queue",
  exports: { viewer: rpc({ "request.add": requestContracts["request.add"] }) },
});

const pinOfMany = () => page.getByRole("button", { name: "Request #1", exact: true });

async function stackedPage(search: string) {
  address(search);
  const server = await boot();
  await server.run(putSection, { input: { w: 1240 } });
  return server;
}

const emptyCase = { name: "empty", fixture: "empty", switches: {} };

const darkCase = { name: "dark", fixture: null, switches: { theme: "dark" } };

async function fourCases(search: string, manyId = "many") {
  address(search);
  const server = await boot(manyId);

  await server.run(put, { input: { id: "empty", x: 1200, shown: emptyCase } });
  await server.run(put, { input: { id: "dark", x: 1600, shown: darkCase } });
  await server.run(putSection, { input: { w: 2040 } });

  return server;
}

test("SPEC-cases decision 6: Stack hides the case frames, shows 2 edges behind the source frame, gives the source frame the values of the first case, and no box moves; Spread shows them again and keeps the values", async () => {
  const server = await stackedPage("");
  const at = await tab(server);
  await rested(at, 3);
  await expect.poll(() => boxesOf(at.host).section).not.toBe("none");
  const before = boxesOf(at.host);
  expect(viewButton("Spread").element().getAttribute("aria-pressed")).toBe("true");

  await viewButton("Stack").click();
  await expect.poll(() => shellsIn(at.host)).toBe(1);
  expect(viewButton("Stack").element().getAttribute("aria-pressed")).toBe("true");
  expect(at.host.querySelector('[data-id="many"]')).toBeNull();
  expect(at.host.querySelector('[data-id="dark-empty"]')).toBeNull();
  expect(edgesIn(at.host)).toEqual([
    ["24px", "24px"],
    ["12px", "12px"],
  ]);
  await expect.element(page.getByText("many · 1 of 2")).toBeVisible();
  await expect.poll(() => axesOf(sourceId), { timeout: 5_000 }).toBe(manyAxes("light"));
  expect(boxesOf(at.host)).toEqual(before);
  expect(addressOf("cases.src")).toBe("stack");
  expect(addressOf("f.src.fixture")).toBe("many");

  await viewButton("Spread").click();
  await expect.poll(() => shellsIn(at.host)).toBe(3);
  expect(edgesIn(at.host)).toEqual([]);
  expect(boxesOf(at.host)).toEqual(before);
  expect(addressOf("cases.src")).toBeNull();
  expect(addressOf("f.src.fixture")).toBe("many");
});

test("SPEC-cases decision 6: a tab that opens cases.<id>=stack shows the stack view; a tab with no such key stays in the spread view and changes no other tab", async () => {
  const server = await stackedPage(`?cases.${sourceId}=stack`);
  const first = await tab(server);
  await expect.poll(() => shellsIn(first.host)).toBe(1);
  expect(edgesIn(first.host)).toHaveLength(2);
  expect(addressOf("cases.src")).toBe("stack");

  address("");
  const second = await tab(server);
  await expect.poll(() => shellsIn(second.host)).toBe(3);
  expect(edgesIn(second.host)).toEqual([]);
  expect(addressOf("cases.src")).toBeNull();
  expect(shellsIn(first.host)).toBe(1);
  expect(edgesIn(first.host)).toHaveLength(2);
});

test("SPEC-cases decision 6: Stack in one tab leaves the case frames of another open tab in the spread view", async () => {
  const server = await stackedPage("");
  const first = await tab(server);
  await rested(first, 3);
  const second = await tab(server);
  await expect.poll(() => shellsIn(second.host)).toBe(3);

  second.host.inert = true;
  await page.elementLocator(first.host).getByRole("button", { name: "Stack", exact: true }).click();
  second.host.inert = false;
  await expect.poll(() => shellsIn(first.host)).toBe(1);
  expect(edgesIn(first.host)).toHaveLength(2);
  await rafs(6);
  expect(shellsIn(second.host)).toBe(3);
  expect(edgesIn(second.host)).toEqual([]);
  expect(second.host.querySelector('[data-id="many"]')).not.toBeNull();
  expect(second.host.querySelector('[data-id="dark-empty"]')).not.toBeNull();
});

const headOf = (host: HTMLElement) =>
  host.querySelector(`[data-case-head="${sourceId}"]`)?.textContent ?? "";

test("SPEC-cases decision 6: the head of a stacked group names the case on the screen and its place, or says that the values are not a case", async () => {
  const many = await tab(await stackedPage(`?fixture=many&cases.${sourceId}=stack`));
  await expect.poll(() => headOf(many.host)).toContain("many · 1 of 2");

  const darkEmpty = await tab(
    await stackedPage(`?fixture=empty&theme=dark&cases.${sourceId}=stack`),
  );
  await expect.poll(() => headOf(darkEmpty.host)).toContain("dark-empty · 2 of 2");

  const spread = await tab(await stackedPage("?fixture=many"));
  await expect.poll(() => headOf(spread.host)).toContain("2 cases");
  expect(headOf(spread.host)).not.toContain("of 2");
});

test("SPEC-cases decision 6: Stack hides the request pins of the case frames that it hides; Spread shows them again", async () => {
  const server = await stackedPage("");
  await server.run(askOn, { input: { n: 1, frameId: "many", status: "open" } });
  const at = await tab(server);
  await rested(at, 3);
  await expect.element(pinOfMany()).toBeVisible();

  await viewButton("Stack").click();
  await expect.poll(() => shellsIn(at.host)).toBe(1);
  await expect.poll(() => pinOfMany().elements()).toHaveLength(0);

  await viewButton("Spread").click();
  await expect.poll(() => shellsIn(at.host)).toBe(3);
  await expect.element(pinOfMany()).toBeVisible();
});

const controlsOfSource = (host: HTMLElement) =>
  page.elementLocator(host).getByRole("button", { name: `Controls of Frame ${sourceId}` });

const casesIn = (host: HTMLElement) =>
  page.elementLocator(host).getByRole("region", { name: "Cases" });

const rowsIn = (host: HTMLElement) =>
  [...(casesIn(host).query()?.querySelectorAll("button") ?? [])].map((row) => ({
    name: row.getAttribute("aria-label"),
    pressed: row.getAttribute("aria-pressed"),
  }));

const pressedIn = (host: HTMLElement) =>
  rowsIn(host).flatMap((row) => (row.pressed === "true" ? [row.name] : []));

const rowOf = (host: HTMLElement, name: string) =>
  casesIn(host).getByRole("button", { name, exact: true });

async function openCases(host: HTMLElement) {
  await expect.poll(() => controlsOfSource(host).elements()).toHaveLength(1);
  await controlsOfSource(host).click();
  await expect.poll(() => rowsIn(host).length).toBeGreaterThan(0);
}

test("SPEC-cases decision 7: in the stack view, Controls of the source frame has the section Cases at the top, with one row for each case and the count of the open requests of its case frame", async () => {
  const server = await fourCases(`?cases.${sourceId}=stack`);
  await server.run(askOn, { input: { n: 1, frameId: "many", status: "open" } });
  await server.run(askOn, { input: { n: 2, frameId: "many", status: "open" } });
  await server.run(askOn, { input: { n: 3, frameId: "dark-empty", status: "closed" } });
  await server.run(askOn, { input: { n: 4, frameId: "dark", status: "open" } });
  const at = await tab(server);
  await rested(at, 1);

  await openCases(at.host);
  await expect
    .poll(() => rowsIn(at.host).map((row) => row.name))
    .toEqual([
      "many, 2 open requests",
      "dark-empty, 0 open requests",
      "empty, 0 open requests",
      "dark, 1 open request",
    ]);
  const body = at.host.querySelector('[aria-label="Controls"] .e-panel-body');
  expect(body?.firstElementChild?.getAttribute("aria-label")).toBe("Cases");
  expect(casesIn(at.host).query()?.textContent).toContain("Cases · 4");
  expect(casesIn(at.host).query()?.textContent).toContain("3 open requests");
});

const rectOf = (el: Element | null) => el?.getBoundingClientRect() ?? new DOMRect();

const middleOf = (r: DOMRect) => r.top + r.height / 2;

test("SPEC-cases decision 7: each row of Cases shows the count of the open requests of its case as a mark beside the name, as the mock shows; a row with no open request shows no mark", async () => {
  const server = await fourCases(`?cases.${sourceId}=stack`);
  await server.run(askOn, { input: { n: 1, frameId: "many", status: "open" } });
  await server.run(askOn, { input: { n: 2, frameId: "many", status: "open" } });
  const at = await tab(server);
  await rested(at, 1);
  await openCases(at.host);

  const many = rowOf(at.host, "many, 2 open requests");
  await expect.element(many.getByText("2", { exact: true })).toBeVisible();
  const name = rectOf(many.getByText("many", { exact: true }).element());
  const count = rectOf(many.getByText("2", { exact: true }).element());
  const values = rectOf(many.getByText("fixture many", { exact: true }).element());
  expect(count.left).toBeGreaterThanOrEqual(name.right);
  expect(count.right).toBeLessThanOrEqual(values.left);
  expect(Math.abs(middleOf(count) - middleOf(name))).toBeLessThan(4);
  expect(Math.abs(middleOf(values) - middleOf(name))).toBeLessThan(4);
  const empty = rowOf(at.host, "empty, 0 open requests");
  expect(empty.getByText("0", { exact: true }).elements()).toHaveLength(0);
});

const reachable = (name: string) => {
  const button = viewButton(name).element();
  const r = button.getBoundingClientRect();
  const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
  const onScreen = x >= 0 && y >= 0 && x <= innerWidth && y <= innerHeight;
  return onScreen && button.contains(document.elementFromPoint(x, y));
};

test("SPEC-cases decision 6: with Controls open, Spread and Stack on the head of the group stay on the screen, nothing covers them, and a click on Spread works", async () => {
  const server = await fourCases(`?cases.${sourceId}=stack`);
  const at = await tab(server);
  await rested(at, 1);
  await openCases(at.host);

  await expect.poll(() => [reachable("Spread"), reachable("Stack")]).toEqual([true, true]);
  await viewButton("Spread").click();
  await expect.poll(() => shellsIn(at.host)).toBe(5);
});

const overlaps = (a: DOMRect, b: DOMRect) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

const headOverLabels = (host: HTMLElement) => {
  const head = rectOf(host.querySelector(`[data-case-head="${sourceId}"]`));
  const labels = [...host.querySelectorAll("[data-label]")].map(rectOf);
  return { labels: labels.length, over: labels.filter((one) => overlaps(head, one)).length };
};

const serverSectionW = 2040;

const putSectionOfServer = operation({
  label: "test.putServerCaseSection",
  depends: { cells: sections.controller },
  run: async ({ cells }) =>
    cells.set({
      canvas,
      page: "page-1",
      key: "src-cases",
      name: groupName,
      x: -40,
      y: -sectionHead,
      w: serverSectionW,
      h: 400,
    }),
});

test("SPEC-cases decision 6: in a section that the server places, the head of a case group does not cover the labels of its frames, in the spread view and in the stack view", async () => {
  const server = await fourCases("");
  await server.run(putSectionOfServer);
  const at = await tab(server);
  await rested(at, 5);
  await expect.poll(() => headOverLabels(at.host)).toEqual({ labels: 5, over: 0 });

  await viewButton("Stack").click();
  await expect.poll(() => shellsIn(at.host)).toBe(1);
  await expect.poll(() => headOverLabels(at.host)).toEqual({ labels: 1, over: 0 });
});

const wheelsToAFarZoom = 15;

const zoomOut = () =>
  region().dispatchEvent(
    new WheelEvent("wheel", {
      clientX: 600,
      clientY: 400,
      deltaY: 100,
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    }),
  );

const shownWidth = (el: Element | null) => {
  const box = rectOf(el);
  if (!el || getComputedStyle(el).overflowX !== "visible") return box.width;
  const right = Math.max(box.right, ...[...el.children].map((one) => rectOf(one).right));
  return right - box.left;
};

const headInSection = (host: HTMLElement) => {
  const source = host.querySelector<HTMLElement>(`[data-id="${sourceId}"]`);
  const zoom = rectOf(source).width / Number(source?.dataset.w ?? 1);
  const head = host.querySelector(`[data-case-head="${sourceId}"]`);
  return {
    zoom,
    height: rectOf(head).height,
    width: shownWidth(head),
    section: serverSectionW * zoom,
  };
};

test("SPEC-cases decision 6: at a far zoom the head of a case group gets smaller with its frames and stays in the box of its section", async () => {
  const server = await fourCases("");
  await server.run(putSectionOfServer);
  const at = await tab(server);
  await rested(at, 5);
  const near = headInSection(at.host);
  expect(near.height).toBeGreaterThan(0);

  Array.from({ length: wheelsToAFarZoom }, zoomOut);
  await expect.poll(() => headInSection(at.host).zoom).toBeLessThan(0.1);
  const far = headInSection(at.host);
  expect(far.height).toBeLessThan(near.height / 2);
  expect(far.width).toBeLessThanOrEqual(far.section);
  expect(headOverLabels(at.host)).toEqual({ labels: 5, over: 0 });
});

test("SPEC-cases decision 7: the header of the section Cases starts at the same left inset as the header Controls of the panel", async () => {
  const server = await fourCases(`?cases.${sourceId}=stack`);
  const at = await tab(server);
  await rested(at, 1);
  await openCases(at.host);

  const panel = at.host.querySelector('[aria-label="Controls"]');
  const controls = rectOf(panel?.querySelector(".e-panel-head h2") ?? null);
  const cases = rectOf(casesIn(at.host).query()?.querySelector("h3") ?? null);
  expect(controls.width).toBeGreaterThan(0);
  expect(cases.width).toBeGreaterThan(0);
  expect(Math.round(cases.left)).toBe(Math.round(controls.left));
});

test("SPEC-cases decision 7: in the spread view, Controls of the source frame has no section Cases", async () => {
  const server = await stackedPage("");
  const at = await tab(server);
  await rested(at, 3);

  expect(controlsOfSource(at.host).elements()).toHaveLength(0);
  await viewButton("Stack").click();
  await openCases(at.host);
  await controlsOfSource(at.host).click();
  await expect.poll(() => casesIn(at.host).elements()).toHaveLength(0);
  await viewButton("Spread").click();
  await expect.poll(() => shellsIn(at.host)).toBe(3);
  expect(controlsOfSource(at.host).elements()).toHaveLength(0);
  expect(casesIn(at.host).elements()).toHaveLength(0);
});

test("SPEC-cases decision 7: a click on a row gives the source frame the fixture and the switches of that case, and marks that row only", async () => {
  const server = await fourCases(`?cases.${sourceId}=stack`);
  const at = await tab(server);
  await rested(at, 1);
  await openCases(at.host);

  await rowOf(at.host, "many, 0 open requests").click();
  await expect.poll(() => axesOf(sourceId), { timeout: 5_000 }).toBe(manyAxes("light"));
  expect(pressedIn(at.host)).toEqual(["many, 0 open requests"]);
  await expect.poll(() => headOf(at.host)).toContain("many · 1 of 4");
  expect(addressOf("f.src.fixture")).toBe("many");

  await rowOf(at.host, "dark-empty, 0 open requests").click();
  await expect.poll(() => axesOf(sourceId), { timeout: 5_000 }).toBe(darkEmptyAxes);
  expect(pressedIn(at.host)).toEqual(["dark-empty, 0 open requests"]);
  await expect.poll(() => headOf(at.host)).toContain("dark-empty · 2 of 4");
  expect(addressOf("f.src.theme")).toBe("dark");

  await rowOf(at.host, "dark, 0 open requests").click();
  await expect.poll(() => pressedIn(at.host)).toEqual(["dark, 0 open requests"]);
  await expect.poll(() => headOf(at.host)).toContain("dark · 4 of 4");
  expect(addressOf("f.src.fixture")).toBeNull();

  await rowOf(at.host, "many, 0 open requests").click();
  await expect.poll(() => axesOf(sourceId), { timeout: 5_000 }).toBe(manyAxes("light"));
  expect(pressedIn(at.host)).toEqual(["many, 0 open requests"]);
  expect(addressOf("f.src.theme")).toBeNull();
});

test("SPEC-cases decision 7: values on the screen that no case has mark no row", async () => {
  const server = await stackedPage(`?f.${sourceId}.fixture=empty&cases.${sourceId}=stack`);
  const at = await tab(server);
  await rested(at, 1);
  await openCases(at.host);

  expect(rowsIn(at.host)).toHaveLength(2);
  expect(pressedIn(at.host)).toEqual([]);
  expect(headOf(at.host)).toContain("not a case · 2 cases");

  await rowOf(at.host, "many, 0 open requests").click();
  await expect.poll(() => pressedIn(at.host)).toEqual(["many, 0 open requests"]);
  await chooseFrameState(sourceId, "fixture", "empty");
  await expect
    .poll(() => axesOf(sourceId), { timeout: 5_000 })
    .toBe('{"fixture":"empty","config":{}}');
  await expect.poll(() => pressedIn(at.host)).toEqual([]);
  expect(rowsIn(at.host)).toHaveLength(2);
  expect(headOf(at.host)).toContain("not a case · 2 cases");
});

test("SPEC-cases decision 7: with the fixture many on the board, a click on the row dark marks the row dark, not the row many whose values are only a part of the values on the screen", async () => {
  const server = await fourCases(`?fixture=many&cases.${sourceId}=stack`);
  const at = await tab(server);
  await rested(at, 1);
  await openCases(at.host);

  await expect.poll(() => pressedIn(at.host)).toEqual(["many, 0 open requests"]);
  await rowOf(at.host, "dark, 0 open requests").click();
  await expect.poll(() => axesOf(sourceId), { timeout: 5_000 }).toBe(manyAxes("dark"));
  await expect.poll(() => pressedIn(at.host)).toEqual(["dark, 0 open requests"]);
  expect(headOf(at.host)).toContain("dark · 4 of 4");
});

test("SPEC-cases decision 7: a click on a row in one tab leaves the values and the head of another open tab", async () => {
  const server = await stackedPage(`?cases.${sourceId}=stack`);
  const first = await tab(server);
  await expect.poll(() => shellsIn(first.host)).toBe(1);
  const second = await tab(server);
  await expect.poll(() => shellsIn(second.host)).toBe(1);

  second.host.inert = true;
  await openCases(first.host);
  await rowOf(first.host, "dark-empty, 0 open requests").click();
  second.host.inert = false;
  await expect.poll(() => headOf(first.host)).toContain("dark-empty · 2 of 2");
  await rafs(6);
  expect(headOf(second.host)).toContain("many · 1 of 2");
  expect(casesIn(second.host).elements()).toHaveLength(0);
});

async function checkedIn(id: string) {
  await frameButton(id).click();
  await expect.poll(() => frameMenu(id).elements()).toHaveLength(1);
  const items = frameMenu(id).getByRole("menuitemradio").elements();
  const checked = items.flatMap((item) =>
    item.getAttribute("aria-checked") === "true" ? [item.getAttribute("aria-label")] : [],
  );

  await frameButton(id).click();
  await expect.poll(() => frameMenu(id).elements()).toHaveLength(0);
  return checked;
}

test("SPEC-cases decision 4: the States menu of a case frame marks Use the board only when the tab has no pick of its own, also a pick of the value of its case", async () => {
  address("");
  const server = await boot();
  const at = await tab(server);
  await rested(at, 3);
  await expect.poll(() => axesOf("many"), { timeout: 5_000 }).toBe(manyAxes("light"));

  const beforeAnyPick = await checkedIn("many");
  expect(beforeAnyPick).toContain("fixture Use the board");
  expect(beforeAnyPick).not.toContain("fixture many");

  await chooseFrameState("many", "fixture", "many");
  await expect.poll(() => addressOf("f.many.fixture")).toBe("many");
  const afterThePickOfItsCase = await checkedIn("many");
  expect(afterThePickOfItsCase).toContain("fixture many");
  expect(afterThePickOfItsCase).not.toContain("fixture Use the board");

  await chooseFrameState("many", "fixture", "Use the board");
  await expect.poll(() => addressOf("f.many.fixture")).toBeNull();
  const afterUseTheBoard = await checkedIn("many");
  expect(afterUseTheBoard).toContain("fixture Use the board");
  expect(afterUseTheBoard).not.toContain("fixture many");
});

const drawnPost = z.object({ drawn: z.string(), me: z.number(), axes: z.string() });

test("SPEC-cases decision 4: each draw of a case frame, also its first draw, has the fixture and the switches of its case, and never the data of its source frame", async () => {
  address("");
  const draws: Array<z.infer<typeof drawnPost>> = [];
  const keep = (event: MessageEvent) => {
    const read = drawnPost.safeParse(event.data);
    if (read.success) draws.push(read.data);
  };
  addEventListener("message", keep);
  onTestFinished(() => removeEventListener("message", keep));
  const server = await boot();
  const at = await tab(server);
  await rested(at, 3);
  await expect.poll(() => axesOf("many"), { timeout: 5_000 }).toBe(manyAxes("light"));
  await expect.poll(() => axesOf("dark-empty")).toBe(darkEmptyAxes);
  await expect.poll(() => axesOf(sourceId)).toBe("{}");

  const axesFor = (id: string) => draws.flatMap((one) => (one.drawn === id ? [one.axes] : []));
  expect(axesFor(sourceId)).not.toHaveLength(0);
  expect(axesFor("many")).not.toHaveLength(0);
  expect(axesFor("dark-empty")).not.toHaveLength(0);
  expect(new Set(axesFor("many"))).toEqual(new Set([manyAxes("light")]));
  expect(new Set(axesFor("dark-empty"))).toEqual(new Set([darkEmptyAxes]));
});

const sourceShell = () =>
  page
    .getByRole("region", { name: "Frames" })
    .getByRole("group", { name: "Frame src", exact: true });

const requestBox = () => page.getByRole("textbox", { name: "Request" });
const notACase = "These values are not a case. Keep them as a case to comment on that case.";
const spotOnSource = { x: 80, y: 50 };

async function askOnSource() {
  await page.getByRole("button", { name: "Request", exact: true }).click();
  await sourceShell().click({ position: spotOnSource });
  await expect.element(requestBox()).toBeVisible();

  const shell = sourceShell().element().getBoundingClientRect();
  const scale = 320 / shell.width;
  return { x: spotOnSource.x * scale, y: spotOnSource.y * scale };
}

function placeOf(at: Awaited<ReturnType<typeof tab>>) {
  const d = at.scope.controller(drafts).get();
  if (d === null) throw new Error("no draft");
  return d.place;
}

test("SPEC-cases decision 8: in the stack view, a new request on the source frame with the case many on the screen goes on the case frame many at the same point", async () => {
  const server = await fourCases(`?cases.${sourceId}=stack`);
  const at = await tab(server);
  await rested(at, 1);
  await openCases(at.host);
  await rowOf(at.host, "many, 0 open requests").click();
  await expect.poll(() => axesOf(sourceId), { timeout: 5_000 }).toBe(manyAxes("light"));

  const spot = await askOnSource();
  const place = placeOf(at);
  expect(place.frameId).toBe("many");
  expect(place.frameName).toBe("Frame many");
  expect(place.version).toBe(1);
  expect(Math.abs(place.x - spot.x)).toBeLessThan(2);
  expect(Math.abs(place.y - spot.y)).toBeLessThan(2);
  const form = requestBox().element().closest(".e-pop")?.textContent ?? "";
  expect(form).toContain("Frame many");
  expect(form).not.toContain(notACase);
});

test("SPEC-cases decision 8: in the stack view, a new request with values that are no case stays on the source frame and the form says so", async () => {
  const server = await stackedPage(`?f.${sourceId}.fixture=empty&cases.${sourceId}=stack`);
  const at = await tab(server);
  await rested(at, 1);
  await expect.poll(() => headOf(at.host)).toContain("not a case · 2 cases");

  const spot = await askOnSource();
  const place = placeOf(at);
  expect(place.frameId).toBe(sourceId);
  expect(Math.abs(place.x - spot.x)).toBeLessThan(2);
  expect(Math.abs(place.y - spot.y)).toBeLessThan(2);
  await expect.element(page.getByText(notACase)).toBeVisible();
});

test("SPEC-cases decision 8: while a request textbox is open, a click on a row or on Spread changes no value and no view", async () => {
  const server = await fourCases(`?cases.${sourceId}=stack`);
  const at = await tab(server);
  await rested(at, 1);
  await openCases(at.host);
  await rowOf(at.host, "many, 0 open requests").click();
  await expect.poll(() => pressedIn(at.host)).toEqual(["many, 0 open requests"]);

  await askOnSource();
  await userEvent.type(requestBox(), "Make it bigger");
  await rowOf(at.host, "dark-empty, 0 open requests").click();
  const spread = viewButton("Spread").element();
  if (!(spread instanceof HTMLElement)) throw new Error("the group head has no Spread button");
  spread.click();
  await rafs(6);

  await expect.element(requestBox()).toBeVisible();
  expect(pressedIn(at.host)).toEqual(["many, 0 open requests"]);
  expect(addressOf("f.src.fixture")).toBe("many");
  expect(addressOf("f.src.theme")).toBeNull();
  expect(addressOf(`cases.${sourceId}`)).toBe("stack");
  expect(shellsIn(at.host)).toBe(1);
  expect(await axesOf(sourceId)).toBe(manyAxes("light"));
  expect(placeOf(at).frameId).toBe("many");
});

const sendButton = () =>
  page.getByRole("form", { name: "New request" }).getByRole("button", { name: "Send" });

const manyFrameId = "ca5e00000001";

test("SPEC-cases decision 7: in the stack view with many on the screen, a sent request adds 1 to the count of the row many", async () => {
  localStorage.setItem(nameKey, "Mai");
  onTestFinished(() => localStorage.removeItem(nameKey));
  const server = await fourCases(`?cases.${sourceId}=stack`, manyFrameId);
  await server.run(askOn, { input: { n: 1, frameId: manyFrameId, status: "open" } });
  const at = await tab(server);
  await rested(at, 1);
  await openCases(at.host);
  await rowOf(at.host, "many, 1 open request").click();
  await expect.poll(() => pressedIn(at.host)).toEqual(["many, 1 open request"]);

  await askOnSource();
  await userEvent.type(requestBox(), "Make it bigger");
  await sendButton().click();

  await expect.poll(() => at.scope.controller(drafts).get()).toBeNull();
  expect(sentTo).toEqual([manyFrameId]);
  await expect
    .poll(() => rowsIn(at.host).map((row) => row.name))
    .toEqual([
      "many, 2 open requests",
      "dark-empty, 0 open requests",
      "empty, 0 open requests",
      "dark, 0 open requests",
    ]);
  expect(pressedIn(at.host)).toEqual(["many, 2 open requests"]);
});

const pinAt = (n: number) => {
  const pin = page.getByRole("button", { name: `Request #${n}`, exact: true }).query();
  if (pin === null) return null;
  const box = pin.getBoundingClientRect();
  return { x: box.left, y: box.top };
};

const shellRect = (id: string) =>
  page
    .getByRole("region", { name: "Frames" })
    .getByRole("group", { name: `Frame ${id}`, exact: true })
    .element()
    .getBoundingClientRect();

test("SPEC-cases decision 8: a request sent in the stack view with many on the screen shows on the case frame many in the spread view, at the same point, and not on the source frame", async () => {
  localStorage.setItem(nameKey, "Mai");
  onTestFinished(() => localStorage.removeItem(nameKey));
  const server = await fourCases(`?cases.${sourceId}=stack`, manyFrameId);
  await server.run(askOn, { input: { n: 1, frameId: manyFrameId, status: "open" } });
  const at = await tab(server);
  await rested(at, 1);
  await openCases(at.host);
  await rowOf(at.host, "many, 1 open request").click();
  await expect.poll(() => pressedIn(at.host)).toEqual(["many, 1 open request"]);

  const spot = await askOnSource();
  await userEvent.type(requestBox(), "Make it bigger");
  await sendButton().click();
  await expect.poll(() => at.scope.controller(drafts).get()).toBeNull();
  expect(sentTo).toEqual([manyFrameId]);

  await viewButton("Spread").click();
  await expect.poll(() => shellsIn(at.host)).toBe(5);
  await expect
    .element(page.getByRole("button", { name: "Request #11", exact: true }))
    .toBeVisible();
  await expect.poll(() => pinAt(1)).not.toBeNull();
  const sent = pinAt(11);
  const seeded = pinAt(1);
  if (sent === null || seeded === null) throw new Error("a pin is gone");
  const many = shellRect(manyFrameId);
  const source = shellRect(sourceId);
  const scale = many.width / 320;
  expect(Math.abs(sent.x - seeded.x - (spot.x - 40) * scale)).toBeLessThan(2);
  expect(Math.abs(sent.y - seeded.y - (spot.y - 50) * scale)).toBeLessThan(2);
  expect(sent.x).toBeGreaterThanOrEqual(many.left);
  expect(sent.x).toBeLessThan(many.right);
  expect(sent.x >= source.left && sent.x < source.right).toBe(false);
});

const placeOnMany = {
  page: "page-1",
  frameId: "many",
  frameName: "Frame many",
  version: 1,
  kit: null,
  x: 30,
  y: 40,
  box: { x: 400, y: 0, w: 320, h: 200 },
};

test("SPEC-cases decision 8: while a request textbox is open on a frame out of the stack view, a pick of a board value or of a frame value changes no value; when the textbox ends, the same picks change them", async () => {
  address("");
  const server = await boot();
  const scope = await createScope({
    capsules: [
      exits({ store: localStorage }),
      memory.client({ peer: server }),
      frames.board({ read: memory.client }),
    ],
    presets: [preset(requestMode, true)],
  }).ready;
  onTestFinished(async () => {
    await scope.close();
  });
  scope.run(pickPlace, { input: { canvas, place: placeOnMany } });
  expect(scope.controller(drafts).get()?.stack).toBeNull();

  scope.run(pickBoard, { input: { name: "theme", value: "dark" } });
  expect(scope.controller(switchPicks).get()).toBeNull();
  scope.run(pickFrame, { input: { id: "dark-empty", name: "theme", value: "light" } });
  expect(scope.controller(switchPicks).get()).toBeNull();

  scope.controller(drafts).set(null);
  scope.run(pickBoard, { input: { name: "theme", value: "dark" } });
  scope.run(pickFrame, { input: { id: "dark-empty", name: "theme", value: "light" } });
  expect(scope.controller(switchPicks).get()).toMatchObject({
    board: { theme: "dark" },
    frames: { "dark-empty": { theme: "light" } },
  });
});

test("SPEC-cases decision 6: a stack view from the address with no own pick shows the first case, as a click on Stack does", async () => {
  const shownAxes = watchShownAxes();
  const server = await fourCases(`?cases.${sourceId}=stack`);
  const at = await tab(server);
  await rested(at, 1);

  await expect.poll(() => headOf(at.host)).toContain("many · 1 of 4");
  await expect.poll(() => shownAxes(sourceId), { timeout: 5_000 }).toBe(manyAxes("light"));
  expect(addressOf("f.src.fixture")).toBe("many");
  expect(addressOf(`cases.${sourceId}`)).toBe("stack");
});

test("SPEC-cases decision 6: a stack address with a board value that is no case and no values of the source frame shows the first case", async () => {
  const shownAxes = watchShownAxes();
  const server = await fourCases(`?theme=light&cases.${sourceId}=stack`);
  const at = await tab(server);
  await rested(at, 1);

  await expect.poll(() => headOf(at.host)).toContain("many · 1 of 4");
  await expect.poll(() => shownAxes(sourceId), { timeout: 5_000 }).toBe(manyAxes("light"));
  expect(addressOf("f.src.fixture")).toBe("many");
  expect(addressOf("theme")).toBe("light");
});

test("SPEC-cases decision 6: a stack address with values of the source frame keeps them, and gets no first case", async () => {
  const shownAxes = watchShownAxes();
  const server = await fourCases(`?f.src.fixture=empty&f.src.theme=dark&cases.${sourceId}=stack`);
  const at = await tab(server);
  await rested(at, 1);

  await expect.poll(() => headOf(at.host)).toContain("dark-empty · 2 of 4");
  await expect.poll(() => shownAxes(sourceId), { timeout: 5_000 }).toBe(darkEmptyAxes);
  expect(addressOf("f.src.fixture")).toBe("empty");
});
