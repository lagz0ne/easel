import { join } from "node:path";

import { operation, tag } from "@tinkered/core";
import type { InlineConfig } from "vite-plus";
import { z } from "zod";

import { reviewFolder, reviewParts } from "@/embed/review.server";
import { reviewKey } from "@/embed/vite.server";
import type { ReviewPart } from "@/embed/vite.server";

import { exits } from "./exit";
import { optionWhere, pathExists } from "./option";
import { say } from "./output";

export const reviewCommand = z.discriminatedUnion("kind", [z.object({ kind: z.literal("build") })]);

export type ReviewCommand = z.infer<typeof reviewCommand>;

type ViteBuild = (config: InlineConfig) => Promise<unknown>;

const viteModule = z.object({
  build: z.custom<ViteBuild>((value) => typeof value === "function"),
});

const vitePackage = "vite-plus";

export const reviewVite = tag<() => Promise<ViteBuild>>({
  label: "cli.reviewVite",
  default: async () => viteModule.parse(await import(vitePackage)).build,
});

export const reviewBuild = operation({
  label: "cli.reviewBuild",
  input: z.string(),
  depends: { reviewVite, reviewParts, optionWhere, pathExists, say },
  run: async (deps, { input: home }) => {
    const design = join(home, "design");
    const configFile = join(design, "vite.config.ts");
    if (!(await deps.pathExists.run({ input: configFile }))) {
      const text =
        "review build: no design/vite.config.ts. Write the Vite config of the site first (the guide, section 11).";
      deps.say.run({ input: { json: { missing: configFile }, text, error: true } });
      return exits.missing;
    }

    const where = await deps.optionWhere.run({ input: home });
    if (where.kind === "noRepo") {
      const text = `review build: the app is not in a git repo: ${where.why}`;
      deps.say.run({ input: { json: { noRepo: where.why }, text, error: true } });
      return exits.no;
    }

    const out = join(design, ".easel", reviewFolder);
    const options = await deps.reviewParts.run({ input: join(design, "options") });
    const parts: ReviewPart[] = [
      { part: "site", option: null },
      { part: "app", option: null },
      ...options.map((option) => ({ part: "app" as const, option })),
    ];
    const build = await deps.reviewVite();
    for (const review of parts) {
      const name = review.part === "site" ? "site" : join("v", review.option ?? "src");
      const inline = {
        configFile,
        mode: "production",
        logLevel: "warn" as const,
        [reviewKey]: review,
        build: { outDir: join(out, name), emptyOutDir: true },
      };
      await build(inline);
      deps.say.run({ input: { json: { built: name }, text: `review build: ${name}` } });
    }

    const place = { out, design, app: home, root: where.root };
    await Bun.write(join(out, "review.json"), `${JSON.stringify(place, null, 2)}\n`);
    const text = `review build: ${parts.length} parts in design/.easel/${reviewFolder}. Serve them: easel review serve`;
    deps.say.run({ input: { json: { parts: parts.length }, text } });
    return exits.ok;
  },
});

export const reviewRun = operation({
  label: "cli.reviewRun",
  input: z.object({ home: z.string(), act: reviewCommand }),
  depends: { reviewBuild },
  run: (deps, { input: { home, act } }) => {
    switch (act.kind) {
      case "build":
        return deps.reviewBuild.run({ input: home });
    }
  },
});
