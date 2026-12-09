import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { expect, onTestFinished, test } from "vite-plus/test";

import { Compare } from "@/embed/frame";
import {
  codeAsk,
  codeEvent,
  pageShownEvent,
  verdictHot,
  verdictsEvent,
  verdictShow,
  verdictStart,
} from "@/embed/verdict";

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

async function grid(hot: unknown) {
  const box = document.body.appendChild(document.createElement("div"));
  const root = createRoot(box);
  flushSync(() =>
    root.render(
      <Compare
        rows={[
          { name: "list", route: "/_admin", case: "admin" },
          { name: "empty", route: "/_admin", case: "admin-empty" },
        ]}
        columns={["src", "place"]}
      />,
    ),
  );
  const scope = await createScope({
    tags: [verdictHot(() => hot)],
    capsules: [exits({ store: localStorage })],
  }).ready;
  onTestFinished(async () => {
    root.unmount();
    box.remove();
    await scope.close();
  });

  const shown = () =>
    [...box.querySelectorAll("output")].map((mark) => [
      mark.dataset.easelVerdict,
      mark.textContent,
    ]);
  return { box, scope, shown };
}

test("a verdict of a person goes to the server with the code of its state, and each state shows its verdict", async () => {
  const { hot, sent, tell } = fakeHot();
  const { box, scope, shown } = await grid(hot);

  expect(scope.run(verdictStart, { input: { root: box, page: "screens/admin/check" } })).toEqual({
    kind: "on",
  });
  expect(sent).toEqual([["easel:verdicts-ask", { page: "screens/admin/check" }]]);
  expect(shown()).toEqual([
    ["list", "not read"],
    ["empty", "not read"],
  ]);

  tell(codeEvent, { state: "list", code: "c1" });
  box.querySelector<HTMLButtonElement>('tr[data-easel-state="list"] button')?.click();
  expect(sent.at(-1)).toEqual([
    "easel:verdict",
    { page: "screens/admin/check", state: "list", value: "ok", code: "c1" },
  ]);

  tell(verdictsEvent, {
    verdicts: [
      { page: "screens/admin/check", state: "list", value: "ok", code: "c1" },
      { page: "screens/admin/check", state: "empty", value: "wrong", code: "e1" },
      { page: "other", state: "list", value: "wrong", code: "c1" },
    ],
  });
  expect(shown()).toEqual([
    ["list", "ok"],
    ["empty", "wrong"],
  ]);

  tell(codeEvent, { state: "list", code: "c2" });
  expect(shown()).toEqual([
    ["list", "read again"],
    ["empty", "wrong"],
  ]);
});

test("a shown page shows the verdicts again, and the frame of a state asks for the code of what it loaded", async () => {
  const { hot, sent, tell } = fakeHot();
  const { box, scope, shown } = await grid(hot);
  scope.run(verdictStart, { input: { root: box, page: "p" } });
  tell(verdictsEvent, { verdicts: [{ page: "p", state: "empty", value: "ok", code: "x" }] });

  box.querySelector("output")?.replaceChildren("");
  box.dispatchEvent(new Event(pageShownEvent));
  expect(shown()).toEqual([
    ["list", "not read"],
    ["empty", "ok"],
  ]);

  const frame = box.appendChild(document.createElement("iframe"));
  const asked = scope.run(codeAsk, { input: { frame, page: "p", state: "list" } });
  expect(asked).toMatchObject({ kind: "asked" });
  expect(sent.at(-1)?.[0]).toBe("easel:code");
  expect(sent.at(-1)?.[1]).toMatchObject({ page: "p", state: "list" });

  const cover = box.appendChild(document.createElement("iframe"));
  cover.dataset.easelUrls = JSON.stringify(["/_easel/review/v/src/app-1.js"]);
  scope.run(codeAsk, { input: { frame: cover, page: "p", state: "list" } });
  expect(sent.at(-1)).toEqual([
    "easel:code",
    { page: "p", state: "list", urls: ["/_easel/review/v/src/app-1.js"] },
  ]);
});

test("with no HMR channel the verdicts are off, and a state shows not read", async () => {
  const { box, scope, shown } = await grid(undefined);

  expect(scope.run(verdictStart, { input: { root: box, page: "p" } })).toEqual({ kind: "off" });
  const frame = box.appendChild(document.createElement("iframe"));
  expect(scope.run(codeAsk, { input: { frame, page: "p", state: "list" } })).toEqual({
    kind: "off",
  });
  expect(scope.run(verdictShow, { input: { root: box, page: "p" } })).toEqual([
    "not read",
    "not read",
  ]);
  expect(shown()[0]).toEqual(["list", "not read"]);
});
