import { join } from "node:path";

import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import { expect, test } from "vite-plus/test";

import { siteCss } from "@/embed/site-css";
import { siteCssMake, siteCssModule, siteCssSources } from "@/embed/site-css.server";

test("the CSS of the site is current: run bun cmds/site-css.ts after a change of the classes of the site parts", async () => {
  const scope = await createScope({ capsules: [exits({ file: process.env.TINKER_EXITS })] }).ready;
  const dir = join(import.meta.dirname, "..", "src", "embed");

  const sources = await scope.run(siteCssSources, { input: dir });
  const css = await scope.run(siteCssMake, { input: { sources } });
  const module = scope.run(siteCssModule, { input: css });

  expect(sources).toHaveLength(3);
  expect(sources.every((source) => source.includes("className"))).toBe(true);
  expect(siteCss).toBe(css);
  expect(module.startsWith("export const siteCss = ")).toBe(true);
  expect(css).toContain(".bg-sidebar");
  expect(css).toContain(":popover-open");
  await scope.close();
}, 60_000);
