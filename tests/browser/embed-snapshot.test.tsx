import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import { expect, onTestFinished, test } from "vite-plus/test";

import { easelStage, snapshotPost, snapshotSend, snapshotWatch, stageList } from "@/embed/stage";
import type { SnapshotPost } from "@/embed/stage";

const watchWindowMs = 5_000;

async function stage() {
  const posts: SnapshotPost[] = [];
  const scope = await createScope({
    tags: [
      snapshotPost(async (body) => {
        posts.push(body);
        return true;
      }),
    ],
    capsules: [exits({ store: localStorage }), easelStage({})],
  }).ready;

  onTestFinished(async () => {
    await scope.close();
  });
  return { scope, posts };
}

function frame() {
  const main = document.body.appendChild(document.createElement("main"));
  main.dataset.easelId = "aaaa0001";
  main.innerHTML = '<h1 data-easel-id="aaaa0002" style="margin:0;height:40px">Projects</h1>';

  const style = document.head.appendChild(document.createElement("style"));
  style.dataset.viteDevId = "/home/dev/app/src/main.css";
  style.textContent = 'main { background: url("/icon.svg"); }';

  const script = document.body.appendChild(document.createElement("script"));
  script.type = "text/plain";
  script.textContent = "not in the snapshot";

  onTestFinished(() => {
    main.remove();
    style.remove();
    script.remove();
  });
  return main;
}

async function sheet(css: string) {
  const link = document.head.appendChild(document.createElement("link"));
  link.rel = "stylesheet";

  const loaded = new Promise((done) => link.addEventListener("load", done));
  link.href = URL.createObjectURL(new Blob([css], { type: "text/css" }));
  await loaded;

  onTestFinished(() => link.remove());
}

test("a snapshot of a frame has no scripts, puts the rules of its own style sheets inline, keeps the easel ids, and sends the box of each id", async () => {
  const { scope, posts } = await stage();
  frame();
  await sheet("h1 { color: rgb(1, 2, 3); }");

  expect(await scope.run(snapshotSend, { input: { case: "home" } })).toEqual({
    kind: "sent",
    boxes: 2,
  });
  expect(posts.map((one) => [one.case, one.size])).toEqual([
    ["home", `${innerWidth}x${innerHeight}`],
  ]);

  const html = posts.map((one) => one.html).join("");
  expect(html).toContain('data-easel-id="aaaa0002"');
  expect(html).not.toContain("not in the snapshot");
  expect(html).not.toContain("/home/dev/app");
  expect(html).toContain('url("/icon.svg")');
  expect(html).toContain("h1 { color: rgb(1, 2, 3); }");
  expect(html).not.toContain('rel="stylesheet"');

  const titles = [...document.querySelectorAll("h1")].map((title) => title.getBoundingClientRect());
  const expected = titles.map((box) => ({
    id: "aaaa0002",
    x: Math.round(box.left + scrollX),
    y: Math.round(box.top + scrollY),
    w: Math.round(box.width),
    h: 40,
  }));
  const sentTitles = posts.flatMap((one) => one.boxes).filter((box) => box.id === "aaaa0002");
  expect(sentTitles).toEqual(expected);
});

test("a page that is not a frame of a case sends no snapshot", async () => {
  const { scope, posts } = await stage();

  expect(await scope.run(snapshotSend, { input: { case: "" } })).toEqual({ kind: "skipped" });
  expect(
    await scope.run(snapshotWatch, { input: { search: "", quietMs: 10, maxMs: 100, rounds: 3 } }),
  ).toEqual({
    kind: "off",
    sent: 0,
  });
  expect(posts).toHaveLength(0);
});

test("the stage sends a snapshot when the page is quiet, and again after each change", async () => {
  const { scope, posts } = await stage();
  const main = frame();

  const watch = scope.run(snapshotWatch, {
    input: { search: "?easel-case=home", quietMs: 50, maxMs: 1_000, rounds: 2 },
  });
  await expect.poll(() => posts.length, { timeout: watchWindowMs }).toBe(1);
  main.querySelector("h1")?.append(" and more");

  expect(await watch).toEqual({ kind: "done", sent: 2 });
  expect(posts[1]?.html).toContain("Projects and more");
});

test("the stage sends no snapshot before the page has an element with an easel id", async () => {
  const { scope, posts } = await stage();

  const watch = scope.run(snapshotWatch, {
    input: { search: "?easel-case=home", quietMs: 50, maxMs: 1_000, rounds: 2 },
  });
  const quietRounds = async () =>
    (await scope.run(stageList)).filter((one) => one.label === "embed.pageQuiet").length;
  await expect.poll(quietRounds, { timeout: watchWindowMs }).toBe(2);
  expect(posts).toHaveLength(0);
  frame();

  expect(await watch).toEqual({ kind: "done", sent: 1 });
  expect(posts[0]?.html).toContain('data-easel-id="aaaa0001"');
});

test("a page that never rests gets a snapshot when the longest wait ends", async () => {
  const { scope, posts } = await stage();
  const main = frame();
  const ticker = setInterval(() => main.setAttribute("data-tick", String(Date.now())), 20);
  onTestFinished(() => clearInterval(ticker));

  const watch = scope.run(snapshotWatch, {
    input: { search: "?easel-case=home", quietMs: 100, maxMs: 300, rounds: 1 },
  });

  expect(await watch).toEqual({ kind: "done", sent: 1 });
  expect(posts).toHaveLength(1);
});

test("a refused post answers refused", async () => {
  const scope = await createScope({
    tags: [snapshotPost(async () => false)],
    capsules: [exits({ store: localStorage }), easelStage({})],
  }).ready;
  onTestFinished(async () => {
    await scope.close();
  });

  expect(await scope.run(snapshotSend, { input: { case: "home" } })).toEqual({ kind: "refused" });
});
