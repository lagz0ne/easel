import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import { afterEach, expect, test } from "vite-plus/test";

import { cli } from "@/cli";
import { designHome, designRun } from "@/cli/design";
import type { DesignCommand } from "@/cli/design";

const closers: Array<() => unknown> = [];

afterEach(async () => {
  for (const close of closers.splice(0).reverse()) await close();
});

const gitUser = ["-c", "user.name=easel test", "-c", "user.email=easel@test.invalid"];

async function git(cwd: string, ...args: string[]) {
  const ran = Bun.spawn(["git", "-C", cwd, ...gitUser, ...args], {
    stdout: "pipe",
    stderr: "pipe",
  });
  const [text, errors, exit] = await Promise.all([
    new Response(ran.stdout).text(),
    new Response(ran.stderr).text(),
    ran.exited,
  ]);
  return { exit, text: `${text}${errors}` };
}

const startA = [
  "export function A() {",
  "  return (",
  "    <div>",
  "      <h1>Title</h1>",
  "      <p>Body</p>",
  "      <span>Foot</span>",
  "    </div>",
  "  );",
  "}",
  "",
].join("\n");

async function appRepo() {
  const repo = mkdtempSync(join(tmpdir(), "easel-cli-design-"));
  closers.push(() => rmSync(repo, { recursive: true, force: true }));

  await git(repo, "init", "-q", "-b", "main");
  await Bun.write(join(repo, "src", "a.tsx"), startA);
  await Bun.write(join(repo, "src", "b.ts"), "export const b = 1;\n");

  await git(repo, "add", "-A");
  expect((await git(repo, "commit", "-q", "-m", "start")).exit).toBe(0);
  return repo;
}

async function easel(home: string) {
  const out: string[] = [];
  const err: string[] = [];
  const scope = await createScope({
    tags: [designHome(home)],
    capsules: [
      exits({ file: process.env.TINKER_EXITS }),
      cli({
        stdout: { write: (chunk: string) => out.push(chunk) },
        stderr: { write: (chunk: string) => err.push(chunk) },
        json: false,
        server: "https://easel.test",
        hosts: join(home, "hosts.json"),
      }),
    ],
  }).ready;
  closers.push(() => scope.close());

  return {
    run: (command: DesignCommand) => scope.run(designRun, { input: command }),
    out: () => out.splice(0).join(""),
    err: () => err.splice(0).join(""),
  };
}

const copySrc: DesignCommand = { kind: "copy", paths: ["src"], force: false };

test("easel copy keeps the base commit, and easel patch of a copy with no edit gives 0 files", async () => {
  const repo = await appRepo();
  const head = (await git(repo, "rev-parse", "HEAD")).text.trim();
  const a = await easel(repo);

  expect(await a.run(copySrc)).toBe(0);
  expect(a.out()).toBe(`copy: 1 path at ${head.slice(0, 8)}\n`);
  expect(await Bun.file(join(repo, "design", "base.json")).json()).toEqual({
    commit: head,
    paths: ["src"],
  });
  expect(await Bun.file(join(repo, "design", "copy", "src", "a.tsx")).text()).toBe(startA);

  expect(await a.run({ kind: "patch" })).toBe(0);
  expect(a.out()).toBe("patch: 0 files, 0 bytes\n");
  expect(await Bun.file(join(repo, "design", "out.patch")).text()).toBe("");
  expect((await git(repo, "worktree", "list")).text.trim().split("\n")).toHaveLength(1);
}, 60_000);

test("easel patch takes out each data-easel-id, and git apply -3 accepts the patch on a later src", async () => {
  const repo = await appRepo();
  const a = await easel(repo);
  expect(await a.run(copySrc)).toBe(0);
  a.out();

  const copied = join(repo, "design", "copy", "src", "a.tsx");
  const edited = startA
    .replace("<div>", '<div data-easel-id="0a1b2c3d">')
    .replace("<h1>Title</h1>", '<h1 data-easel-id="4e5f6a7b">New title</h1>');
  await Bun.write(copied, edited);

  expect(await a.run({ kind: "patch" })).toBe(0);
  expect(a.out()).toMatch(/^patch: 1 files, \d+ bytes\n {2}src\/a\.tsx\n$/);
  const patch = await Bun.file(join(repo, "design", "out.patch")).text();
  expect(patch).toContain("+      <h1>New title</h1>");
  expect(patch).not.toContain("data-easel-id");
  expect(await Bun.file(join(repo, "src", "a.tsx")).text()).toBe(startA);

  await Bun.write(
    join(repo, "src", "a.tsx"),
    startA.replace("<span>Foot</span>", "<span>Foot 2</span>"),
  );
  await git(repo, "add", "src/a.tsx");
  expect((await git(repo, "commit", "-q", "-m", "later")).exit).toBe(0);
  const check = await git(repo, "apply", "-3", "--check", join(repo, "design", "out.patch"));
  expect(check).toEqual({ exit: 0, text: expect.any(String) });
  expect((await git(repo, "worktree", "list")).text.trim().split("\n")).toHaveLength(1);
}, 60_000);

