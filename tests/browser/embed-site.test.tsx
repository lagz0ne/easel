import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { expect, onTestFinished, test } from "vite-plus/test";

import { Frame } from "@/embed/frame";
import { EaselSite } from "@/embed/site";
import { framesLine, menuJump, paintedEvent, readZoom, siteHistory } from "@/embed/site-canvas";
import { siteSections, sitePagesLoad } from "@/embed/site-pages";
import type { SitePage } from "@/embed/site-pages";
import { frameHtml, snapSave, snapStart, snapTake, snapsEvent } from "@/embed/site-snap";
import { verdictHot } from "@/embed/verdict";

function Home() {
  return <p>the home page</p>;
}

function Button() {
  return <p>the button page</p>;
}

function Throws(): never {
  throw new Error("the page broke");
}

function Row() {
  return (
    <div style={{ display: "flex", gap: 16 }}>
      {["a", "b", "c"].map((name) => (
        <Frame
          key={name}
          route={`data:text/html,<p>${name}</p>`}
          case={name}
          width={200}
          height={120}
          title={name}
        />
      ))}
    </div>
  );
}

const pages: SitePage[] = [
  {
    path: "",
    file: "design/pages/index.tsx",
    load: async () => ({ default: Home, meta: { title: "Start" } }),
  },
  {
    path: "atoms",
    file: "design/pages/atoms/index.tsx",
    load: async () => ({ default: Home, meta: { title: "Atoms", order: 2 } }),
  },
  {
    path: "atoms/button",
    file: "design/pages/atoms/button.tsx",
    load: async () => ({ default: Button }),
  },
  {
    path: "atoms/broken",
    file: "design/pages/atoms/broken.tsx",
    load: () => Promise.reject(new Error("no such module")),
  },
  {
    path: "atoms/throws",
    file: "design/pages/atoms/throws.tsx",
    load: async () => ({ default: Throws }),
  },
  { path: "frames/row", file: "design/pages/frames/row.tsx", load: async () => ({ default: Row }) },
  {
    path: "look",
    file: "design/pages/look.tsx",
    load: async () => ({ default: Home, meta: { order: 1 } }),
  },
  { path: "plain", file: "design/pages/plain.tsx", load: async () => ({ meta: {} }) },
];

async function shown(current: string, hot?: unknown) {
  const pushed: string[] = [];
  const replaced: string[] = [];
  const history = {
    pushState: (_: unknown, __: string, url?: string | URL | null) => pushed.push(String(url)),
    replaceState: (_: unknown, __: string, url?: string | URL | null) => replaced.push(String(url)),
  };
  const scope = await createScope({
    tags: [siteHistory(() => history), verdictHot(() => hot)],
    capsules: [exits({ store: localStorage })],
  }).ready;
  onTestFinished(() => void scope.close());
  const loaded = await scope.run(sitePagesLoad, { input: pages });
  const sections = scope.run(siteSections, { input: loaded });

  const box = document.body.appendChild(document.createElement("div"));
  const root = createRoot(box);
  flushSync(() =>
    root.render(<EaselSite pages={loaded} sections={sections} current={current} scope={scope} />),
  );
  onTestFinished(() => {
    root.unmount();
    box.remove();
  });

  const canvas = box.querySelector<HTMLElement>("[data-easel-canvas]");
  if (canvas === null) throw new Error("no canvas");
  await expect
    .poll(() =>
      [...box.querySelectorAll("[data-easel-page]")].map((one) =>
        one.getAttribute("data-easel-page"),
      ),
    )
    .toEqual(Array.from({ length: pages.length }, () => "done"));
  return { box, canvas, scope, pushed, replaced };
}

const menuOf = (box: HTMLElement) =>
  [...box.querySelectorAll("nav a")].map(
    (link) => `${link.getAttribute("href")} ${link.textContent}`,
  );

const currentOf = (box: HTMLElement) =>
  box.querySelector('nav a[aria-current="page"]')?.getAttribute("href");

