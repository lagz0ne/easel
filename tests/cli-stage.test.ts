import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { bunSqlite } from "@tinkered/bun/sqlite";
import { exits } from "@tinkered/cli/test";
import { createScope, operation } from "@tinkered/core";
import { makeTestClock, memory } from "@tinkered/core/testing";
import { afterEach, expect, test } from "vite-plus/test";
import type { z } from "zod";

import { access } from "@/access";
import { user } from "@/access/guards.server";
import { loginOps } from "@/access/login.server";
import { accessServer } from "@/access/store.server";
import { userOps } from "@/access/users.server";
import { cli } from "@/cli";
import { applyText, stageRun, stageRunner, stageTinker } from "@/cli/stage";
import type { StageCommand } from "@/cli/stage";
import { frames } from "@/frames";
import { framesOps } from "@/frames/ops.server";
import { framesServer } from "@/frames/store.server";
import { stage } from "@/stage";
import { applyOutput } from "@/stage/contract";
import { stageOps } from "@/stage/ops.server";
import { stageServer } from "@/stage/store.server";

const closers: Array<() => unknown> = [];

afterEach(async () => {
  for (const close of closers.splice(0).reverse()) await close();
});

const root = join(import.meta.dirname, "..");

const stageApp = { command: ["bun", "tests/support/stage-app.ts"], cwd: root };

async function boot() {
  const clock = makeTestClock({ now: 1_800_000_000_000 });
  const out: string[] = [];
  const stdout = { write: (chunk: string) => out.push(chunk) };
  const server = await createScope({
    clock,
    capsules: [
      exits({ file: process.env.TINKER_EXITS }),
      bunSqlite({ file: ":memory:" }),
      accessServer({ mode: "approve", origin: null, stdout, trusted: [], durable: false }),
      framesServer({ stdout }),
      stageServer,
      access.login({ implement: loginOps }),
      access.user({ implement: userOps, onStart: [user] }),
      frames.api({ implement: framesOps, onStart: [user] }),
      stage.api({ implement: stageOps, onStart: [user] }),
      memory.server({ services: [access.login, access.user, frames.api, stage.api] }),
    ],
  }).ready;
  closers.push(() => server.close());

  return { server, clock, setupCode: () => /setup code: (\S+)/.exec(out.join(""))?.[1] ?? "" };
}

const tinkerOk = { command: ["bun", "-e", "console.log('tinker check: OK')"], cwd: root };

async function easel(runner = stageApp, tinker = tinkerOk) {
  const srv = await boot();
  const dir = mkdtempSync(join(tmpdir(), "easel-cli-stage-"));
  closers.push(() => rmSync(dir, { recursive: true, force: true }));
  const out: string[] = [];
  const err: string[] = [];
  const scope = await createScope({
    clock: srv.clock,
    tags: [stageRunner(runner), stageTinker(tinker)],
    capsules: [
      exits({ file: process.env.TINKER_EXITS }),
      memory.client({
        peer: srv.server,
        headers: { "x-easel-peer": "198.51.100.1" },
        meta: cli.bearer,
      }),
      access.login({ remote: memory.client }),
      access.user({ remote: memory.client }),
      frames.api({ remote: memory.client }),
      stage.api({ remote: memory.client }),
      cli({
        stdout: { write: (chunk: string) => out.push(chunk) },
        stderr: { write: (chunk: string) => err.push(chunk) },
        json: false,
        server: "https://easel.test",
        hosts: join(dir, "hosts.json"),
      }),
    ],
  }).ready;
  closers.push(() => scope.close());

  const login = { kind: "login", name: "ann", setup: srv.setupCode(), noWait: false } as const;
  expect(await scope.run(cli.run, { input: login })).toBe(0);
  await scope.run(frames.api["canvas.create"], { input: { name: "ia" } });
  out.splice(0);

  return {
    run: (command: StageCommand) => scope.run(stageRun, { input: command }),
    heads: () => scope.run(stage.api["stage.heads"], { input: { canvas: "ia" } }),
    out: () => out.splice(0).join(""),
    err: () => err.splice(0).join(""),
  };
}

