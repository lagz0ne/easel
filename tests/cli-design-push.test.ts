import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import { memory } from "@tinkered/core/testing";
import { afterEach, expect, test } from "vite-plus/test";

import { access } from "@/access";
import { cli } from "@/cli";
import { designHome, designRun } from "@/cli/design";
import { queueRun } from "@/cli/queue";
import { frames } from "@/frames";
import { queue } from "@/queue";

import { boot, closers, newKey, viewer } from "./support/queue";
import type { Server } from "./support/queue";

afterEach(async () => {
  for (const close of closers.splice(0).reverse()) await close();
});

const origin = "https://easel.test";

const home = [
  "export function HomePage() {",
  "  return (",
  '    <main data-easel-id="aaaa0001">',
  '      <h1 data-easel-id="aaaa0002">Projects</h1>',
  "    </main>",
  "  );",
  "}",
  "",
].join("\n");

const snapshot = (title: string) =>
  `<html><head><meta name="easel-base" content="abc1234"></head><body><main data-easel-id="aaaa0001"><h1 data-easel-id="aaaa0002">${title}</h1></main></body></html>`;

const boxes = {
  case: "home",
  size: "1440x900",
  base: "abc1234",
  boxes: [
    { id: "aaaa0001", x: 0, y: 0, w: 1440, h: 900 },
    { id: "aaaa0002", x: 20, y: 40, w: 400, h: 48 },
  ],
};

async function designer(srv: Server) {
  const app = mkdtempSync(join(tmpdir(), "easel-push-"));
  closers.push(() => rmSync(app, { recursive: true, force: true }));
  const out: string[] = [];
  const scope = await createScope({
    clock: srv.clock,
    tags: [designHome(app)],
    capsules: [
      exits({ file: process.env.TINKER_EXITS }),
      memory.client({
        peer: srv.server,
        headers: { "x-easel-peer": "198.51.100.1" },
        meta: cli.bearer,
      }),
      access.login({ remote: memory.client }),
      access.user({ remote: memory.client }),
      access.owner({ remote: memory.client }),
      frames.api({ remote: memory.client }),
      queue.api({ remote: memory.client }),
      queue.viewer({ remote: memory.client }),
      cli({
        stdout: { write: (chunk: string) => out.push(chunk) },
        stderr: { write: (chunk: string) => out.push(chunk) },
        json: false,
        server: origin,
        hosts: join(app, "hosts.json"),
      }),
    ],
  }).ready;
  closers.push(() => scope.close());
  const signedIn = await scope.run(cli.run, {
    input: { kind: "login", name: "ann", setup: srv.setupCode(), noWait: false },
  });
  expect(signedIn).toBe(0);
  await scope.run(frames.api["canvas.create"], { input: { name: "flow" } });
  out.splice(0);

  return {
    scope,
    write: (path: string, text: string) => Bun.write(join(app, path), text),
    read: (path: string) => Bun.file(join(app, path)).json(),
    push: () => scope.run(designRun, { input: { kind: "push", act: { canvas: "flow" } } }),
    next: () => scope.run(queueRun, { input: { kind: "next" } }),
    text: () => out.splice(0).join(""),
  };
}

async function withSnapshot(srv: Server) {
  const d = await designer(srv);
  await d.write("design/copy/src/home.tsx", home);
  await d.write("design/.easel/snapshots/home@1440x900.html", snapshot("Projects"));
  await d.write("design/.easel/snapshots/home@1440x900.json", JSON.stringify(boxes));

  return d;
}

async function reviewer(srv: Server, d: Awaited<ReturnType<typeof designer>>) {
  const shared = await d.scope.run(frames.api["canvas.share"], { input: { canvas: "flow" } });
  if (shared.kind !== "shared") {
    throw new Error(shared.kind);
  }

  return viewer(srv, shared.path.slice("/s/".length), "Bo");
}

