import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import { afterEach, expect, test } from "vite-plus/test";

import { cli } from "@/cli";
import { designHome, designRun } from "@/cli/design";
import type { OptionCommand } from "@/cli/option";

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

const tsconfig = {
  compilerOptions: {
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    module: "preserve",
    target: "es2022",
  },
  include: ["src", "cmds"],
};

async function repo() {
  const root = mkdtempSync(join(tmpdir(), "easel-cli-option-check-"));
  closers.push(() => rmSync(root, { recursive: true, force: true }));
  const app = join(root, "apps", "app");
  await git(root, "init", "-q", "-b", "main");

  await Bun.write(join(app, "tsconfig.json"), JSON.stringify(tsconfig));
  await Bun.write(
    join(app, "src", "admin", "contract.ts"),
    "export type Person = { name: string };\n",
  );
  await Bun.write(join(app, "src", "count.ts"), "export const count: number = 1;\n");
  await Bun.write(
    join(app, "cmds", "server.ts"),
    'import type { Person } from "../src/admin/contract";\n\nexport const one: Person = { name: "a" };\n',
  );
  await Bun.write(
    join(app, "cmds", "pages.ts"),
    'import { files } from "./files.gen";\n\nexport const pages = files;\n',
  );
  await Bun.write(join(root, ".gitignore"), "node_modules\n");
  await Bun.write(join(root, "package.json"), '{ "name": "root", "private": true }\n');
  await Bun.write(join(app, "package.json"), '{ "name": "app", "private": true }\n');

  symlinkSync(join(process.cwd(), "node_modules"), join(root, "node_modules"));
  await git(root, "add", "-A");
  expect((await git(root, "commit", "-q", "-m", "start")).exit).toBe(0);
  return { root, app, options: join(app, "design", "options") };
}

async function easel(home: string) {
  const out: string[] = [];
  const scope = await createScope({
    tags: [designHome(home)],
    capsules: [
      exits({ file: process.env.TINKER_EXITS }),
      cli({
        stdout: { write: (chunk: string) => out.push(chunk) },
        stderr: { write: (chunk: string) => out.push(chunk) },
        json: false,
        server: "https://easel.test",
        hosts: join(home, "hosts.json"),
      }),
    ],
  }).ready;
  closers.push(() => scope.close());

  return {
    run: (act: OptionCommand) => scope.run(designRun, { input: { kind: "option", act } }),
    out: () => out.splice(0).join(""),
  };
}

test("easel option check on an option that changes a contract lists the owed server file, and passes", async () => {
  const { app, options } = await repo();
  const easelIn = await easel(app);
  await easelIn.run({ kind: "new", name: "place" });
  await easelIn.run({
    kind: "take",
    name: "place",
    paths: ["src/admin/contract.ts"],
    remove: false,
  });
  const contract = join(options, "place", "apps", "app", "src", "admin", "contract.ts");
  await Bun.write(contract, "export type Person = { name: string; place: string };\n");
  easelIn.out();

  expect(await easelIn.run({ kind: "check", name: "place" })).toBe(0);
  const text = easelIn.out();
  expect(text).toContain(
    "owed: 1 files outside the option that delivery must change\n  apps/app/cmds/server.ts\n",
  );
  expect(text).toContain("src: 1 type errors without the option, not counted\n");
  expect(text).toContain("easel option check place: OK");

  const merged = join(app, "design", ".easel", "merged", "place");
  expect(
    await Bun.file(join(merged, "apps", "app", "src", "admin", "contract.ts")).text(),
  ).toContain("place: string");
  const saved = await Bun.file(join(app, "design", ".easel", "options", "place.json")).json();
  expect(saved).toEqual({ name: "place", findings: [], owed: ["apps/app/cmds/server.ts"] });
}, 120_000);

