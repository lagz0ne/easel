import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import { afterEach, expect, test } from "vite-plus/test";

import { cli } from "@/cli";
import { designHome, designRun } from "@/cli/design";

const closers: Array<() => unknown> = [];

afterEach(async () => {
  for (const close of closers.splice(0).reverse()) await close();
});

const frame = [
  "<!doctype html>",
  "<html><head><style>:root { --brand: #123456; } .card { color: var(--brand); }</style></head>",
  '<body><div class="card">Hi</div></body></html>',
  "",
].join("\n");

const offTokenFrame = frame.replace(
  '<div class="card">Hi</div>',
  '<div class="card">Hi</div><p style="color: #ff0000">Sale</p>',
);

const offFrame = frame.replace("<head>", '<head><meta name="easel-kit" content="off">');

async function appWith(files: Readonly<Record<string, string>>) {
  const app = mkdtempSync(join(tmpdir(), "easel-look-"));
  closers.push(() => rmSync(app, { recursive: true, force: true }));
  for (const [path, text] of Object.entries(files)) {
    await Bun.write(join(app, path), text);
  }

  const out: string[] = [];
  const err: string[] = [];
  const scope = await createScope({
    tags: [designHome(app)],
    capsules: [
      exits({ file: process.env.TINKER_EXITS }),
      cli({
        stdout: { write: (chunk: string) => out.push(chunk) },
        stderr: { write: (chunk: string) => err.push(chunk) },
        json: false,
        server: "https://easel.test",
        hosts: join(app, "hosts.json"),
      }),
    ],
  }).ready;
  closers.push(() => scope.close());

  return {
    app,
    look: (files: string[], baseline = false) =>
      scope.run(designRun, { input: { kind: "look", act: { files, baseline } } }),
    out: () => out.splice(0).join(""),
    err: () => err.splice(0).join(""),
  };
}

test("easel tokens check with no baseline gives each finding of a frame and exits 1", async () => {
  const a = await appWith({ "frames/home.html": frame });

  expect(await a.look(["frames/home.html"])).toBe(1);
  const text = a.err();
  expect(text).toContain("look: 1 files, 2 new findings");
  expect(text).toContain("frames/home.html:2 look/override --brand is a look value");
  expect(text).toContain("  fix: ");
});

test("easel tokens check --baseline keeps the findings of today, so the same frame exits 0 and an off-token color exits 1 with its line", async () => {
  const a = await appWith({ "frames/home.html": frame });

  expect(await a.look(["frames/home.html"], true)).toBe(0);
  expect(a.out()).toContain("look baseline: 2 findings kept in design/.easel/look-baseline.json");
  const kept = await Bun.file(join(a.app, "design", ".easel", "look-baseline.json")).json();
  expect(kept.keys).toHaveLength(2);

  expect(await a.look(["frames/home.html"])).toBe(0);
  expect(a.out()).toContain("look: 1 files, 0 new findings");

  await Bun.write(join(a.app, "frames", "home.html"), offTokenFrame);
  expect(await a.look(["frames/home.html"])).toBe(1);
  const text = a.err();
  expect(text).toContain("look: 1 files, 1 new findings");
  expect(text).toContain(
    "frames/home.html:3 look/color the color #ff0000 in a style attribute is not in the look",
  );
});

test("easel tokens check skips a frame with easel-kit off and exits 0", async () => {
  const a = await appWith({ "frames/raw.html": offFrame });

  expect(await a.look(["frames/raw.html"])).toBe(0);
  expect(a.out()).toContain("frames/raw.html: easel-kit off, not checked");
});

test("easel tokens check reads a baseline file of the wrong shape as no baseline", async () => {
  const a = await appWith({
    "frames/home.html": frame,
    "design/.easel/look-baseline.json": '{ "kept": 2 }\n',
  });

  expect(await a.look(["frames/home.html"])).toBe(1);
  expect(a.err()).toContain("look: 1 files, 2 new findings");
});