const boardOf = (box: HTMLElement, path: string) => {
  const board = box.querySelector<HTMLElement>(`[data-easel-board="${path}"]`);
  if (board === null) throw new Error(`no board ${path}`);
  return board;
};

const atRest = (canvas: HTMLElement) =>
  expect.poll(() => canvas.dataset.easelMoving, { timeout: 15_000 }).toBeUndefined();

const zoomOf = (canvas: HTMLElement) => Number(canvas.dataset.easelZoom);

const framesOf = (box: HTMLElement) => [
  ...boardOf(box, "frames/row").querySelectorAll<HTMLIFrameElement>("iframe[data-easel-src]"),
];

type Sent = [string, unknown];

function fakeHot() {
  const sent: Sent[] = [];
  const takers = new Map<string, (body: unknown) => void>();
  const hot = {
    send(event: string, body: unknown) {
      sent.push([event, body]);
    },
    on(event: string, take: (body: unknown) => void) {
      takers.set(event, take);
    },
  };
  const tell = (event: string, body: unknown) => takers.get(event)?.(body);
  return { hot, sent, tell };
}

const snapOf = (name: string) => ({
  src: `data:text/html,<p>${name}</p>?easel-case=${name}`,
  url: `data:text/html,<p>snapshot ${name}</p>`,
  urls: [`/${name}.js`],
});

function snapsHeld(snaps: unknown) {
  const held = document.head.appendChild(document.createElement("script"));
  held.type = "application/json";
  held.dataset.easelSnaps = "";
  held.textContent = JSON.stringify(snaps);
  onTestFinished(() => held.remove());
}

const stateOf = (frame: HTMLIFrameElement) => {
  const cover =
    frame.parentElement?.querySelector<HTMLIFrameElement>("iframe[data-easel-snap]") ?? null;
  return {
    live: frame.dataset.easelLive !== undefined,
    wanted: frame.dataset.easelWanted !== undefined,
    painted: frame.dataset.easelPainted !== undefined,
    src: frame.getAttribute("src"),
    taps: getComputedStyle(frame).pointerEvents,
    cover:
      cover === null
        ? null
        : {
            src: cover.getAttribute("src"),
            sandbox: cover.sandbox.value,
            shown: cover.style.opacity,
          },
  };
};

async function snapRow(snaps: unknown) {
  snapsHeld(snaps);
  const { hot } = fakeHot();
  const { box, canvas } = await shown("frames/row", hot);
  await atRest(canvas);

  const [a, b, c] = framesOf(box);
  if (a === undefined || b === undefined || c === undefined) throw new Error("no row");
  return { canvas, a, b, c };
}

test("the menu shows the folders and pages in their order, then by name, with the title of meta or the file name", async () => {
  const { box } = await shown("atoms/button");

  expect(menuOf(box)).toEqual([
    "/easel Start",
    "/easel/look look",
    "/easel/atoms Atoms",
    "/easel/atoms/broken broken",
    "/easel/atoms/button button",
    "/easel/atoms/throws throws",
    "/easel/frames/row row",
    "/easel/plain plain",
  ]);
  expect(currentOf(box)).toBe("/easel/atoms/button");
});

test("the site is one canvas: each top folder is a section, each page a board in the order of the menu, and each page shows", async () => {
  const { box } = await shown("");

  const sections = [...box.querySelectorAll<HTMLElement>("[data-easel-section]")];
  expect(sections.map((one) => one.getAttribute("aria-label"))).toEqual([
    "pages",
    "atoms",
    "frames",
    "pages",
  ]);
  expect(
    sections.map((one) =>
      [...one.querySelectorAll<HTMLElement>("[data-easel-board]")].map(
        (board) => board.dataset.easelBoard,
      ),
    ),
  ).toEqual([
    ["", "look"],
    ["atoms", "atoms/broken", "atoms/button", "atoms/throws"],
    ["frames/row"],
    ["plain"],
  ]);
  expect(boardOf(box, "atoms/button").textContent).toContain("the button page");
  expect(boardOf(box, "atoms/button").getAttribute("aria-label")).toBe("atoms / button");
});

