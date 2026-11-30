import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import type { Scope } from "@tinkered/core";
import { afterEach, beforeEach, expect, test } from "vite-plus/test";

import { stageOut } from "@/stage/contract";
import { sha256Of } from "@/stage/hash";
import { stageMain } from "@/stage/run";
import type { StageApp } from "@/stage/run";

import { app, brokenWorld, layout, noLayout, signIn } from "./support/stage-app";

let scope: Scope.Handle;

const dirs: string[] = [];

beforeEach(async () => {
  scope = await createScope({ capsules: [exits({ file: process.env.TINKER_EXITS })] }).ready;
});

afterEach(async () => {
  await scope.close();
  for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true });
});

const root = join(import.meta.dirname, "..");

async function outDir() {
  const dir = await mkdtemp(join(tmpdir(), "stage-run-"));
  dirs.push(dir);
  return dir;
}

test("a stage run records the replies of each role from the world and writes the members and the modules", async () => {
  const dir = await outDir();
  const ran = await scope.run(stageMain, { input: { root, app: app(), argv: ["--out", dir] } });
  expect(ran.exit, ran.text).toBe(0);
  expect(ran.text).toMatch(/^stage check: OK\n\d+ members, 1 modules in /);

  const out = stageOut.parse(JSON.parse(await Bun.file(join(dir, "stage.json")).text()));
  const [module = ""] = out.modules;
  const code = await Bun.file(join(dir, "m", module)).text();
  expect(scope.run(sha256Of, { input: code })).toBe(module);
  expect(await readdir(join(dir, "m"))).toEqual([module]);

  const owner = out.members.filter((member) => member.role === "owner");
  const nobody = out.members.filter((member) => member.role === "nobody");
  expect(owner.length).toBeGreaterThan(0);
  expect(nobody.length).toBe(owner.length);
  expect(out.members.every((member) => member.module === module)).toBe(true);
  expect(owner[0]?.replies["canvas.list"]).toEqual([
    { ok: true, value: { canvases: [expect.objectContaining({ name: "ia" })] } },
  ]);
  expect(nobody[0]?.replies["canvas.list"]).toEqual([
    expect.objectContaining({ ok: false, kind: "refused" }),
  ]);
  expect(owner.every((member) => member.value !== undefined)).toBe(true);
}, 120_000);

test("a stage run with no --out prints the usage and exits 2", async () => {
  const argv: string[] = [];
  const ran = await scope.run(stageMain, { input: { root, app: app(), argv } });
  expect(ran).toEqual({
    exit: 2,
    text: "Usage: bun cmds/stage.ts --out <dir> [--last <keys.json>]",
  });
});

test("with --last, each stage key of the last write that the layout has no more gives stage/key-gone; a --last file that is not a list of keys exits 2", async () => {
  const dir = await outDir();
  const last = join(dir, "last.json");
  await Bun.write(last, JSON.stringify(["owner.gone.state"]));
  const gone = await scope.run(stageMain, {
    input: { root, app: app(), argv: ["--out", dir, "--last", last] },
  });
  expect(gone.exit).toBe(1);
  expect(gone.text).toContain(
    "owner.gone.state stage/key-gone this stage key is on the canvas, and not in this layout",
  );

  await Bun.write(last, JSON.stringify({ keys: 1 }));
  const bad = await scope.run(stageMain, {
    input: { root, app: app(), argv: ["--out", dir, "--last", last] },
  });
  expect(bad).toEqual({ exit: 2, text: `stage: ${last} is not a JSON list of stage keys` });

  const missing = join(dir, "no-such.json");
  const none = await scope.run(stageMain, {
    input: { root, app: app(), argv: ["--out", dir, "--last", missing] },
  });
  expect(none.exit).toBe(2);
}, 120_000);

test("a screen with no cell, a layout that is not one, a failed world and a view that does not build each give a finding", async () => {
  const dir = await outDir();
  const run = (extra: Partial<StageApp>) =>
    scope.run(stageMain, { input: { root, app: app(extra), argv: ["--out", dir] } });

  const noCell = await run({ screens: [{ ...signIn, cell: "no.such.cell" }] });
  expect(noCell.exit).toBe(1);
  expect(noCell.text).toContain("sign-in stage/no-cell no cell no.such.cell in src/");

  const notLayout = await run({ layout: noLayout });
  expect(notLayout.text).toContain("layout stage/layout the layout operation gave no layout");

  const failed = await run({ world: brokenWorld });
  expect(failed.text).toContain(
    "world stage/world the world failed: users.add refused: name taken",
  );

  const noWorld = await run({ world: layout });
  expect(noWorld.text).toContain("world stage/world");

  const noView = await run({ screens: [{ ...signIn, view: { name: "NoSuchView", props: {} } }] });
  expect(noView.text).toContain("sign-in stage/build the view does not build");
  expect(noView.text).toContain("stage check: 1 findings.");
}, 120_000);
