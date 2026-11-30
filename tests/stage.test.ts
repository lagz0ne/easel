import { createHash, randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { bunSqlite } from "@tinkered/bun/sqlite";
import { exits } from "@tinkered/cli/test";
import { createScope, operation } from "@tinkered/core";
import type { Scope } from "@tinkered/core";
import { makeTestClock, memory } from "@tinkered/core/testing";
import { afterEach, expect, test } from "vite-plus/test";

import { access } from "@/access";
import { user } from "@/access/guards.server";
import { loginOps } from "@/access/login.server";
import { accessServer } from "@/access/store.server";
import { userOps } from "@/access/users.server";
import { frames } from "@/frames";
import { framesLoads, framesOps, mayRead } from "@/frames/ops.server";
import { framesServer } from "@/frames/store.server";
import { stage } from "@/stage";
import type { StageMember } from "@/stage/contract";
import { moduleCache, stageModuleRoute, stageOps } from "@/stage/ops.server";
import { stageServer } from "@/stage/store.server";

import { until } from "./support/wait";

const closers: Array<() => unknown> = [];

afterEach(async () => {
  for (const close of closers.splice(0).reverse()) await close();
});

async function boot(file = ":memory:") {
  const out: string[] = [];
  const stdout = { write: (chunk: string) => out.push(chunk) };
  const server = await createScope({
    clock: makeTestClock({ now: 1_800_000_000_000 }),
    capsules: [
      exits({ file: process.env.TINKER_EXITS }),
      bunSqlite({ file }),
      accessServer({ mode: "approve", origin: null, stdout, trusted: [], durable: false }),
      framesServer({ stdout }),
      stageServer,
      access.login({ implement: loginOps }),
      access.user({ implement: userOps, onStart: [user] }),
      frames.api({ implement: framesOps, onStart: [user] }),
      frames.board({ serve: true, load: framesLoads, onStart: [mayRead] }),
      stage.api({ implement: stageOps, onStart: [user] }),
      stage.board({ serve: true, onStart: [user] }),
      memory.server({
        services: [access.login, access.user, frames.api, frames.board, stage.api, stage.board],
      }),
    ],
  }).ready;
  closers.push(() => server.close());
  return { server, setupCode: () => /setup code: (\S+)/.exec(out.join(""))?.[1] ?? "" };
}

async function client(server: Scope.Handle, token?: string) {
  const meta = operation({
    label: "test.stageMeta",
    run: async (): Promise<Record<string, string>> =>
      token ? { authorization: `Bearer ${token}` } : {},
  });
  const scope = await createScope({
    capsules: [
      exits({ file: process.env.TINKER_EXITS }),
      memory.client({ peer: server, headers: { "x-easel-peer": "198.51.100.1" }, meta }),
      access.login({ remote: memory.client }),
      frames.api({ remote: memory.client }),
      stage.api({ remote: memory.client }),
      stage.board({ read: memory.client }),
    ],
  }).ready;
  closers.push(() => scope.close());
  return scope;
}

async function easel(file?: string) {
  const srv = await boot(file);
  const text = randomBytes(32).toString("base64url");
  const digest = createHash("sha256").update(text).digest("hex");
  const login = await client(srv.server);
  await login.run(access.login["login.setup"], {
    input: { name: "ann", code: srv.setupCode(), digest },
  });

  const scope = await client(srv.server, text);
  await scope.run(frames.api["canvas.create"], { input: { name: "ia" } });
  return { ...srv, scope, text };
}

const code = (text: string) => ({
  name: createHash("sha256").update(text).digest("hex"),
  code: text,
});

const home = code("export const screen = 'home';");

const signIn = code("export const screen = 'sign-in';");

function member(key: string, extra: Partial<StageMember> = {}): StageMember {
  return {
    key,
    screen: "home",
    state: "shown",
    role: "owner",
    note: "",
    width: 1024,
    height: 768,
    page: "First visit",
    pageOrder: 0,
    section: "Home",
    sectionOrder: 0,
    order: 0,
    module: home.name,
    replies: {},
    ...extra,
  };
}

const write = (
  extra: Partial<Parameters<(typeof stage.api)["stage.apply"]["run"]>[0]["input"]> = {},
) => ({
  canvas: "ia",
  base: 0,
  set: [member("owner.home"), member("newcomer.home", { role: "newcomer", order: 1 })],
  drop: [],
  allowDrop: false,
  modules: [home],
  ...extra,
});

test("a first stage write sets each member, keeps its module, and gives rev 1", async () => {
  const { scope } = await easel();
  const before = await scope.run(stage.api["stage.heads"], { input: { canvas: "ia" } });
  expect(before).toEqual({ rev: 0, hashes: {} });
  expect(await scope.run(stage.api["stage.missing"], { input: { names: [home.name] } })).toEqual({
    missing: [home.name],
  });

  const answer = await scope.run(stage.api["stage.apply"], { input: write() });
  expect(answer).toEqual({ kind: "applied", rev: 1, set: 2, dropped: 0, modules: 1 });

  const after = await scope.run(stage.api["stage.heads"], { input: { canvas: "ia" } });
  expect(after.rev).toBe(1);
  expect(Object.keys(after.hashes).sort()).toEqual(["newcomer.home", "owner.home"]);
  expect(await scope.run(stage.api["stage.missing"], { input: { names: [home.name] } })).toEqual({
    missing: [],
  });
});

test("a stage write with no change answers same and keeps the rev", async () => {
  const { scope } = await easel();
  await scope.run(stage.api["stage.apply"], { input: write() });
  const again = await scope.run(stage.api["stage.apply"], {
    input: write({ base: 1, modules: [] }),
  });
  expect(again).toEqual({ kind: "same", rev: 1 });

  const heads = await scope.run(stage.api["stage.heads"], { input: { canvas: "ia" } });
  expect(heads.rev).toBe(1);
});

test("a second stage write sets only the changed member", async () => {
  const { scope } = await easel();
  await scope.run(stage.api["stage.apply"], { input: write() });
  const changed = write({
    base: 1,
    modules: [],
    set: [
      member("owner.home", { note: "two canvases" }),
      member("newcomer.home", { role: "newcomer", order: 1 }),
    ],
  });
  expect(await scope.run(stage.api["stage.apply"], { input: changed })).toEqual({
    kind: "applied",
    rev: 2,
    set: 1,
    dropped: 0,
    modules: 0,
  });
});

test("a stage write on an old rev answers changed and writes nothing", async () => {
  const { scope } = await easel();
  await scope.run(stage.api["stage.apply"], { input: write() });
  const old = write({ base: 0, set: [member("owner.home", { note: "late" })] });
  expect(await scope.run(stage.api["stage.apply"], { input: old })).toEqual({
    kind: "changed",
    rev: 1,
  });

  const heads = await scope.run(stage.api["stage.heads"], { input: { canvas: "ia" } });
  expect(heads.rev).toBe(1);
});

test("a drop of a stage key needs allowDrop: keyGone, then applied", async () => {
  const { scope } = await easel();
  await scope.run(stage.api["stage.apply"], { input: write() });
  const drop = write({
    base: 1,
    modules: [],
    set: [member("owner.home")],
    drop: ["newcomer.home"],
  });
  expect(await scope.run(stage.api["stage.apply"], { input: drop })).toEqual({
    kind: "keyGone",
    keys: ["newcomer.home"],
  });

  expect(
    await scope.run(stage.api["stage.apply"], { input: { ...drop, allowDrop: true } }),
  ).toEqual({ kind: "applied", rev: 2, set: 0, dropped: 1, modules: 0 });

  const heads = await scope.run(stage.api["stage.heads"], { input: { canvas: "ia" } });
  expect(Object.keys(heads.hashes)).toEqual(["owner.home"]);
});

test("a member of a module that the server does not have answers noModule", async () => {
  const { scope } = await easel();
  const lost = write({ modules: [], set: [member("owner.sign-in", { module: signIn.name })] });
  expect(await scope.run(stage.api["stage.apply"], { input: lost })).toEqual({
    kind: "noModule",
    names: [signIn.name],
  });
});

test("a module whose name is not the hash of its code answers badModule", async () => {
  const { scope } = await easel();
  const forged = write({ modules: [{ name: home.name, code: "export const screen = 'other';" }] });
  expect(await scope.run(stage.api["stage.apply"], { input: forged })).toEqual({
    kind: "badModule",
    names: [home.name],
  });
});

test("a stage write on a canvas that does not exist answers noCanvas", async () => {
  const { scope } = await easel();
  expect(await scope.run(stage.api["stage.apply"], { input: write({ canvas: "nope" }) })).toEqual({
    kind: "noCanvas",
    canvas: "nope",
  });
});

test("a call with no sign-in is refused", async () => {
  const { server } = await easel();
  const nobody = await client(server);
  await expect(
    nobody.run(stage.api["stage.heads"], { input: { canvas: "ia" } }),
  ).rejects.toMatchObject({ fault: "refused" });
});

test("an open page reads the page list, then the light frames of one page only", async () => {
  const { scope } = await easel();
  const pages = scope.resolve(stage.board.stagePages.where({ canvas: "ia" }));
  const first = scope.resolve(stage.board.stageFrames.where({ canvas: "ia", page: "First visit" }));
  closers.push(
    pages.watch(() => undefined),
    first.watch(() => undefined),
  );
  const later = member("owner.texts", { page: "Texts", pageOrder: 1 });
  await scope.run(stage.api["stage.apply"], { input: write({ set: [...write().set, later] }) });

  await until(
    "2 pages",
    () => pages.get().length === 2,
    () => pages.get(),
  );
  expect(pages.get().map(({ page, order, frames }) => ({ page, order, frames }))).toEqual([
    { page: "First visit", order: 0, frames: 2 },
    { page: "Texts", order: 1, frames: 1 },
  ]);
  await until(
    "2 frames of First visit",
    () => first.get().length === 2,
    () => first.get(),
  );
  expect(first.get().every((one) => !("replies" in one) && !("value" in one))).toBe(true);
});

test("a frame in view gets its answer by one call; a stage key that is gone answers gone", async () => {
  const { scope } = await easel();
  const withAnswer = member("owner.home", {
    value: { kind: "list" },
    replies: { "users.me": [{ name: "ann" }] },
  });
  await scope.run(stage.api["stage.apply"], { input: write({ set: [withAnswer] }) });
  const heads = await scope.run(stage.api["stage.heads"], { input: { canvas: "ia" } });

  expect(
    await scope.run(stage.api["stage.answer"], { input: { canvas: "ia", key: "owner.home" } }),
  ).toEqual({
    kind: "found",
    hash: heads.hashes["owner.home"],
    value: { kind: "list" },
    replies: { "users.me": [{ name: "ann" }] },
  });
  expect(
    await scope.run(stage.api["stage.answer"], { input: { canvas: "ia", key: "nobody.home" } }),
  ).toEqual({
    kind: "gone",
  });
});

test("an open page gets each changed frame, and loses each dropped or moved one", async () => {
  const { scope } = await easel();
  const pages = scope.resolve(stage.board.stagePages.where({ canvas: "ia" }));
  const first = scope.resolve(stage.board.stageFrames.where({ canvas: "ia", page: "First visit" }));
  const texts = scope.resolve(stage.board.stageFrames.where({ canvas: "ia", page: "Texts" }));
  closers.push(
    pages.watch(() => undefined),
    first.watch(() => undefined),
    texts.watch(() => undefined),
  );
  await scope.run(stage.api["stage.apply"], { input: write() });
  await until(
    "2 frames on the page",
    () => first.get().length === 2,
    () => first.get(),
  );

  const next = write({
    base: 1,
    modules: [],
    set: [member("owner.home", { page: "Texts", pageOrder: 1, note: "moved" })],
    drop: ["newcomer.home"],
    allowDrop: true,
  });
  await scope.run(stage.api["stage.apply"], { input: next });

  await until(
    "an empty First visit",
    () => first.get().length === 0,
    () => first.get(),
  );
  await until(
    "the moved frame on Texts",
    () => texts.get()[0]?.note === "moved",
    () => texts.get(),
  );
  await until(
    "only the page Texts",
    () => pages.get().length === 1 && pages.get()[0]?.page === "Texts",
    () => pages.get(),
  );
});

test("the server keeps the stage across a restart", async () => {
  const dir = await mkdtemp(join(tmpdir(), "stage-"));
  closers.push(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, "easel.db");
  const first = await easel(file);
  await first.scope.run(stage.api["stage.apply"], { input: write() });
  const heads = await first.scope.run(stage.api["stage.heads"], { input: { canvas: "ia" } });
  for (const close of closers.splice(1).reverse()) await close();

  const again = await boot(file);
  const scope = await client(again.server, first.text);
  expect(await scope.run(stage.api["stage.heads"], { input: { canvas: "ia" } })).toEqual(heads);
  const part = scope.resolve(stage.board.stageFrames.where({ canvas: "ia", page: "First visit" }));
  closers.push(part.watch(() => undefined));
  await until(
    "2 frames after the restart",
    () => part.get().length === 2,
    () => part.get(),
  );
  expect(
    await scope.run(stage.api["stage.apply"], { input: write({ base: 1, modules: [] }) }),
  ).toEqual({
    kind: "same",
    rev: 1,
  });
});

test("a stage module is served by its name, immutable, to any origin", async () => {
  const { scope, server } = await easel();
  await scope.run(stage.api["stage.apply"], { input: write() });
  const found = await server.run(stageModuleRoute, { input: { name: home.name } });
  expect(found.status).toBe(200);
  expect(found.headers.get("Cache-Control")).toBe(moduleCache);
  expect(found.headers.get("Access-Control-Allow-Origin")).toBe("*");
  expect(await found.text()).toBe(home.code);

  const unknown = await server.run(stageModuleRoute, { input: { name: signIn.name } });
  expect(unknown.status).toBe(404);
  const wrong = await server.run(stageModuleRoute, { input: { name: "../etc" } });
  expect(wrong.status).toBe(404);
});
