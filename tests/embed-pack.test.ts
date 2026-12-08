import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, expect, test } from "vite-plus/test";

const closers: Array<() => unknown> = [];

const packWindowMs = 60_000;

afterEach(() => {
  for (const close of closers.splice(0).reverse()) close();
});

function packed() {
  const out = mkdtempSync(join(tmpdir(), "easel-pack-"));
  closers.push(() => rmSync(out, { recursive: true, force: true }));
  const run = Bun.spawnSync(["bash", "scripts/embed-pack.sh", out]);
  return { out, run, pkg: join(out, "easel") };
}

test(
  "the pack gives easel/vite, easel/embed, easel/frame, the CLI and the stage bin, with the core of the app as a peer",
  async () => {
    const { run, pkg } = packed();

    expect(run.exitCode).toBe(0);
    expect(run.stdout.toString().trim()).toMatch(/easel-0\.0\.0-([0-9a-f]+|local)\.tgz$/);
    const manifest = await Bun.file(join(pkg, "package.json")).json();
    expect(manifest.exports).toEqual({
      "./vite": "./src/embed/vite.js",
      "./embed": "./src/embed/layers.ts",
      "./frame": "./src/embed/frame.tsx",
    });
    expect(manifest.bin).toEqual({
      easel: "./bin/easel.js",
      "easel-annotations": "./bin/easel-annotations.js",
      "easel-check": "./bin/easel-check.js",
    });
    expect(manifest.peerDependencies).toEqual({ "@tinkered/core": ">=0.36.12 <0.38" });
    expect(Object.keys(manifest.dependencies).sort()).toEqual([
      "lightningcss",
      "oxc-parser",
      "zod",
    ]);
  },
  packWindowMs,
);

test(
  "the packed plugin and CLI have no @/ import, only the CLI entry has a shebang, and the CLI runs",
  async () => {
    const { pkg } = packed();

    const plugin = await Bun.file(join(pkg, "src", "embed", "vite.js")).text();
    expect(plugin).not.toMatch(/from "@\//);

    const bin = join(pkg, "bin");
    const chunks = readdirSync(bin).filter(
      (name) => !["easel.js", "easel-annotations.js", "easel-check.js"].includes(name),
    );
    const heads = await Promise.all(
      chunks.map(async (name) => (await Bun.file(join(bin, name)).text()).startsWith("#!")),
    );
    expect(heads.every((shebang) => !shebang)).toBe(true);
    expect((await Bun.file(join(bin, "easel.js")).text()).startsWith("#!/usr/bin/env bun\n")).toBe(
      true,
    );

    const help = Bun.spawnSync([process.execPath, join(bin, "easel.js"), "--help"]);
    expect(help.exitCode).toBe(0);
    expect(help.stdout.toString()).toContain("easel annotations check");
    expect(help.stdout.toString()).toContain("easel check ");
  },
  packWindowMs,
);

test(
  "the pack holds the integration guide as its README, so an agent in the app finds it in node_modules/easel",
  async () => {
    const { run, pkg } = packed();

    expect(run.exitCode).toBe(0);
    const readme = await Bun.file(join(pkg, "README.md")).text();
    expect(readme).toBe(await Bun.file("docs/embed-guide.md").text());
  },
  packWindowMs,
);

test(
  "the pack with no out folder prints its usage and exits 64",
  () => {
    const run = Bun.spawnSync(["bash", "scripts/embed-pack.sh"]);

    expect(run.exitCode).toBe(64);
    expect(run.stdout.toString()).toContain("usage: scripts/embed-pack.sh <out-dir>");
  },
  packWindowMs,
);
