import { join } from "node:path";
import { parseArgs } from "node:util";

import { run, serve } from "@tinkered/bun";
import { createScope } from "@tinkered/core";
import { z } from "zod";

import { defineMain } from "~/base/main";

import { reviewDoor, reviewFolder, reviewPlace } from "@/embed/review.server";

export const reviewPort = 5394;

const reviewArgs = z.object({
  port: z.coerce.number().int().min(0).max(65535).default(reviewPort),
});

const main = defineMain(async ({ args, cwd, signal, stdout, stderr, exit }) => {
  const { values } = parseArgs({
    args: [...args],
    options: { port: { type: "string" }, json: { type: "boolean" } },
    strict: true,
  });
  const { port } = reviewArgs.parse(values);
  const held = Bun.file(join(cwd, "design", ".easel", reviewFolder, "review.json"));
  if (!(await held.exists())) {
    stderr.write(
      `review serve: no build in design/.easel/${reviewFolder}. Run: easel review build\n`,
    );
    exit(76);
    return { closed: Promise.resolve() };
  }

  const door = reviewDoor({ place: reviewPlace.parse(await held.json()) });
  const app = createScope({
    signal,
    capsules: [serve({ port, hostname: "127.0.0.1", handlers: [door], paths: ["/*"] }), door],
  });
  const live = await app.ready;
  const url = live.resolve(serve.url).get();
  stdout.write(`review serve: http://127.0.0.1:${url?.port ?? port}/easel\n`);
  return app;
});

export default main;

if (import.meta.main) await run(main);
