import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { expect, onTestFinished, test } from "vite-plus/test";

import { EaselSite } from "@/embed/site";
import { sitePagesLoad } from "@/embed/site-pages";
import type { SitePage } from "@/embed/site-pages";

function Home() {
  return <p>the home page</p>;
}

function Button() {
  return <p>the button page</p>;
}

function Throws(): never {
  throw new Error("the page broke");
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
  {
    path: "look",
    file: "design/pages/look.tsx",
    load: async () => ({ default: Home, meta: { order: 1 } }),
  },
  { path: "plain", file: "design/pages/plain.tsx", load: async () => ({ meta: {} }) },
];

async function shown(current: string) {
  const scope = await createScope({ capsules: [exits({ store: localStorage })] }).ready;
  onTestFinished(() => void scope.close());
  const loaded = await scope.run(sitePagesLoad, { input: pages });

  const box = document.body.appendChild(document.createElement("div"));
  const root = createRoot(box);
  flushSync(() => root.render(<EaselSite pages={loaded} current={current} scope={scope} />));
  onTestFinished(() => {
    root.unmount();
    box.remove();
  });

  await expect
    .poll(() => box.querySelector("[data-easel-page]")?.getAttribute("data-easel-page"))
    .toBe("done");
  return box;
}

const menuOf = (box: HTMLElement) =>
  [...box.querySelectorAll("nav a")].map(
    (link) => `${link.getAttribute("href")} ${link.textContent}`,
  );

test("the menu shows the folders and pages in their order, then by name, with the title of meta or the file name", async () => {
  const box = await shown("atoms/button");

  expect(menuOf(box)).toEqual([
    "/easel Start",
    "/easel/look look",
    "/easel/atoms Atoms",
    "/easel/atoms/broken broken",
    "/easel/atoms/button button",
    "/easel/atoms/throws throws",
    "/easel/plain plain",
  ]);
  expect(box.querySelector('nav a[aria-current="page"]')?.textContent).toBe("button");
  expect(box.querySelector("[data-easel-page]")?.textContent).toContain("the button page");
});

test("a page that does not load, that throws, or that exports no component gives one finding in its place", async () => {
  expect((await shown("atoms/broken")).querySelector("[data-easel-page]")?.textContent).toBe(
    "design/pages/atoms/broken.tsx easel/page no such module",
  );
  expect((await shown("atoms/throws")).querySelector("[data-easel-page]")?.textContent).toBe(
    "design/pages/atoms/throws.tsx easel/page the page broke",
  );
  expect((await shown("plain")).querySelector("[data-easel-page]")?.textContent).toBe(
    "design/pages/plain.tsx easel/page the default export is not a component",
  );
  expect(menuOf(await shown("atoms/throws"))).toHaveLength(7);
});

test("a path with no page says so and keeps the menu", async () => {
  const box = await shown("none");

  expect(box.querySelector("[data-easel-page]")?.textContent).toBe(
    "No page at /easel/none. Add design/pages/none.tsx.",
  );
  expect(menuOf(box)).toHaveLength(7);
});
