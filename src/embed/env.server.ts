import { readdir } from "node:fs/promises";
import { join } from "node:path";

import { operation } from "@tinkered/core";
import { z } from "zod";

import { designLayers } from "./walk.server";

export const envFile = "easel-env.d.ts";

export const envTypes = operation({
  label: "embed.envTypes",
  input: z.object({ cases: z.array(z.string()), options: z.array(z.string()) }),
  run: (_, { input: { cases, options } }) => {
    const [caseNames, optionNames] = [cases, options].map((names) =>
      names.length === 0
        ? "never"
        : [...names]
            .sort()
            .map((name) => JSON.stringify(name))
            .join(" | "),
    );
    return [
      'declare module "easel/frame" {',
      "  interface Register {",
      `    cases: ${caseNames};`,
      `    options: ${optionNames};`,
      "  }",
      "}",
      "",
      "export {};",
      "",
    ].join("\n");
  },
});

export const envWrite = operation({
  label: "embed.envWrite",
  input: z.string(),
  depends: { designLayers, envTypes },
  run: async (deps, { input: design }) => {
    const layers = await deps.designLayers.run({ input: design });
    const folders = await readdir(join(design, "options"), { withFileTypes: true }).catch(() => []);
    const options = folders.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
    const text = deps.envTypes.run({ input: { cases: Object.keys(layers.cases), options } });

    const path = join(design, envFile);
    const held = Bun.file(path);
    const same = (await held.exists()) && (await held.text()) === text;
    if (same) return { kind: "same" as const, path };

    await Bun.write(path, text);
    return { kind: "written" as const, path };
  },
});