test("a page that does not load, that throws, or that exports no component gives one finding on its board, and the other boards show", async () => {
  const { box } = await shown("");

  const pageOf = (path: string) =>
    boardOf(box, path).querySelector("[data-easel-page]")?.textContent;
  expect(pageOf("atoms/broken")).toBe("design/pages/atoms/broken.tsx easel/page no such module");
  expect(pageOf("atoms/throws")).toBe("design/pages/atoms/throws.tsx easel/page the page broke");
  expect(pageOf("plain")).toBe(
    "design/pages/plain.tsx easel/page the default export is not a component",
  );
  expect(pageOf("look")).toBe("the home page");
});

test("a path with no page says so, keeps the menu, and shows the first board", async () => {
  const { box, canvas } = await shown("none");

  expect(box.querySelector("[data-easel-missing]")?.textContent).toBe(
    "No page at /easel/none. Add design/pages/none.tsx.",
  );
  expect(menuOf(box)).toHaveLength(8);
  expect(currentOf(box)).toBe("/easel");
  await atRest(canvas);
  expect(
    boardOf(box, "").getBoundingClientRect().left - canvas.getBoundingClientRect().left,
  ).toBeCloseTo(24, 0);
});

test("a tap on the menu moves the camera to the board of its page at 30% or more, with no page load, and the menu shows it at once", async () => {
  const { box, canvas, pushed } = await shown("");
  await atRest(canvas);
  const link = box.querySelector<HTMLElement>('nav a[href="/easel/atoms/button"]');
  link?.addEventListener("click", (event) => event.preventDefault(), { once: true });
  link?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: true }));
  expect(pushed).toEqual([]);

  link?.click();

  expect(currentOf(box)).toBe("/easel/atoms/button");
  expect(pushed).toEqual(["/easel/atoms/button"]);
  expect(box.querySelector('[data-slot="breadcrumb-page"]')?.textContent).toBe("atoms / button");
  const view = canvas.getBoundingClientRect();
  const board = boardOf(box, "atoms/button").getBoundingClientRect();
  expect(board.left - view.left).toBeCloseTo(24, 0);
  expect(board.top - view.top).toBeCloseTo(24, 0);
  expect(zoomOf(canvas)).toBeGreaterThanOrEqual(readZoom);
  await atRest(canvas);
  expect(currentOf(box)).toBe("/easel/atoms/button");
  expect(box.isConnected).toBe(true);
});

test("Back moves the camera to the page of the address, and an address with no board moves nothing", async () => {
  const { box, canvas, pushed, scope } = await shown("");
  await atRest(canvas);

  window.dispatchEvent(new PopStateEvent("popstate", { state: { path: "look" } }));

  expect(currentOf(box)).toBe("/easel/look");
  expect(
    boardOf(box, "look").getBoundingClientRect().left - canvas.getBoundingClientRect().left,
  ).toBeCloseTo(24, 0);
  window.dispatchEvent(new PopStateEvent("popstate", { state: { path: "gone" } }));
  expect(currentOf(box)).toBe("/easel/look");
  expect(scope.run(menuJump, { input: { canvas, href: "/easel/gone", plain: true } })).toEqual({
    kind: "no board",
  });
  expect(pushed).toEqual([]);
});

test("at rest, the menu and the address show the page at the centre of the view; during the move they wait", async () => {
  const { box, canvas, replaced } = await shown("");
  await atRest(canvas);
  const view = canvas.getBoundingClientRect();
  const board = boardOf(box, "plain").getBoundingClientRect();

  canvas.dispatchEvent(
    new WheelEvent("wheel", {
      deltaX: board.left + board.width / 2 - (view.left + view.width / 2),
      deltaY: board.top + board.height / 2 - (view.top + view.height / 2),
      cancelable: true,
    }),
  );

  expect(canvas.dataset.easelMoving).toBe("");
  expect(currentOf(box)).toBe("/easel");
  await atRest(canvas);
  expect(currentOf(box)).toBe("/easel/plain");
  expect(replaced).toEqual(["/easel/plain"]);
});

