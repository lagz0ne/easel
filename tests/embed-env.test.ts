import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import { afterEach, expect, test } from "vite-plus/test";

import { envTypes, envWrite } from "@/embed/env.server";

const closers: Array<() => unknown> = [];

afterEach(async () => {
  for (const close of closers.splice(0).reverse()) await close();
});

async function scopeOf() {
  const scope = await createScope({ capsules: [exits({ file: process.env.TINKER_EXITS })] }).ready;
  closers.push(() => scope.close());
  return scope;
}

test("the env types register the case names and the option names for the Frame of easel/frame", async () => {
  const scope = await scopeOf();

  const text = scope.run(envTypes, { input: { cases: ["home", "admin"], options: [] } });
  expect(text).toBe(
    [
      'declare module "easel/frame" {',
      "  interface Register {",
      '    cases: "admin" | "home";',
      "    options: never;",
      "  }",
      "}",
      "",
      "export {};",
      "",
    ].join("\n"),
  );
});

test("easel writes design/easel-env.d.ts from design/cases and design/options, and only when it changes", async () => {
  const scope = await scopeOf();
  const design = join(mkdtempSync(join(tmpdir(), "easel-env-")), "design");
  closers.push(() => rmSync(design, { recursive: true, force: true }));
  await Bun.write(join(design, "cases", "admin.ts"), "export default {};\n");
  await Bun.write(join(design, "options", "place", "option.json"), "{}\n");

  const first = await scope.run(envWrite, { input: design });
  expect(first.kind).toBe("written");
  const text = await Bun.file(join(design, "easel-env.d.ts")).text();
  expect(text).toContain('    cases: "admin";');
  expect(text).toContain('    options: "place";');
  expect((await scope.run(envWrite, { input: design })).kind).toBe("same");
});
