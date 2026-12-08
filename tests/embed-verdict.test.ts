import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import { afterEach, expect, test } from "vite-plus/test";

import { codeAnswer, codeFiles, verdictRead, verdictSave } from "@/embed/verdict.server";

const closers: Array<() => unknown> = [];

afterEach(async () => {
  for (const close of closers.splice(0).reverse()) await close();
});

async function scopeAt() {
  const app = mkdtempSync(join(tmpdir(), "easel-verdict-"));
  closers.push(() => rmSync(app, { recursive: true, force: true }));
  const scope = await createScope({ capsules: [exits({ file: process.env.TINKER_EXITS })] }).ready;
  closers.push(() => scope.close());
  return { app, design: join(app, "design"), scope };
}

test("a verdict goes to design/verdicts.json, and a new verdict of the same state takes its place", async () => {
  const { design, scope } = await scopeAt();
  const verdict = { page: "screens/admin/check", state: "list", value: "ok", code: "c1" };

  expect(await scope.run(verdictRead, { input: design })).toEqual([]);
  await scope.run(verdictSave, { input: { design, body: verdict } });
  const out = await scope.run(verdictSave, {
    input: { design, body: { ...verdict, value: "wrong", code: "c2" } },
  });

  expect(out).toEqual({ kind: "saved", verdicts: [{ ...verdict, value: "wrong", code: "c2" }] });
  expect(await Bun.file(join(design, "verdicts.json")).json()).toEqual(
    out.kind === "saved" ? out.verdicts : [],
  );
});

test("a verdict with no value is refused, and a file that is not a list of verdicts reads as none", async () => {
  const { design, scope } = await scopeAt();

  expect(
    await scope.run(verdictSave, { input: { design, body: { page: "p", state: "s" } } }),
  ).toMatchObject({
    kind: "bad",
  });
  await Bun.write(join(design, "verdicts.json"), '{"not": "a list"}');
  expect(await scope.run(verdictRead, { input: design })).toEqual([]);
});

test("the code of a state is a hash of the files of the app that its frame loaded, and it changes with a change of one", async () => {
  const { app, scope } = await scopeAt();
  const root = join(app, "cmds");
  await Bun.write(join(app, "src", "admin.tsx"), "export const a = 1;");
  await Bun.write(join(root, "browser.tsx"), "import './x';");
  const urls = [
    "http://127.0.0.1:5393/_admin?easel-case=admin",
    `http://127.0.0.1:5393/@fs${join(app, "src", "admin.tsx")}?t=1`,
    "http://127.0.0.1:5393/browser.tsx",
    "http://127.0.0.1:5393/@vite/client",
    `http://127.0.0.1:5393/@fs${join(app, "node_modules", ".vite", "deps", "react.js")}`,
    "http://127.0.0.1:5393/@fs/somewhere/else.ts",
  ];

  expect(scope.run(codeFiles, { input: { root, app, urls } })).toEqual(
    [join(root, "_admin"), join(root, "browser.tsx"), join(app, "src", "admin.tsx")].sort(),
  );
  const ask = { page: "p", state: "list", urls };
  const before = await scope.run(codeAnswer, { input: { root, app, body: ask } });
  await Bun.write(join(app, "src", "admin.tsx"), "export const a = 2;");
  const after = await scope.run(codeAnswer, { input: { root, app, body: ask } });

  expect(before).toMatchObject({ kind: "code", state: "list", files: 3 });
  expect(after.kind === "code" && before.kind === "code" && after.code !== before.code).toBe(true);
  expect(await scope.run(codeAnswer, { input: { root, app, body: { urls: 1 } } })).toEqual({
    kind: "bad",
  });
});
