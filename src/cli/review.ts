import { mkdir } from "node:fs/promises";
import { join } from "node:path";

import { operation, tag } from "@tinkered/core";
import type { InlineConfig } from "vite-plus";
import { z } from "zod";

import { refusedFile, reviewFolder, reviewParts } from "@/embed/review.server";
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

const colourMark = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");

export const reviewPartBuild = operation({
  label: "cli.reviewPartBuild",
  input: z.object({
    build: z.custom<ViteBuild>((value) => typeof value === "function"),
    inline: z.custom<InlineConfig>((value) => typeof value === "object" && value !== null),
    option: z.string().nullable(),
    name: z.string(),
    outDir: z.string(),
  }),
  depends: { say },
  run: async (deps, { input: { build, inline, option, name, outDir } }) => {
    const failed =
      option === null
        ? await build(inline).then(() => null)
        : await build(inline).then(
            () => null,
            (error: unknown) => (error instanceof Error ? error.message : String(error)),
          );
    if (failed === null || option === null) {
      deps.say.run({ input: { json: { built: name }, text: `review build: ${name}` } });
      return { kind: "built" as const };
    }

    const why = failed.replace(colourMark, "");
    await mkdir(outDir, { recursive: true });
    await Bun.write(join(outDir, refusedFile), why);
    const lines = why.split("\n").map((line) => line.trim());
    const first =
      lines.find((line) => /^\[[A-Z_]+\]/.test(line)) ?? lines.find((line) => line !== "") ?? "";
    const text = `review build: ${name} is refused: ${first}. Its frames show it. Run: easel option check ${option}`;
    deps.say.run({ input: { json: { refused: option, why: first }, text, error: true } });
    return { kind: "refused" as const };
  },
});

export const reviewBuild = operation({
  label: "cli.reviewBuild",
  input: z.string(),
  depends: { reviewVite, reviewParts, reviewPartBuild, optionWhere, pathExists, say },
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
      const outDir = join(out, name);
      const inline = {
        configFile,
        mode: "production",
        logLevel: "warn" as const,
        [reviewKey]: review,
        build: { outDir, emptyOutDir: true },
      };
      await deps.reviewPartBuild.run({
        input: { build, inline, option: review.option, name, outDir },
      });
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