test("frames go live only at rest, in view, the centre first and one at a time; the shell stays on top until the document paints", async () => {
  const { box, canvas, scope } = await shown("frames/row");
  const order: string[] = [];
  const watch = new MutationObserver((changes) => {
    for (const change of changes) {
      if (
        change.target instanceof HTMLIFrameElement &&
        change.target.dataset.easelLive !== undefined
      ) {
        order.push(change.target.title);
      }
    }
  });
  watch.observe(canvas, { attributes: true, attributeFilter: ["data-easel-live"], subtree: true });
  onTestFinished(() => watch.disconnect());

  expect(framesOf(box).filter((frame) => frame.dataset.easelLive !== undefined)).toEqual([]);
  expect(scope.run(framesLine, { input: canvas })).toEqual({
    kind: "moving",
    started: 0,
    stopped: 0,
  });
  await atRest(canvas);
  await expect.poll(() => order.length).toBeGreaterThan(0);
  const live = framesOf(box).filter(
    (frame) => frame.dataset.easelLive !== undefined && frame.dataset.easelPainted === undefined,
  );
  expect(live.length).toBeLessThanOrEqual(1);
  expect(order[0]).toBe("b");
  await expect
    .poll(() => framesOf(box).map((frame) => frame.dataset.easelPainted !== undefined))
    .toEqual([true, true, true]);
  expect(new Set(order)).toEqual(new Set(["a", "b", "c"]));
  expect(framesOf(box).every((frame) => getComputedStyle(frame).opacity === "1")).toBe(true);
});

test("a shell is on top of a document that has not painted", async () => {
  const { box } = await shown("");
  const [frame] = framesOf(box);

  expect(frame?.dataset.easelLive).toBeUndefined();
  expect(frame === undefined ? "" : getComputedStyle(frame).opacity).toBe("0");
  expect(frame?.parentElement?.getAttribute("data-slot")).toBe("frame-shell");
});

test("under 30% no frame goes live, and a far frame stops at rest", async () => {
  const { box, canvas } = await shown("frames/row");
  await atRest(canvas);
  await expect
    .poll(() => framesOf(box).map((frame) => frame.dataset.easelPainted !== undefined))
    .toEqual([true, true, true]);

  canvas.dispatchEvent(new WheelEvent("wheel", { deltaX: 20_000, cancelable: true }));
  await atRest(canvas);

  expect(
    framesOf(box).map((frame) => [frame.dataset.easelLive, frame.getAttribute("src")]),
  ).toEqual([
    [undefined, "about:blank"],
    [undefined, "about:blank"],
    [undefined, "about:blank"],
  ]);
  canvas.dispatchEvent(new WheelEvent("wheel", { deltaX: -20_000, cancelable: true }));
  canvas.dispatchEvent(new WheelEvent("wheel", { deltaY: 300, ctrlKey: true, cancelable: true }));
  await atRest(canvas);
  expect(zoomOf(canvas)).toBeLessThan(readZoom);
  expect(framesOf(box).filter((frame) => frame.dataset.easelLive !== undefined)).toEqual([]);
});

