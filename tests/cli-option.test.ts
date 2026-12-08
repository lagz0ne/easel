import { mkdtempSync, rmSync } from "node:fs";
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

const list = [
  "export function List() {",
  "  return (",
  "    <section>",
  "      <h1>People</h1>",
  "      <p>one</p>",
  "    </section>",
  "  );",
  "}",
  "",
].join("\n");

const contract = 'export const person = { name: "string" };\n';

async function repo() {
  const root = mkdtempSync(join(tmpdir(), "easel-cli-option-"));
  closers.push(() => rmSync(root, { recursive: true, force: true }));
  const app = join(root, "apps", "app");
  await git(root, "init", "-q", "-b", "main");

  await Bun.write(join(app, "src", "list.tsx"), list);
  await Bun.write(join(app, "src", "admin", "contract.ts"), contract);
  await Bun.write(join(app, "src", "foot.tsx"), "export const Foot = () => <footer />;\n");
  await Bun.write(join(app, "src", "ui", "atoms", "button.css"), ".button { color: red; }\n");
  await Bun.write(join(app, "src", "routes.tsx"), 'export const routes = [{ path: "/" }];\n');
  await Bun.write(
    join(root, "packages", "i18n", "messages", "admin.ts"),
    'export default {\n  "admin.title": "Admin",\n};\n',
  );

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

test("easel option new makes the folder and option.json, and refuses a name that exists or a from that does not", async () => {
  const { app, options } = await repo();
  const easelIn = await easel(app);

  expect(await easelIn.run({ kind: "new", name: "place" })).toBe(0);
  expect(easelIn.out()).toBe("option new: design/options/place\n");
  expect(await Bun.file(join(options, "place", "option.json")).json()).toEqual({ files: {} });

  expect(await easelIn.run({ kind: "new", name: "sorted", from: "place" })).toBe(0);
  expect(await Bun.file(join(options, "sorted", "option.json")).json()).toEqual({
    from: "place",
    files: {},
  });

  expect(await easelIn.run({ kind: "new", name: "place" })).toBe(1);
  expect(easelIn.err()).toContain("option new: design/options/place exists.");
  expect(await easelIn.run({ kind: "new", name: "other", from: "none" })).toBe(1);
  expect(easelIn.err()).toContain("option new: no option none.");
}, 60_000);

test("easel option in a folder with no git repo, or on an option that does not exist, gives one line with the fix", async () => {
  const bare = mkdtempSync(join(tmpdir(), "easel-cli-option-bare-"));
  closers.push(() => rmSync(bare, { recursive: true, force: true }));
  const outside = await easel(bare);
  expect(await outside.run({ kind: "show", name: "place" })).toBe(1);
  expect(outside.err()).toContain(
    "is not in a git repo. Run easel option in the folder of the app.",
  );

  const { app } = await repo();
  const easelIn = await easel(app);
  expect(await easelIn.run({ kind: "show", name: "place" })).toBe(1);
  expect(easelIn.err()).toBe(
    "option: no option place in design/options. Run: easel option new place\n",
  );
}, 60_000);

test("easel option take copies files at their paths from the repo root with their start version, and refuses a path outside or a file that does not exist", async () => {
  const { root, app, options } = await repo();
  const easelIn = await easel(app);
  await easelIn.run({ kind: "new", name: "place" });
  easelIn.out();

  const paths = ["src/list.tsx", "../../packages/i18n/messages/admin.ts"];
  expect(await easelIn.run({ kind: "take", name: "place", paths, remove: false })).toBe(0);
  const blob = (await git(root, "rev-parse", "HEAD:apps/app/src/list.tsx")).text.trim();
  const record = await Bun.file(join(options, "place", "option.json")).json();
  expect(record.files["apps/app/src/list.tsx"]).toBe(blob);
  expect(Object.keys(record.files)).toEqual([
    "apps/app/src/list.tsx",
    "packages/i18n/messages/admin.ts",
  ]);
  expect(await Bun.file(join(options, "place", "apps", "app", "src", "list.tsx")).text()).toBe(
    list,
  );

  expect(
    await easelIn.run({ kind: "take", name: "place", paths: ["src/foot.tsx"], remove: true }),
  ).toBe(0);
  const removed = await Bun.file(join(options, "place", "option.json")).json();
  expect(removed.removed).toEqual(["apps/app/src/foot.tsx"]);
  expect(await Bun.file(join(options, "place", "apps", "app", "src", "foot.tsx")).exists()).toBe(
    false,
  );

  expect(
    await easelIn.run({ kind: "take", name: "place", paths: ["../../../x.ts"], remove: false }),
  ).toBe(1);
  expect(easelIn.err()).toContain("is outside the repo or in design/options.");
  expect(
    await easelIn.run({ kind: "take", name: "place", paths: ["src/none.tsx"], remove: false }),
  ).toBe(1);
  expect(easelIn.err()).toContain("option take: no file apps/app/src/none.tsx.");
}, 60_000);

test("easel option show gives the class of each change: composition, client state, data, place, words, look and answers", async () => {
  const { app, options } = await repo();
  const easelIn = await easel(app);
  await easelIn.run({ kind: "new", name: "place" });
  const all = [
    "src/list.tsx",
    "src/admin/contract.ts",
    "src/routes.tsx",
    "src/ui/atoms/button.css",
    "../../packages/i18n/messages/admin.ts",
  ];
  await easelIn.run({ kind: "take", name: "place", paths: all, remove: false });
  await easelIn.run({ kind: "take", name: "place", paths: ["src/foot.tsx"], remove: true });
  const at = (path: string) => join(options, "place", path);
  await Bun.write(
    at("apps/app/src/list.tsx"),
    list.replace("<p>one</p>", "<p>one</p>\n      <p>two</p>"),
  );
  await Bun.write(
    at("apps/app/src/admin/contract.ts"),
    'export const person = { name: "string", place: "string" };\n',
  );
  await Bun.write(
    at("apps/app/src/routes.tsx"),
    'export const routes = [{ path: "/" }, { path: "/audit" }];\n',
  );
  await Bun.write(at("apps/app/src/ui/atoms/button.css"), ".button { color: blue; }\n");
  await Bun.write(
    at("packages/i18n/messages/admin.ts"),
    'export default {\n  "admin.title": "Admin",\n  "admin.place": "Place",\n};\n',
  );
  await Bun.write(at("apps/app/src/cell.tsx"), "const open = data({ initial: false });\n");
  await Bun.write(at("apps/app/design/cases/audit.ts"), "export default {};\n");
  easelIn.out();

  expect(await easelIn.run({ kind: "show", name: "place" })).toBe(0);
  const text = easelIn.out();
  expect(text).toContain("  composition  changed +1 -0  apps/app/src/list.tsx");
  expect(text).toContain("  data         changed +1 -1  apps/app/src/admin/contract.ts");
  expect(text).toContain('      + route "/audit"');
  expect(text).toContain("  look         changed +1 -1  apps/app/src/ui/atoms/button.css");
  expect(text).toContain("      design system, layer atoms");
  expect(text).toContain("      + text admin.place");
  expect(text).toContain("  client state new     +2 -0  apps/app/src/cell.tsx");
  expect(text).toContain("  answers      new     +2 -0  apps/app/design/cases/audit.ts");
  expect(text).toContain("  composition  removed        apps/app/src/foot.tsx");
  expect(text).toContain(
    "classes: look 1, composition 2, client state 1, data 1, place 1, words 1, answers 1",
  );
  expect(text).toContain(
    "server work: a contract changes: run easel option check place for the owed server files",
  );
}, 60_000);

test("easel option show of an option from another names its parent, and with no contract change owes no server work", async () => {
  const { app } = await repo();
  const easelIn = await easel(app);
  await easelIn.run({ kind: "new", name: "place" });
  await easelIn.run({ kind: "new", name: "sorted", from: "place" });
  easelIn.out();

  expect(await easelIn.run({ kind: "show", name: "sorted" })).toBe(0);
  expect(easelIn.out()).toBe(
    "option sorted (from place)\nclasses: none\nserver work: none from a contract\n",
  );
}, 60_000);

test("easel option merge does a 3-way merge of each file that is behind, moves its start version, and counts conflicts", async () => {
  const { root, app, options } = await repo();
  const easelIn = await easel(app);
  await easelIn.run({ kind: "new", name: "place" });
  await easelIn.run({
    kind: "take",
    name: "place",
    paths: ["src/list.tsx", "src/admin/contract.ts", "src/foot.tsx"],
    remove: false,
  });
  easelIn.out();

  expect(await easelIn.run({ kind: "merge", name: "place" })).toBe(0);
  expect(easelIn.out()).toBe("option merge: place is not behind\n");

  const shadow = join(options, "place", "apps", "app", "src", "list.tsx");
  await Bun.write(shadow, list.replace("<p>one</p>", "<p>one</p>\n      <p>two</p>"));
  await Bun.write(
    join(app, "src", "list.tsx"),
    list.replace("<h1>People</h1>", "<h1>All people</h1>"),
  );
  await Bun.write(
    join(options, "place", "apps", "app", "src", "admin", "contract.ts"),
    'export const person = { id: "string" };\n',
  );
  await Bun.write(
    join(app, "src", "admin", "contract.ts"),
    'export const person = { key: "string" };\n',
  );
  rmSync(join(app, "src", "foot.tsx"));

  expect(await easelIn.run({ kind: "merge", name: "place" })).toBe(1);
  const text = easelIn.out();
  expect(text).toContain("option merge: 3 files of place, 2 conflicts");
  expect(text).toContain("  clean     apps/app/src/list.tsx");
  expect(text).toContain("  conflict  apps/app/src/admin/contract.ts: 1 conflicts.");
  expect(text).toContain("  gone      apps/app/src/foot.tsx: src has no such file.");
  expect(await Bun.file(shadow).text()).toContain("<h1>All people</h1>");
  expect(await Bun.file(shadow).text()).toContain("<p>two</p>");
  const now = (await git(root, "hash-object", join(app, "src", "list.tsx"))).text.trim();
  expect(
    (await Bun.file(join(options, "place", "option.json")).json()).files["apps/app/src/list.tsx"],
  ).toBe(now);
}, 60_000);

test("easel option patch gives a patch that git apply -3 accepts on src, with new and removed files, and drop removes the folder", async () => {
  const { root, app, options } = await repo();
  const easelIn = await easel(app);
  await easelIn.run({ kind: "new", name: "place" });
  await easelIn.run({ kind: "take", name: "place", paths: ["src/list.tsx"], remove: false });
  await easelIn.run({ kind: "take", name: "place", paths: ["src/foot.tsx"], remove: true });
  await Bun.write(
    join(options, "place", "apps", "app", "src", "list.tsx"),
    list.replace("<p>one</p>", "<p>one</p>\n      <p>two</p>"),
  );
  await Bun.write(
    join(options, "place", "apps", "app", "src", "extra.tsx"),
    "export const Extra = () => <i />;\n",
  );
  await Bun.write(
    join(app, "src", "list.tsx"),
    list.replace("<h1>People</h1>", "<h1>All people</h1>"),
  );
  expect((await git(root, "commit", "-q", "-am", "src moves on")).exit).toBe(0);
  easelIn.out();

  expect(await easelIn.run({ kind: "patch", name: "place" })).toBe(0);
  const patch = easelIn.out();
  expect(patch).toContain("diff --git a/apps/app/src/list.tsx b/apps/app/src/list.tsx");
  expect(patch).toContain("new file mode");
  expect(patch).toContain("deleted file mode");
  await Bun.write(join(root, "option.patch"), patch);
  const applied = await git(root, "apply", "-3", "option.patch");
  expect(applied.text).not.toContain("error");
  expect(await Bun.file(join(app, "src", "list.tsx")).text()).toContain("<h1>All people</h1>");
  expect(await Bun.file(join(app, "src", "list.tsx")).text()).toContain("<p>two</p>");
  expect(await Bun.file(join(app, "src", "extra.tsx")).exists()).toBe(true);
  expect(await Bun.file(join(app, "src", "foot.tsx")).exists()).toBe(false);

  expect(await easelIn.run({ kind: "drop", name: "place" })).toBe(0);
  expect(easelIn.out()).toBe("option drop: design/options/place is gone\n");
  expect(await Bun.file(join(options, "place", "option.json")).exists()).toBe(false);
}, 60_000);
