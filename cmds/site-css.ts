import { join } from "node:path";

import { run } from "@tinkered/bun";
import { createScope } from "@tinkered/core";

import { defineMain } from "~/base/main";

import { siteCssMake, siteCssModule, siteCssSources } from "@/embed/site-css.server";

const main = defineMain(async ({ cwd, stdout }) => {
  const scope = createScope();
  await scope.ready;

  const dir = join(cwd, "src", "embed");
  const sources = await scope.run(siteCssSources, { input: dir });
  const css = await scope.run(siteCssMake, { input: { sources } });

  const out = join(dir, "site-css.ts");
  await Bun.write(out, scope.run(siteCssModule, { input: css }));
  stdout.write(`site css: ${css.length} bytes in src/embed/site-css.ts\n`);
  await scope.close();
  return { closed: Promise.resolve() };
});

export default main;

if (import.meta.main) await run(main);