test("a drag pans, two fingers pinch, Ctrl and scroll zoom, and the buttons zoom and fit the page", async () => {
  const { box, canvas } = await shown("look");
  await atRest(canvas);
  const world = canvas.firstElementChild;
  if (!(world instanceof HTMLElement)) throw new Error("no world");
  const place = () => world.getBoundingClientRect();
  const pointer = (type: string, pointerId: number, clientX: number, clientY: number) =>
    canvas.dispatchEvent(new PointerEvent(type, { pointerId, clientX, clientY, bubbles: true }));

  pointer("pointermove", 9, 10, 10);
  const before = place();
  pointer("pointerdown", 1, 100, 100);
  pointer("pointermove", 1, 150, 130);
  expect(place().left - before.left).toBeCloseTo(50, 0);
  expect(place().top - before.top).toBeCloseTo(30, 0);
  const zoom = zoomOf(canvas);
  pointer("pointerdown", 2, 200, 130);
  pointer("pointermove", 2, 250, 130);
  expect(zoomOf(canvas)).toBeCloseTo(Math.min(2, zoom * 2), 2);
  pointer("pointerup", 2, 250, 130);
  pointer("pointerup", 1, 150, 130);

  const pinched = zoomOf(canvas);
  canvas.dispatchEvent(new WheelEvent("wheel", { deltaY: -50, ctrlKey: true, cancelable: true }));
  expect(zoomOf(canvas)).toBeCloseTo(Math.min(2, pinched * Math.exp(0.5)), 2);

  const zoomed = zoomOf(canvas);
  box.querySelector<HTMLElement>('[data-easel-zoom-step="out"]')?.click();
  expect(zoomOf(canvas)).toBeCloseTo(zoomed / 1.25, 2);
  box.querySelector<HTMLElement>('[data-easel-zoom-step="in"]')?.click();
  expect(zoomOf(canvas)).toBeCloseTo(zoomed, 2);
  expect(box.querySelector("[data-easel-zoom-label]")?.textContent).toBe(
    `${String(Math.round(zoomed * 100))}%`,
  );
  await atRest(canvas);
  box.querySelector<HTMLElement>('[data-easel-zoom-step="fit"]')?.click();
  expect(
    boardOf(box, currentOf(box)?.replace(/^\/easel\/?/, "") ?? "").getBoundingClientRect().left -
      canvas.getBoundingClientRect().left,
  ).toBeCloseTo(24, 0);
});

test("in a review build a frame with a snapshot shows it and starts no app; a tap on a frame with no snapshot, or while the canvas moves, starts nothing", async () => {
  const { canvas, a, b, c } = await snapRow([snapOf("a"), snapOf("c")]);
  await expect.poll(() => stateOf(b).painted, { timeout: 15_000 }).toBe(true);
  await expect.poll(() => stateOf(a).cover?.shown, { timeout: 15_000 }).toBe("1");

  expect(a.dataset.easelSnapped).toBe("");
  expect(stateOf(a)).toEqual({
    live: false,
    wanted: false,
    painted: false,
    src: null,
    taps: "none",
    cover: { src: snapOf("a").url, sandbox: "allow-same-origin", shown: "1" },
  });
  expect(stateOf(c)).toMatchObject({ live: false, src: null });
  expect(stateOf(b).cover).toBeNull();

  b.parentElement?.click();
  expect(stateOf(b).wanted).toBe(false);
  canvas.dispatchEvent(new WheelEvent("wheel", { deltaX: 1, cancelable: true }));
  c.parentElement?.click();
  await atRest(canvas);
  expect(stateOf(c)).toMatchObject({ wanted: false, live: false, src: null });
});

test("a tap on a snapshot starts its app, and then the frame takes taps; a far frame stops and shows its snapshot again", async () => {
  const { canvas, a, b } = await snapRow([snapOf("a")]);
  await expect.poll(() => stateOf(a).cover?.shown, { timeout: 15_000 }).toBe("1");

  a.parentElement?.click();
  expect(stateOf(a).wanted).toBe(true);
  await expect.poll(() => stateOf(a).painted, { timeout: 15_000 }).toBe(true);
  expect(stateOf(a)).toMatchObject({ live: true, wanted: true, taps: "auto" });
  await expect.poll(() => stateOf(b).painted, { timeout: 15_000 }).toBe(true);
  expect(stateOf(b).taps).toBe("none");

  canvas.dispatchEvent(new WheelEvent("wheel", { deltaX: 20_000, cancelable: true }));
  await atRest(canvas);
  expect(stateOf(a)).toMatchObject({
    live: false,
    wanted: false,
    src: "about:blank",
    cover: { shown: "1" },
  });
});

