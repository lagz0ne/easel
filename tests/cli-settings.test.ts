import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { bunSqlite } from "@tinkered/bun/sqlite";
import { exits } from "@tinkered/cli/test";
import { createScope, operation } from "@tinkered/core";
import type { Tag } from "@tinkered/core";
import { makeTestClock, memory, preset } from "@tinkered/core/testing";
import { afterEach, expect, test, vi } from "vite-plus/test";

import { routes } from "~/components/requests/index.server";

import { access } from "@/access";
import { user } from "@/access/guards.server";
import { loginOps } from "@/access/login.server";
import { accessServer } from "@/access/store.server";
import { ownerOps, userOps } from "@/access/users.server";
import { cli } from "@/cli";
import { framesRun, pictureFetch } from "@/cli/frames";
import type { FramesCommand } from "@/cli/frames";
import { callDeadline, cliDefaults, shotTries } from "@/cli/settings";
import { frames } from "@/frames";
import { framesApi } from "@/frames/contract";
import { framesLoads, framesOps, mayRead } from "@/frames/ops.server";
import { drawPage, pictureRoute, picturesServer } from "@/frames/pictures.server";
import { framesServer } from "@/frames/store.server";

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

const closers: Array<() => unknown> = [];

afterEach(async () => {
  for (const close of closers.splice(0).reverse()) await close();
});

const tick = (ms = 5) => new Promise((done) => setTimeout(done, ms));

const origin = "https://easel.test";

const lateAnswerMs = 1_000;

const lateList = operation({
  label: "test.settingsLateList",
  input: framesApi["frame.list"].input,
  run: async (_, { clock, signal }) => {
    await clock.sleep(lateAnswerMs, signal);
    return { kind: "gone" as const };
  },
});

const held = { release: () => {} };

const heldList = operation({
  label: "test.settingsHeldList",
  input: framesApi["frame.list"].input,
  run: async () => {
    await new Promise<void>((done) => (held.release = () => done()));
    return { kind: "gone" as const };
  },
});

async function boot(list = lateList) {
  const clock = makeTestClock({ now: 1_800_000_000_000 });
  const out: string[] = [];
  const stdout = { write: (chunk: string) => out.push(chunk) };
  const stop = new AbortController();
  const server = await createScope({
    clock,
    presets: [
      preset(drawPage, async (_, { input }) => new TextEncoder().encode(`webp:${input.html}`)),
    ],
    capsules: [
      exits({ file: process.env.TINKER_EXITS }),
      bunSqlite({ file: ":memory:" }),
      accessServer({ mode: "approve", origin: null, stdout, trusted: [], durable: false }),
      picturesServer({ chromium: process.execPath, database: ":memory:" }),
      framesServer({ stdout }),
      access.login({ implement: loginOps }),
      access.user({ implement: userOps, onStart: [user] }),
      access.owner({ implement: ownerOps, onStart: [user] }),
      frames.api({
        implement: { ...framesOps, "frame.list": list },
        onStart: [user],
      }),
      frames.board({ serve: true, load: framesLoads, onStart: [mayRead] }),
      memory.server({ services: [access.login, access.user, access.owner, frames.api] }),
      routes({
        stop: stop.signal,
        table: { "GET /api/pictures/{canvas}/{id}/{version}": pictureRoute },
      }),
    ],
  }).ready;
  closers.push(() => (stop.abort(), server.close()));
  const setupCode = () => /setup code: (\S+)/.exec(out.join(""))?.[1] ?? "";

  return { server, clock, setupCode };
}

type Srv = Awaited<ReturnType<typeof boot>>;

type Install = { callDeadline?: number; shotTries?: number };

async function ann(srv: Srv, tags: Tag.Bindings = [], install: Install = {}) {
  const dir = mkdtempSync(join(tmpdir(), "easel-cli-settings-"));
  closers.push(() => rmSync(dir, { recursive: true, force: true }));
  const out: string[] = [];
  const asked: string[] = [];
  const busy = async (request: Request) => {
    asked.push(request.url);
    return new Response(null, { status: 503, headers: { "Retry-After": "1" } });
  };
  const scope = await createScope({
    clock: srv.clock,
    tags: [pictureFetch(busy), tags],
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
      cli({
        stdout: { write: (chunk: string) => out.push(chunk) },
        stderr: { write: (chunk: string) => out.push(chunk) },
        json: false,
        server: origin,
        hosts: join(dir, "hosts.json"),
        ...install,
      }),
    ],
  }).ready;
  closers.push(() => scope.close());
  const run = (command: FramesCommand) => scope.run(framesRun, { input: command });

  expect(
    await scope.run(cli.run, {
      input: { kind: "login", name: "ann", setup: srv.setupCode(), noWait: false },
    }),
  ).toBe(0);
  expect(await run({ kind: "canvas new", name: "Flow" })).toBe(0);
  const page = join(dir, "one.html");
  writeFileSync(page, "<p>1</p>");
  expect(await run({ kind: "put", canvas: "flow", file: page })).toBe(0);
  const made = /[0-9a-f]{12}/.exec(out.join("").trim().split("\n").at(-1) ?? "");
  out.splice(0);

  return { id: made?.[0] ?? "", out, asked, run, file: join(dir, "shot.webp") };
}