test("easel stage put sends the members and the modules one time; a second put with no change prints same", async () => {
  const a = await easel();

  expect(await a.run({ kind: "put", canvas: "ia", allowDrop: false })).toBe(0);
  expect(a.out()).toMatch(/^stage ia rev 1: \d+ set, 0 dropped, 1 modules, \d+ B\n$/);

  expect(await a.run({ kind: "put", canvas: "ia", allowDrop: false })).toBe(0);
  expect(a.out()).toBe("stage ia rev 1: same\n");
}, 120_000);

test("easel stage put --variants runs the stage app one time for each variant: the first keeps the plain keys, each other adds @ and its name", async () => {
  const a = await easel();

  const put: StageCommand = {
    kind: "put",
    canvas: "ia",
    allowDrop: false,
    variants: ["base", "long-390x844"],
  };
  expect(await a.run(put)).toBe(0);
  const set = Number(/ (\d+) set,/.exec(a.out())?.[1]);
  const keys = Object.keys((await a.heads()).hashes).sort();
  const plain = keys.filter((key) => !key.includes("@"));

  expect(plain.length).toBeGreaterThan(0);
  expect(keys.filter((key) => key.includes("@")).sort()).toEqual(
    plain.map((key) => `${key}@long-390x844`).sort(),
  );
  expect(set).toBe(keys.length);
}, 240_000);

test("easel stage check prints the result of the stage app and exits 0 when it is OK", async () => {
  const a = await easel();

  expect(await a.run({ kind: "check" })).toBe(0);
  expect(a.out()).toMatch(/^stage check: OK\n/);
}, 120_000);

test("easel stage check runs tinker check first: a red tinker check stops it with its text, and the stage app does not run", async () => {
  const red = {
    command: ["bun", "-e", "console.log('src/a.ts:1 tinker/plain a helper'); process.exit(1)"],
    cwd: root,
  };
  const loud = { command: ["bun", "-e", "console.log('the stage app ran')"], cwd: root };
  const a = await easel(loud, red);

  expect(await a.run({ kind: "check" })).toBe(1);
  expect(a.err()).toBe("src/a.ts:1 tinker/plain a helper\n");
  expect(a.out()).toBe("");
}, 120_000);

test("easel stage check <canvas> gives the stage app the keys of the last write, so each key that the layout has no more is a finding", async () => {
  const dir = mkdtempSync(join(tmpdir(), "easel-cli-stage-flag-"));
  closers.push(() => rmSync(dir, { recursive: true, force: true }));
  const ownerOnly = join(dir, "owner-only");
  const script = `if [ -e "${ownerOnly}" ]; then export STAGE_APP_ROLES=owner; fi; exec bun tests/support/stage-app.ts "$@"`;
  const a = await easel({ command: ["bash", "-c", script, "stage-app"], cwd: root });

  expect(await a.run({ kind: "put", canvas: "ia", allowDrop: false })).toBe(0);
  a.out();
  expect(await a.run({ kind: "check", canvas: "ia" })).toBe(0);
  expect(a.out()).toMatch(/^stage check: OK\n/);

  await Bun.write(ownerOnly, "");
  expect(await a.run({ kind: "check", canvas: "ia" })).toBe(1);
  expect(a.err()).toMatch(/^nobody\.sign-in\.\S+ stage\/key-gone this stage key is on the canvas/m);
}, 240_000);

test("a stage app that fails stops check and put, with its text, and sends nothing", async () => {
  const failing = {
    command: ["bun", "-e", "console.log('world stage/world the world failed'); process.exit(1)"],
    cwd: root,
  };
  const a = await easel(failing);

  expect(await a.run({ kind: "check" })).toBe(1);
  expect(a.err()).toBe("world stage/world the world failed\n");

  expect(await a.run({ kind: "put", canvas: "ia", allowDrop: false })).toBe(1);
  expect(a.err()).toBe("world stage/world the world failed\n");

  expect(await a.run({ kind: "put", canvas: "ia", allowDrop: false, variants: ["long"] })).toBe(1);
  expect(a.err()).toBe("variant long: world stage/world the world failed\n");
}, 120_000);