test("easel copy refuses when the copy has changes that no patch holds; a patch or --force lets it copy again", async () => {
  const repo = await appRepo();
  const a = await easel(repo);
  expect(await a.run(copySrc)).toBe(0);
  a.out();

  const copied = join(repo, "design", "copy", "src", "b.ts");
  await Bun.write(copied, "export const b = 2;\n");
  expect(await a.run(copySrc)).toBe(1);
  expect(a.err()).toBe(
    "the copy has 1 changed files that no patch holds. Run easel patch first, or easel copy --force.\n",
  );
  expect(await Bun.file(copied).text()).toBe("export const b = 2;\n");

  expect(await a.run({ kind: "patch" })).toBe(0);
  a.out();
  expect(await a.run(copySrc)).toBe(0);
  expect(await Bun.file(copied).text()).toBe("export const b = 1;\n");
  a.out();

  await Bun.write(copied, "export const b = 3;\n");
  expect(await a.run({ ...copySrc, force: true })).toBe(0);
  expect(a.out()).toMatch(/^copy: 1 path at [0-9a-f]{8}\n$/);
  expect(await Bun.file(copied).text()).toBe("export const b = 1;\n");
}, 60_000);

test("easel patch with no design/base.json refuses and names easel copy", async () => {
  const repo = await appRepo();
  const a = await easel(repo);

  expect(await a.run({ kind: "patch" })).toBe(1);
  expect(a.err()).toBe("no design/base.json. Run easel copy first.\n");
  expect(await Bun.file(join(repo, "design", "out.patch")).exists()).toBe(false);
}, 60_000);

test("easel copy refuses a path that the app does not have, and a folder outside git", async () => {
  const repo = await appRepo();
  const a = await easel(repo);

  expect(await a.run({ kind: "copy", paths: ["src", "web"], force: false })).toBe(1);
  expect(a.err()).toBe(`copy: no web in ${repo}. Name the paths of the frontend of the app.\n`);
  expect(await Bun.file(join(repo, "design", "base.json")).exists()).toBe(false);

  const loose = mkdtempSync(join(tmpdir(), "easel-cli-design-loose-"));
  closers.push(() => rmSync(loose, { recursive: true, force: true }));
  const b = await easel(loose);
  expect(await b.run(copySrc)).toBe(1);
  expect(b.err()).toBe(
    `copy: ${loose} is not in a git repo with a commit. Run easel copy in the folder of the app.\n`,
  );
}, 60_000);

test("easel ids writes ids on the host elements of the copy one time, and easel patch takes them out again", async () => {
  const repo = await appRepo();
  const a = await easel(repo);

  expect(await a.run({ kind: "ids" })).toBe(1);
  expect(a.err()).toBe("no design/copy. Run easel copy first.\n");

  expect(await a.run(copySrc)).toBe(0);
  a.out();
  expect(await a.run({ kind: "ids" })).toBe(0);
  expect(a.out()).toBe("ids: 4 elements in 1 files\n");
  const marked = await Bun.file(join(repo, "design", "copy", "src", "a.tsx")).text();
  expect(marked.match(/ data-easel-id="[0-9a-f]{8}"/g)).toHaveLength(4);

  expect(await a.run({ kind: "ids" })).toBe(0);
  expect(a.out()).toBe("ids: 0 elements in 0 files\n");
  expect(await Bun.file(join(repo, "design", "copy", "src", "a.tsx")).text()).toBe(marked);

  expect(await a.run({ kind: "patch" })).toBe(0);
  expect(a.out()).toBe("patch: 0 files, 0 bytes\n");
}, 60_000);

type Cmd = typeof import("../cmds/easel");

const easelCmd: Cmd = await import(new URL("../cmds/easel.ts", import.meta.url).href);

async function command(args: string[]) {
  const dir = mkdtempSync(join(tmpdir(), "easel-cli-design-main-"));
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

test("the easel command reads copy <path>... --force and patch with no server; --help names them", async () => {
  const noServer = `${JSON.stringify({ usage: "no server: run `easel login <server> --name <name>`, or pass --server" })}\n`;
  for (const args of [
    ["copy", "src"],
    ["copy", "src", "tinker", "--force"],
    ["patch"],
    ["ids"],
    ["fixture", "list"],
    ["fixture", "check"],
    ["fixture", "new", "cards", "--api", "@/cards#cardApi"],
  ]) {
    const ran = await command([...args, "--json"]);
    expect(ran.code).not.toBe(64);
    expect(ran.out).not.toContain("no server");
  }
  expect(await command(["next", "--json"])).toEqual({ code: 64, out: noServer });
  expect(await command(["copy", "--json"])).toEqual({
    code: 64,
    out: expect.stringMatching(/^\{"usage":"(?!no server)/),
  });

  const help = (await command(["--help"])).out;
  expect(help).toContain("  easel copy <path>... [--force]  ");
  expect(help).toContain("  easel patch  ");
  expect(help).toContain("  easel ids  ");
  expect(help).toContain("  easel fixture check  ");
});