type Ann = Awaited<ReturnType<typeof ann>>;

async function shotOnBusy(srv: Srv, a: Ann) {
  const ran = a.run({ kind: "shot", canvas: "flow", id: a.id, out: a.file });
  const state = { done: false };
  void ran.finally(() => (state.done = true));
  for (let i = 0; i < 50 && !state.done; i++) {
    await tick();
    srv.clock.advance(1_000);
  }
  return ran;
}

async function lsAnsweredLate(srv: Srv, a: Ann, deadline: number) {
  const ran = a.run({ kind: "ls", canvas: "flow" });
  await tick(50);

  srv.clock.advance(deadline);
  await tick(50);

  srv.clock.advance(lateAnswerMs);
  return { exit: await ran, printed: a.out.join("") };
}

async function lsHeldFor(srv: Srv, a: Ann, ms: number) {
  const ran = a.run({ kind: "ls", canvas: "flow" });
  await tick(50);

  srv.clock.advance(ms);
  await tick(50);

  held.release();
  return { exit: await ran, printed: a.out.join("") };
}

const busyText = (tries: number) =>
  `the server did not draw it in ${tries} tries: it is busy, or out of reach. Try again in a minute`;

test("the cli tags keep their old defaults: a call deadline of 60000 ms and 3 shot tries", () => {
  expect(cliDefaults).toEqual({ callDeadline: 60_000, shotTries: 3 });
  expect(callDeadline.def).toBe(cliDefaults.callDeadline);
  expect(shotTries.def).toBe(cliDefaults.shotTries);
});

test("with no cli tag, a shot on a busy server asks 3 times, exits 69 and says 3 tries", async () => {
  const srv = await boot();
  const a = await ann(srv);

  expect(await shotOnBusy(srv, a)).toBe(69);
  expect(a.asked).toHaveLength(3);
  expect(a.out.join("")).toContain(busyText(3));
});

test("the tag cli.shotTries at 5 makes a shot on a busy server ask 5 times, and the text says 5 tries", async () => {
  const srv = await boot();
  const a = await ann(srv, [shotTries(5)]);

  expect(await shotOnBusy(srv, a)).toBe(69);
  expect(a.asked).toHaveLength(5);
  expect(a.out.join("")).toContain(busyText(5));
});

test("the cli capsule installed with shotTries 5 and no root tag makes a shot ask 5 times", async () => {
  const srv = await boot();
  const a = await ann(srv, [], { shotTries: 5 });

  expect(await shotOnBusy(srv, a)).toBe(69);
  expect(a.asked).toHaveLength(5);
});

test("with no cli tag, an answer after 1 s comes before the deadline: ls exits 1, gone", async () => {
  const srv = await boot();
  const a = await ann(srv);

  expect(await lsAnsweredLate(srv, a, 50)).toMatchObject({ exit: 1 });
  expect(a.out.join("")).not.toContain("cannot reach");
});

test("the tag cli.callDeadline at 50 ends a call that answers after 1 s: exit 69, cannot reach, not the late answer", async () => {
  const srv = await boot();
  const a = await ann(srv, [callDeadline(50)]);

  expect(await lsAnsweredLate(srv, a, 50)).toEqual({
    exit: 69,
    printed: `cannot reach ${origin}\n`,
  });
});

test("the cli capsule installed with callDeadline 50 and no root tag ends a call that answers after 1 s with exit 69", async () => {
  const srv = await boot();
  const a = await ann(srv, [], { callDeadline: 50 });

  expect(await lsAnsweredLate(srv, a, 50)).toEqual({
    exit: 69,
    printed: `cannot reach ${origin}\n`,
  });
});

test("with no cli tag, a call is not late at 59 999 ms, and at 60 000 ms it exits 69, cannot reach", async () => {
  const before = await boot(heldList);
  const notLate = await lsHeldFor(before, await ann(before), cliDefaults.callDeadline - 1);
  expect(notLate.exit).toBe(1);
  expect(notLate.printed).not.toContain("cannot reach");

  const at = await boot(heldList);
  expect(await lsHeldFor(at, await ann(at), cliDefaults.callDeadline)).toEqual({
    exit: 69,
    printed: `cannot reach ${origin}\n`,
  });
});
