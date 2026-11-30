import { join } from "node:path";

import { run } from "@tinkered/bun";
import { createScope } from "@tinkered/core";

import { defineMain } from "~/base/main";

import { iaApp } from "@/ia/app.server";
import { stageMain } from "@/stage/run";

export const stage = iaApp;

const main = defineMain(async ({ args, signal, stdout, exit }) => {
  const app = createScope({ signal });
  const root = join(import.meta.dir, "..");
  const ran = await app.run(stageMain, { input: { root, app: stage, argv: [...args] } });

  stdout.write(`${ran.text}\n`);
  exit(ran.exit);
  return app;
});

export default main;

if (import.meta.main) await run(main);
