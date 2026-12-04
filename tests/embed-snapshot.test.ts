import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import { afterEach, expect, test } from "vite-plus/test";

import { boxAt } from "@/embed/snapshot";
import { saveSnapshot } from "@/embed/snapshot.server";

const closers: Array<() => unknown> = [];

afterEach(async () => {
  for (const close of closers.splice(0).reverse()) await close();
});

const page =
  '<!doctype html>\n<html><head><title>Home</title></head><body><h1 data-easel-id="aaaa0002">Projects</h1></body></html>';

const posted = {
  case: "home/signed in",
  size: "1440x900",
  html: page,
  boxes: [{ id: "aaaa0002", x: 20, y: 40, w: 400, h: 48 }],
};

async function app() {
  const home = mkdtempSync(join(tmpdir(), "easel-snapshot-"));
  closers.push(() => rmSync(home, { recursive: true, force: true }));
  await Bun.write(
    join(home, "design", "base.json"),
    JSON.stringify({ commit: "abc1234def5678abc1234def5678abc1234def56", paths: ["src"] }),
  );
  const scope = await createScope({ capsules: [exits({ file: process.env.TINKER_EXITS })] }).ready;
  closers.push(() => scope.close());

  return {
    home,
    save: (body: unknown, origin = "http://127.0.0.1:9/") =>
      scope.run(saveSnapshot, { input: { app: home, origin, body } }),
    scope,
  };
}

test("the plugin saves a snapshot as <case>@<size>.html with the base commit in a meta, and its boxes beside it", async () => {
  const a = await app();

  expect(await a.save(posted)).toEqual({ kind: "saved", key: "home-signed-in@1440x900" });
  const folder = join(a.home, "design", ".easel", "snapshots");
  const html = await Bun.file(join(folder, "home-signed-in@1440x900.html")).text();
  expect(html).toContain('<head><meta name="easel-base" content="abc1234def56"><title>');
  expect(await Bun.file(join(folder, "home-signed-in@1440x900.json")).json()).toEqual({
    case: "home/signed in",
    size: "1440x900",
    base: "abc1234def56",
    boxes: posted.boxes,
  });
});

test("the same snapshot again writes no new html, so easel push sees no change", async () => {
  const a = await app();
  await a.save(posted);

  expect(await a.save(posted)).toEqual({ kind: "same", key: "home-signed-in@1440x900" });
});

test("a body that is not a snapshot is refused with its reason", async () => {
  const a = await app();

  const out = await a.save({ ...posted, size: "wide" });
  expect(out.kind).toBe("bad");
  expect(await a.save(null)).toMatchObject({ kind: "bad" });
});

test("the plugin puts each asset of the dev server inline as a data url, and keeps the urls of other origins", async () => {
  const a = await app();
  const server = Bun.serve({
    port: 0,
    fetch: (request) =>
      new URL(request.url).pathname === "/font.woff2"
        ? new Response("ab", { headers: { "content-type": "font/woff2" } })
        : new Response("no", { status: 404 }),
  });
  closers.push(() => server.stop(true));
  const css =
    '<style>@font-face { src: url("/font.woff2"); } a { background: url(https://cdn.test/x.png); } b { background: url("/gone.png"); }</style>';
  const html = page.replace("<title>", `${css}<title>`);

  expect(await a.save({ ...posted, html }, `http://127.0.0.1:${server.port}/`)).toMatchObject({
    kind: "saved",
  });
  const saved = await Bun.file(
    join(a.home, "design", ".easel", "snapshots", "home-signed-in@1440x900.html"),
  ).text();
  expect(saved).toContain('url("data:font/woff2;base64,YWI=")');
  expect(saved).toContain("url(https://cdn.test/x.png)");
  expect(saved).toContain('url("/gone.png")');
});

test("the box under a point is the smallest box that holds it", async () => {
  const a = await app();
  const boxes = [
    { id: "aaaa0001", x: 0, y: 0, w: 1440, h: 900 },
    { id: "aaaa0002", x: 20, y: 40, w: 400, h: 48 },
  ];

  expect(await a.scope.run(boxAt, { input: { boxes, x: 40, y: 60 } })).toEqual({
    kind: "found",
    box: boxes[1],
  });
  expect(await a.scope.run(boxAt, { input: { boxes, x: 2000, y: 60 } })).toEqual({ kind: "none" });
});
