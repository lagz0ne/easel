import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { expect, onTestFinished, test } from "vite-plus/test";
import { page } from "vite-plus/test/browser/context";

import type { Annotation } from "@/embed/annotations";
import { EaselCanvas } from "@/embed/canvas";
import type { ShownCase } from "@/embed/canvas";

async function scopeOfTheTest() {
  const scope = await createScope({ capsules: [exits({ store: localStorage })] }).ready;
  onTestFinished(() => void scope.close());

  return scope;
}

async function shown(cases: readonly ShownCase[], annotations: readonly Annotation[] = []) {
  const scope = await scopeOfTheTest();
  const box = document.body.appendChild(document.createElement("div"));
  const root = createRoot(box);
  flushSync(() =>
    root.render(<EaselCanvas cases={cases} annotations={annotations} scope={scope} />),
  );
  onTestFinished(() => {
    root.unmount();
    box.remove();
  });

  return box;
}

test("the canvas shows each case with a frame for each viewport, at the route of the case with its name in ?easel-case", async () => {
  const box = await shown([
    { name: "home", route: "/", answers: {} },
    { name: "card-open", route: "/cards?sort=new", answers: {}, widths: ["1024x768"] },
  ]);

  const frames = [...box.querySelectorAll("iframe")].map((frame) => ({
    title: frame.title,
    src: frame.dataset.easelSrc,
    width: frame.width,
    height: frame.height,
  }));
  expect(frames).toEqual([
    { title: "home at 1440x900", src: "/?easel-case=home", width: "1440", height: "900" },
    { title: "home at 390x844", src: "/?easel-case=home", width: "390", height: "844" },
    {
      title: "card-open at 1024x768",
      src: "/cards?sort=new&easel-case=card-open",
      width: "1024",
      height: "768",
    },
  ]);
  expect(box.querySelector("h1")?.textContent).toBe("easel: 2 cases");
});

test("each frame shows at one height, so a phone and a wide screen sit side by side at one scale of their own", async () => {
  const box = await shown([{ name: "home", route: "/", answers: {} }]);
  const heights = [...box.querySelectorAll("iframe")].map((frame) =>
    Math.round(frame.getBoundingClientRect().height),
  );

  expect(heights).toEqual([420, 420]);
});

test("a canvas with no case says where to add one", async () => {
  const box = await shown([]);

  expect(box.querySelector("p")?.textContent).toBe(
    "No case in design/cases. Add one, as design/cases/home.ts.",
  );
});

test("the canvas lists each annotation with its element id, its view and its text, and shows no list when there is none", async () => {
  const notes: Annotation[] = [
    {
      id: "11112222",
      view: "src/card.tsx#CardBody",
      base: "abc1234",
      text: "make the name bigger",
    },
  ];
  const box = await shown([{ name: "home", route: "/", answers: {} }], notes);

  const items = [...box.querySelectorAll('[aria-label="annotations"] li')].map(
    (item) => item.textContent,
  );
  expect(items).toEqual(["11112222 src/card.tsx#CardBody: make the name bigger"]);
  expect((await shown([])).querySelector('[aria-label="annotations"]')).toBeNull();
});

const cases = Array.from({ length: 16 }, (_, place) => ({
  name: `case-${String(place)}`,
  route: `/no-such-page-${String(place)}`,
  answers: {},
}));

async function shownCanvas() {
  const scope = await scopeOfTheTest();
  const host = document.createElement("div");
  document.body.append(host);

  const started = new Set<Element>();
  const loading = new Set<Element>();
  const seen = { most: 0 };

  const watch = new MutationObserver((changes) => {
    for (const { target: frame } of changes) {
      if (!(frame instanceof HTMLIFrameElement)) continue;

      const stopped = frame.getAttribute("src") === "about:blank";
      if (stopped) {
        started.delete(frame);
        loading.delete(frame);
        continue;
      }

      started.add(frame);
      loading.add(frame);
      seen.most = Math.max(seen.most, loading.size);
    }
  });
  watch.observe(host, { subtree: true, attributeFilter: ["src"] });

  host.addEventListener(
    "load",
    (event) => {
      if (event.target instanceof Element && started.has(event.target)) {
        loading.delete(event.target);
      }
    },
    true,
  );

  const root = createRoot(host);
  onTestFinished(() => {
    watch.disconnect();
    root.unmount();
    host.remove();
    window.scrollTo(0, 0);
  });
  root.render(<EaselCanvas cases={cases} scope={scope} />);

  const frames = () => [...host.querySelectorAll("iframe")];
  return { started, loading, seen, frames };
}

test("the canvas starts at most 4 frames at a time, and only the frames near the view", async () => {
  await page.viewport(1200, 1600);
  const { started, loading, seen, frames } = await shownCanvas();

  await expect
    .poll(() => ({ some: started.size > 0, loading: loading.size }), { timeout: 20_000 })
    .toEqual({ some: true, loading: 0 });

  expect(frames()).toHaveLength(32);
  expect(seen.most).toBe(4);
  expect(frames().at(-1)?.hasAttribute("src")).toBe(false);
});

test("a frame that leaves the view stops, and a frame that comes into the view starts", async () => {
  const { started, loading, frames } = await shownCanvas();
  await expect
    .poll(() => ({ first: started.has(frames()[0] ?? document.body), loading: loading.size }), {
      timeout: 20_000,
    })
    .toEqual({ first: true, loading: 0 });

  window.scrollTo(0, document.documentElement.scrollHeight);

  await expect
    .poll(
      () => ({
        last: started.has(frames().at(-1) ?? document.body),
        first: started.has(frames()[0] ?? document.body),
      }),
      { timeout: 20_000 },
    )
    .toEqual({ last: true, first: false });
  expect(frames()[0]?.getAttribute("src")).toBe("about:blank");
});
