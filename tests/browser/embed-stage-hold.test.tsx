import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import { expect, onTestFinished, test } from "vite-plus/test";

import { holdCanvas } from "@/embed/stage";

async function scopeOfTheTest() {
  const scope = await createScope({ capsules: [exits({ store: localStorage })] }).ready;
  onTestFinished(() => void scope.close());

  return scope;
}

function isWholeWindow(value: Window | null): value is Window & typeof globalThis {
  return value !== null && "HTMLElement" in value;
}

async function tallPageWithAFrame() {
  const room = document.body.appendChild(document.createElement("div"));
  room.style.height = "4000px";
  const frame = room.appendChild(document.createElement("iframe"));
  frame.style.marginTop = "3000px";
  frame.srcdoc = '<input id="name"><p id="end" style="margin-top: 2000px">end</p>';
  onTestFinished(() => {
    room.remove();
    window.scrollTo(0, 0);
  });

  await new Promise((done) => frame.addEventListener("load", done, { once: true }));
  const inner = frame.contentWindow;
  const field = frame.contentDocument?.getElementById("name");
  const end = frame.contentDocument?.getElementById("end");
  if (!isWholeWindow(inner) || !(field instanceof inner.HTMLInputElement) || !end) {
    throw new Error("the frame of the test did not load");
  }

  return { inner, field, end };
}

test("a frame on the canvas focuses and shows its elements, and the canvas stays where the person put it", async () => {
  const scope = await scopeOfTheTest();
  const { inner, field, end } = await tallPageWithAFrame();

  field.focus();
  expect(window.scrollY).toBeGreaterThan(0);
  field.blur();
  window.scrollTo(0, 0);

  expect(await scope.run(holdCanvas, { input: inner })).toEqual({ kind: "held" });

  field.focus();
  end.scrollIntoView();

  expect(inner.document.activeElement).toBe(field);
  expect(inner.scrollY).toBeGreaterThan(0);
  expect(window.scrollY).toBe(0);
});

test("a page with no canvas around it keeps its own focus and scroll", async () => {
  const scope = await scopeOfTheTest();
  const top = window.top;
  if (!isWholeWindow(top)) throw new Error("the test page has no top window");

  expect(await scope.run(holdCanvas, { input: top })).toEqual({ kind: "alone" });
});
