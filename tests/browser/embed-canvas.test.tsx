import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { expect, onTestFinished, test } from "vite-plus/test";

import type { Annotation } from "@/embed/annotations";
import { EaselCanvas } from "@/embed/canvas";
import type { ShownCase } from "@/embed/canvas";

function shown(cases: readonly ShownCase[], annotations: readonly Annotation[] = []) {
  const box = document.body.appendChild(document.createElement("div"));
  const root = createRoot(box);
  flushSync(() => root.render(<EaselCanvas cases={cases} annotations={annotations} />));
  onTestFinished(() => {
    root.unmount();
    box.remove();
  });

  return box;
}

test("the canvas shows each case with a frame for each viewport, at the route of the case with its name in ?easel-case", () => {
  const box = shown([
    { name: "home", route: "/", answers: {} },
    { name: "card-open", route: "/cards?sort=new", answers: {}, widths: ["1024x768"] },
  ]);

  const frames = [...box.querySelectorAll("iframe")].map((frame) => ({
    title: frame.title,
    src: frame.getAttribute("src"),
    width: frame.width,
    height: frame.height,
    loading: frame.getAttribute("loading"),
  }));
  expect(frames).toEqual([
    {
      title: "home at 1440x900",
      src: "/?easel-case=home",
      width: "1440",
      height: "900",
      loading: "lazy",
    },
    {
      title: "home at 390x844",
      src: "/?easel-case=home",
      width: "390",
      height: "844",
      loading: "lazy",
    },
    {
      title: "card-open at 1024x768",
      src: "/cards?sort=new&easel-case=card-open",
      width: "1024",
      height: "768",
      loading: "lazy",
    },
  ]);
  expect(box.querySelector("h1")?.textContent).toBe("easel: 2 cases");
});

test("each frame shows at one height, so a phone and a wide screen sit side by side at one scale of their own", () => {
  const box = shown([{ name: "home", route: "/", answers: {} }]);
  const heights = [...box.querySelectorAll("iframe")].map((frame) =>
    Math.round(frame.getBoundingClientRect().height),
  );

  expect(heights).toEqual([420, 420]);
});

test("a canvas with no case says where to add one", () => {
  const box = shown([]);

  expect(box.querySelector("p")?.textContent).toBe(
    "No case in design/cases. Add one, as design/cases/home.ts.",
  );
});

test("the canvas lists each annotation with its element id, its view and its text, and shows no list when there is none", () => {
  const notes: Annotation[] = [
    {
      id: "11112222",
      view: "src/card.tsx#CardBody",
      base: "abc1234",
      text: "make the name bigger",
    },
  ];
  const box = shown([{ name: "home", route: "/", answers: {} }], notes);

  const items = [...box.querySelectorAll('[aria-label="annotations"] li')].map(
    (item) => item.textContent,
  );
  expect(items).toEqual(["11112222 src/card.tsx#CardBody: make the name bigger"]);
  expect(shown([]).querySelector('[aria-label="annotations"]')).toBeNull();
});
