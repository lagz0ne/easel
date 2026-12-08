import { mkdtempSync, rmSync, symlinkSync } from "node:fs";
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

const contract = [
  'import { rpc } from "@tinkered/core";',
  'import { z } from "zod";',
  "",
  "export const adminApi = rpc({",
  '  "admin.list": {',
  "    input: z.object({}),",
  '    output: z.discriminatedUnion("kind", [',
  '      z.object({ kind: z.literal("list"), people: z.array(z.object({ email: z.string() })) }),',
  '      z.object({ kind: z.literal("refused") }),',
  "    ]),",
  "  },",
  "});",
  "",
].join("\n");

const tsconfig = {
  compilerOptions: { strict: true, noEmit: true, skipLibCheck: true, module: "preserve" },
  include: ["src", "cmds"],
};

async function repo() {
  const root = mkdtempSync(join(tmpdir(), "easel-cli-option-show-"));
  closers.push(() => rmSync(root, { recursive: true, force: true }));
  const app = join(root, "apps", "app");
  await git(root, "init", "-q", "-b", "main");

  await Bun.write(join(app, "tsconfig.json"), JSON.stringify(tsconfig));
  await Bun.write(join(app, "src", "admin", "contract.ts"), contract);
  await Bun.write(
    join(app, "src", "ui", "organisms", "table", "Table.tsx"),
    "export const Table = () => <table />;\n",
  );
  await Bun.write(
    join(app, "src", "admin", "admin.tsx"),
    'import { Table } from "../ui/organisms/table/Table";\n\nexport const Admin = () => <Table />;\n',
  );
  await Bun.write(
    join(app, "src", "admin", "about.tsx"),
    "export const About = () => <p>Table</p>;\n",
  );
  await Bun.write(join(root, ".gitignore"), "node_modules\n");
  symlinkSync(join(process.cwd(), "node_modules"), join(root, "node_modules"));

  await git(root, "add", "-A");
  expect((await git(root, "commit", "-q", "-m", "start")).exit).toBe(0);
  return { root, app, options: join(app, "design", "options") };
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
    run: (act: OptionCommand) => scope.run(designRun, { input: { kind: "option", act } }),
    out: () => out.splice(0).join(""),
    err: () => err.splice(0).join(""),
  };
}

test("easel option show lists each field of a contract that the option adds or removes, from its JSON schema", async () => {
  const { app, options } = await repo();
  const easelIn = await easel(app);
  await easelIn.run({ kind: "new", name: "place" });
  await easelIn.run({
    kind: "take",
    name: "place",
    paths: ["src/admin/contract.ts"],
    remove: false,
  });
  await Bun.write(
    join(options, "place", "apps", "app", "src", "admin", "contract.ts"),
    contract.replace("email: z.string()", "place: z.string()"),
  );
  easelIn.out();

  expect(await easelIn.run({ kind: "show", name: "place" })).toBe(0);
  const text = easelIn.out();
  expect(text).toContain(
    "  data         changed +1 -1  apps/app/src/admin/contract.ts\n      + admin.list output<list>.people[].place:string\n      - admin.list output<list>.people[].email:string\n",
  );
  expect(text).toContain("owed: not known: run easel option check place\n");
}, 60_000);

test("easel option show says when the contract of an option does not load", async () => {
  const { app, options } = await repo();
  const easelIn = await easel(app);
  await easelIn.run({ kind: "new", name: "broken" });
  const paths = ["src/admin/contract.ts"];
  await easelIn.run({ kind: "take", name: "broken", paths, remove: false });
  await Bun.write(
    join(options, "broken", "apps", "app", "src", "admin", "contract.ts"),
    'import { shape } from "./no-such-file";\n\nexport const adminApi = shape;\n',
  );
  easelIn.out();

  expect(await easelIn.run({ kind: "show", name: "broken" })).toBe(0);
  expect(easelIn.out()).toContain("      fields: the contract does not load: ");
}, 60_000);

test("easel option show names the files that use a file of the design system", async () => {
  const { app, options } = await repo();
  const easelIn = await easel(app);
  await easelIn.run({ kind: "new", name: "wide" });
  const paths = ["src/ui/organisms/table/Table.tsx"];
  await easelIn.run({ kind: "take", name: "wide", paths, remove: false });
  await Bun.write(
    join(options, "wide", "apps", "app", "src", "ui", "organisms", "table", "Table.tsx"),
    'export const Table = () => <table className="wide" />;\n',
  );
  easelIn.out();

  expect(await easelIn.run({ kind: "show", name: "wide" })).toBe(0);
  expect(easelIn.out()).toContain(
    "      design system, layer organisms: 1 files use it\n        apps/app/src/admin/admin.tsx\n",
  );
}, 60_000);

test("easel option show gives the owed files of the last check", async () => {
  const { app } = await repo();
  const easelIn = await easel(app);
  await easelIn.run({ kind: "new", name: "plain" });
  await Bun.write(
    join(app, "design", ".easel", "options", "plain.json"),
    JSON.stringify({ name: "plain", findings: [], owed: ["apps/app/cmds/server.ts"] }),
  );
  easelIn.out();

  expect(await easelIn.run({ kind: "show", name: "plain" })).toBe(0);
  expect(easelIn.out()).toContain(
    "owed (last check): 1 files outside the option that delivery must change\n  apps/app/cmds/server.ts\n",
  );
}, 60_000);