test("a put to a canvas that does not exist exits 1 and names the canvas", async () => {
  const a = await easel();

  expect(await a.run({ kind: "put", canvas: "nope", allowDrop: false })).toBe(1);
  expect(a.err()).toBe("stage: no canvas nope. Make it with easel canvas new.\n");
}, 120_000);

test("each refusal of a stage write has its own line and exit", async () => {
  const scope = await createScope({ capsules: [exits({ file: process.env.TINKER_EXITS })] }).ready;
  closers.push(() => scope.close());
  const text = (answer: z.infer<typeof applyOutput>) =>
    scope.run(applyText, { input: { canvas: "ia", answer, bytes: 10 } });

  expect(text({ kind: "changed", rev: 4 })).toEqual({
    exit: 1,
    text: "stage ia: another write made rev 4. Run easel stage put again.",
  });
  expect(text({ kind: "keyGone", keys: ["owner.home"] })).toEqual({
    exit: 1,
    text: "stage ia: the write drops owner.home. Put the frames back, or run easel stage put with --allow-drop.",
  });
  expect(text({ kind: "noModule", names: ["a"] }).exit).toBe(70);
  expect(text({ kind: "badModule", names: ["b"] }).text).toContain("(badModule)");
});

type Cmd = typeof import("../cmds/easel");

const easelCmd: Cmd = await import(new URL("../cmds/easel.ts", import.meta.url).href);

async function command(args: string[]) {
  const dir = mkdtempSync(join(tmpdir(), "easel-cli-stage-main-"));
  closers.push(() => rmSync(dir, { recursive: true, force: true }));
  const out: string[] = [];
  const codes: number[] = [];
  const stop = new AbortController();
  const app = await easelCmd.default({
    env: { HOME: dir },
    args,
    cwd: dir,
    signal: stop.signal,
    stdout: { write: (chunk: string) => out.push(chunk) },
    stderr: { write: (chunk: string) => out.push(chunk) },
    exit: (code) => (codes.push(code), stop.abort()),
  });
  await app.closed;

  return { code: codes[0], out: out.join("") };
}

test("the easel command reads stage check and stage put <canvas> --allow-drop; --help names them", async () => {
  const noServer = `${JSON.stringify({ usage: "no server: run `easel login <server> --name <name>`, or pass --server" })}\n`;
  for (const args of [
    ["stage", "check"],
    ["stage", "check", "ia"],
    ["stage", "put", "ia"],
    ["stage", "put", "ia", "--allow-drop"],
    ["stage", "put", "ia", "--variants", "base,long"],
  ]) {
    expect(await command([...args, "--json"])).toEqual({ code: 64, out: noServer });
  }
  expect(await command(["stage", "put", "--json"])).toEqual({
    code: 64,
    out: expect.stringMatching(/^\{"usage":"(?!no server)/),
  });

  const help = (await command(["--help"])).out;
  expect(help).toContain("  easel stage check [<canvas>]  ");
  expect(help).toContain("  easel stage put <canvas> [--allow-drop] [--variants <a,b>]\n");
});

test("the default tinker check of a stage starts the CLI with bun x, so it runs on node: Tinker 0.37 refuses Bun (ADR 0190)", async () => {
  const readTinker = operation({
    label: "test.stageTinker",
    depends: { stageTinker },
    run: ({ stageTinker }) => stageTinker,
  });
  const scope = await createScope({ capsules: [exits({ file: process.env.TINKER_EXITS })] }).ready;
  closers.push(() => scope.close());

  expect(scope.run(readTinker, {})).toEqual({ command: ["bun", "x", "tinker", "check"], cwd: "." });
});