test("easel option check fails on a type error in a file of the option, and on a file that is behind src", async () => {
  const { root, app, options } = await repo();
  const easelIn = await easel(app);
  await easelIn.run({ kind: "new", name: "bad" });
  await easelIn.run({ kind: "take", name: "bad", paths: ["src/count.ts"], remove: false });
  await Bun.write(
    join(options, "bad", "apps", "app", "src", "count.ts"),
    'export const count: number = "one";\n',
  );

  await Bun.write(join(app, "src", "count.ts"), "export const count: number = 2;\n");
  expect((await git(root, "commit", "-q", "-am", "src moves on")).exit).toBe(0);
  easelIn.out();

  expect(await easelIn.run({ kind: "check", name: "bad" })).toBe(1);
  const text = easelIn.out();
  expect(text).toContain(
    "apps/app/src/count.ts easel/behind bad: src changed this file after the option took it;",
  );
  expect(text).toContain("  fix: easel option merge bad");
  expect(text).toMatch(/apps\/app\/src\/count\.ts:1 easel\/option-types TS2322: /);
  expect(text).toContain("owed: none");
  expect(text).toContain("easel option check bad: 2 findings");
}, 120_000);

test("easel option check reads a workspace package of the option, not the one of the repo", async () => {
  const { root, app, options } = await repo();
  const words = join(root, "packages", "words");
  await Bun.write(join(words, "package.json"), '{ "name": "@t/words", "types": "./index.ts" }\n');
  await Bun.write(join(words, "index.ts"), 'export type Word = "a";\n');
  await Bun.write(
    join(app, "src", "word.ts"),
    'import type { Word } from "@t/words";\n\nexport const word: Word = "a";\n',
  );
  mkdirSync(join(app, "node_modules", "@t"), { recursive: true });
  symlinkSync("../../../../packages/words", join(app, "node_modules", "@t", "words"));
  await git(root, "add", "-A");
  expect((await git(root, "commit", "-q", "-m", "words")).exit).toBe(0);

  const easelIn = await easel(app);
  await easelIn.run({ kind: "new", name: "more" });
  const paths = ["src/word.ts", "../../packages/words/index.ts"];
  await easelIn.run({ kind: "take", name: "more", paths, remove: false });
  await Bun.write(
    join(options, "more", "packages", "words", "index.ts"),
    'export type Word = "a" | "b";\n',
  );
  await Bun.write(
    join(options, "more", "apps", "app", "src", "word.ts"),
    'import type { Word } from "@t/words";\n\nexport const word: Word = "b";\n',
  );
  easelIn.out();

  const exit = await easelIn.run({ kind: "check", name: "more" });
  expect(easelIn.out()).toContain("easel option check more: OK");
  expect(exit).toBe(0);
}, 120_000);

test("easel option check keeps design/.easel out of git and out of the next merged tree", async () => {
  const { root, app } = await repo();
  const easelIn = await easel(app);
  await easelIn.run({ kind: "new", name: "twice" });
  await easelIn.run({ kind: "take", name: "twice", paths: ["src/count.ts"], remove: false });

  expect(await easelIn.run({ kind: "check", name: "twice" })).toBe(0);
  expect(await easelIn.run({ kind: "check", name: "twice" })).toBe(0);
  const merged = join(app, "design", ".easel", "merged", "twice", "apps", "app");
  expect(await Bun.file(join(merged, "design", ".easel", "options", "twice.json")).exists()).toBe(
    false,
  );
  expect((await git(root, "status", "--porcelain")).text).not.toContain(".easel");
}, 120_000);

test("easel option check names a file that src removed after the option took it", async () => {
  const { root, app } = await repo();
  const easelIn = await easel(app);
  await easelIn.run({ kind: "new", name: "gone" });
  await easelIn.run({ kind: "take", name: "gone", paths: ["src/count.ts"], remove: false });

  await git(root, "rm", "-q", "apps/app/src/count.ts");
  expect((await git(root, "commit", "-q", "-m", "src drops count")).exit).toBe(0);
  easelIn.out();

  expect(await easelIn.run({ kind: "check", name: "gone" })).toBe(1);
  expect(easelIn.out()).toContain(
    "apps/app/src/count.ts easel/behind gone: src changed this file after the option took it; src has no such file",
  );
}, 120_000);
