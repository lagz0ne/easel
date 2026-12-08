import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { expect, onTestFinished, test } from "vite-plus/test";

import { Frame } from "@/embed/frame";

function shown(node: ReactNode) {
  const box = document.body.appendChild(document.createElement("div"));
  const root = createRoot(box);
  flushSync(() => root.render(node));
  onTestFinished(() => {
    root.unmount();
    box.remove();
  });

  return box;
}

function Badge({ tone, label }: { tone: "plain" | "danger"; label: string }) {
  return <b data-tone={tone}>{label}</b>;
}

function Unknown({ label }: { label: string }) {
  return <i>{label}</i>;
}

Reflect.set(Badge, "easelItem", "apps/app/src/ui/atoms/Badge.tsx#Badge");

const frameOf = (box: HTMLElement) => {
  const frame = box.querySelector("iframe");
  return {
    title: frame?.title,
    src: frame?.dataset.easelSrc,
    width: frame?.width,
    height: frame?.height,
  };
};

test("a frame of a route asks the route with its case and its option, at its width", () => {
  const box = shown(
    <Frame route="/_admin" case="admin" option="place" width={1024} height={700} />,
  );

  expect(frameOf(box)).toEqual({
    title: "admin · place at 1024",
    src: "/_admin?easel-case=admin&option=place",
    width: "1024",
    height: "700",
  });
  expect(frameOf(shown(<Frame route="/?tab=1" case="home" />)).src).toBe("/?tab=1&easel-case=home");
});

test("a frame of an item asks /_easel/item with the source of the item and its args", () => {
  const box = shown(<Frame item={Badge} args={{ tone: "danger", label: "Late" }} width={240} />);

  const src = new URL(frameOf(box).src ?? "", "http://easel.test");
  expect(src.pathname).toBe("/_easel/item");
  expect(src.searchParams.get("item")).toBe("apps/app/src/ui/atoms/Badge.tsx#Badge");
  expect(JSON.parse(src.searchParams.get("args") ?? "null")).toEqual({
    tone: "danger",
    label: "Late",
  });
  expect(frameOf(box)).toMatchObject({ title: "Badge at 240", width: "240", height: "200" });
});

test("a frame of an item that easel did not stamp gives one finding with its fix", () => {
  const box = shown(<Frame item={Unknown} args={{ label: "x" }} />);

  expect(box.textContent).toBe(
    "easel/frame-item Unknown has no source: import it from a file of src/ui",
  );
});