test("after a frame with no snapshot paints and goes quiet, the site sends its snapshot: its HTML with no scripts, a base at its address, the rules of its sheets, and the files that it loaded", async () => {
  snapsHeld([]);
  const { hot, sent, tell } = fakeHot();
  const scope = await createScope({
    tags: [verdictHot(() => hot)],
    capsules: [exits({ store: localStorage })],
  }).ready;
  onTestFinished(() => void scope.close());
  const canvas = document.body.appendChild(document.createElement("div"));
  onTestFinished(() => canvas.remove());
  const shell = canvas.appendChild(document.createElement("div"));
  const frame = shell.appendChild(document.createElement("iframe"));
  frame.dataset.easelSrc = "/_admin?easel-case=admin";
  const loaded = new Promise((done) => frame.addEventListener("load", done, { once: true }));
  frame.srcdoc =
    '<!doctype html><html><head><style></style><script>document.title = "ran"</script></head><body><p>admin list</p></body></html>';
  await loaded;
  frame.contentDocument?.querySelector("style")?.sheet?.insertRule("p { color: red; }");

  expect(scope.run(snapStart, { input: canvas })).toMatchObject({ kind: "on", kept: 0 });
  frame.dataset.easelLive = "";
  frame.dataset.easelPainted = "";
  frame.dispatchEvent(new Event(paintedEvent, { bubbles: true }));
  await expect
    .poll(() => sent.find(([event]) => event === snapSave), { timeout: 15_000 })
    .toBeDefined();

  const body = sent.find(([event]) => event === snapSave)?.[1];
  expect(body).toMatchObject({ src: "/_admin?easel-case=admin", urls: ["about:srcdoc"] });
  const html = typeof body === "object" && body !== null ? String(Reflect.get(body, "html")) : "";
  expect(html.startsWith("<!doctype html>")).toBe(true);
  expect(html).toContain('<base href="about:srcdoc">');
  expect(html).toContain("p { color: red; }");
  expect(html).toContain("<p>admin list</p>");
  expect(html).not.toContain("<script");

  tell(snapsEvent, { snaps: [{ src: "/_admin?easel-case=admin", url: "about:blank", urls: [] }] });
  expect(frame.dataset.easelSnapped).toBe("");
  expect(await scope.run(snapTake, { input: document.createElement("iframe") })).toEqual({
    kind: "closed",
  });
});

test("with no snapshot list, or with no channel, the site keeps no snapshot", async () => {
  const canvas = document.createElement("div");
  const { hot } = fakeHot();
  const scope = await createScope({
    tags: [verdictHot(() => hot)],
    capsules: [exits({ store: localStorage })],
  }).ready;
  onTestFinished(() => void scope.close());
  expect(scope.run(snapStart, { input: canvas })).toEqual({ kind: "off" });

  snapsHeld([]);
  const quiet = await createScope({
    tags: [verdictHot(() => undefined)],
    capsules: [exits({ store: localStorage })],
  }).ready;
  onTestFinished(() => void quiet.close());
  expect(quiet.run(snapStart, { input: canvas })).toEqual({ kind: "off" });
});

test("a snapshot names the files of its own server by path, so that it shows its look on each address of the review site, such as a share link", async () => {
  const scope = await createScope({ capsules: [exits({ store: localStorage })] }).ready;
  onTestFinished(() => void scope.close());
  const frame = document.body.appendChild(document.createElement("iframe"));
  onTestFinished(() => frame.remove());
  const doc = frame.contentDocument;
  if (doc === null) throw new Error("the frame has no document");

  doc.open();
  doc.write(
    `<!doctype html><html><head><link rel="stylesheet" href="${location.origin}/_easel/review/v/src/style.css"><link rel="stylesheet" href="https://fonts.example/a.css"></head><body><p>admin list</p></body></html>`,
  );
  doc.close();
  const html = scope.run(frameHtml, { input: doc });

  expect(doc.URL.startsWith(location.origin)).toBe(true);
  expect(html).not.toContain(location.origin);
  expect(html).toMatch(/<base href="\/[^"]*">/);
  expect(html).toContain('href="/_easel/review/v/src/style.css"');
  expect(html).toContain('href="https://fonts.example/a.css"');
});