test("easel push puts each snapshot as a frame of its size, keeps the frame ids in pushed.json, and puts a snapshot again only when it changed", async () => {
  const srv = await boot();
  const d = await withSnapshot(srv);

  expect(await d.push()).toBe(0);
  const first = await d.read("design/.easel/pushed.json");
  const id = first.frames["home@1440x900"].id;
  expect(d.text()).toContain(`home@1440x900: created ${id} v1`);
  const listed = await d.scope.run(frames.api["frame.list"], { input: { canvas: "flow" } });
  if (listed.kind !== "found") {
    throw new Error(listed.kind);
  }
  expect(listed.frames.map((frame) => [frame.id, frame.name])).toEqual([[id, "home@1440x900"]]);

  expect(await d.push()).toBe(0);
  expect(d.text()).toContain(`home@1440x900: same as ${id} v1`);

  await d.write("design/.easel/snapshots/home@1440x900.html", snapshot("All projects"));
  expect(await d.push()).toBe(0);
  expect(d.text()).toContain(`home@1440x900: updated ${id} v2`);
  expect((await d.read("design/.easel/pushed.json")).frames["home@1440x900"].version).toBe(2);
});

test("easel push puts a new frame when a person deleted the old one on the canvas", async () => {
  const srv = await boot();
  const d = await withSnapshot(srv);
  expect(await d.push()).toBe(0);
  const old = (await d.read("design/.easel/pushed.json")).frames["home@1440x900"].id;
  const gone = await d.scope.run(frames.api["frame.delete"], {
    input: { canvas: "flow", id: old },
  });
  expect(gone.kind).toBe("deleted");

  await d.write("design/.easel/snapshots/home@1440x900.html", snapshot("All projects"));
  expect(await d.push()).toBe(0);
  const made = (await d.read("design/.easel/pushed.json")).frames["home@1440x900"].id;
  expect(made).not.toBe(old);
  expect(d.text()).toContain(`home@1440x900: created ${made} v1`);
});

test("easel push with no snapshots exits 1 and says how to make them", async () => {
  const srv = await boot();
  const d = await designer(srv);

  expect(await d.push()).toBe(1);
  expect(d.text()).toContain("easel push: no snapshots in design/.easel/snapshots");
});

test("easel next gives the element id and the view under the point of a request on a pushed frame", async () => {
  const srv = await boot();
  const d = await withSnapshot(srv);
  expect(await d.push()).toBe(0);
  const id = (await d.read("design/.easel/pushed.json")).frames["home@1440x900"].id;
  const bo = await reviewer(srv, d);
  expect((await bo.add("flow", id, "Make the title bigger.")).kind).toBe("added");
  d.text();
  await d.write(
    "tinker.graph",
    "# tinker.graph 4\nview src/home.tsx#HomePage reads{projects.list} runs{projects.open,projects.star}\n",
  );

  expect(await d.next()).toBe(0);
  expect(d.text()).toContain(
    "the element: aaaa0002 in src/home.tsx#HomePage reads{projects.list} runs{projects.open,projects.star} (home@1440x900, base abc1234)",
  );
});

test("easel next gives no cells and no ops for a view with no line in tinker.graph, as such a view reads and runs nothing", async () => {
  const srv = await boot();
  const d = await withSnapshot(srv);
  expect(await d.push()).toBe(0);
  const id = (await d.read("design/.easel/pushed.json")).frames["home@1440x900"].id;
  const bo = await reviewer(srv, d);
  expect((await bo.add("flow", id, "Make the title bigger.")).kind).toBe("added");
  d.text();
  await d.write("tinker.graph", "# tinker.graph 4\nview src/other.tsx#Other reads{a.b} runs{}\n");

  expect(await d.next()).toBe(0);
  expect(d.text()).toContain(
    "the element: aaaa0002 in src/home.tsx#HomePage reads{} runs{} (home@1440x900, base abc1234)",
  );
});

test("easel next says when no box is under the point, or when the snapshot has no boxes", async () => {
  const srv = await boot();
  const d = await withSnapshot(srv);
  await d.write(
    "design/.easel/snapshots/home@1440x900.json",
    JSON.stringify({ ...boxes, boxes: [{ id: "aaaa0002", x: 500, y: 500, w: 10, h: 10 }] }),
  );
  expect(await d.push()).toBe(0);
  const id = (await d.read("design/.easel/pushed.json")).frames["home@1440x900"].id;
  const bo = await reviewer(srv, d);
  expect((await bo.add("flow", id, "Here.", newKey())).kind).toBe("added");
  d.text();

  expect(await d.next()).toBe(0);
  expect(d.text()).toContain("the element: none at 40,60 of home@1440x900");

  await d.write("design/.easel/snapshots/home@1440x900.json", "not json");
  expect((await bo.add("flow", id, "There.", newKey())).kind).toBe("added");
  expect(await d.next()).toBe(0);
  expect(d.text()).toContain(
    "the element: unknown, as design/.easel/snapshots/home@1440x900.json has no boxes",
  );
});
