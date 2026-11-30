import { mkdir } from "node:fs/promises";
import { join } from "node:path";

import { operation } from "@tinkered/core";
import { z } from "zod";

import { walkReplies } from "@/map/show";
import type { Derived } from "@/map/source.server";

import { sha256Of } from "./hash";

export const stageScreen = z.object({
  name: z.string(),
  cell: z.string(),
  view: z.object({ name: z.string(), props: z.record(z.string(), z.unknown()) }),
});

export type StageScreen = z.infer<typeof stageScreen>;

const derived = z.custom<Derived>();

export const screenExamples = operation({
  label: "stage.screenExamples",
  input: derived,
  depends: { walkReplies },
  run: ({ walkReplies }, { input }) =>
    Object.fromEntries(
      Object.entries(walkReplies.run({ input: input.contracts })).flatMap(([call, choices]) =>
        choices[0] ? [[call, choices[0].reply]] : [],
      ),
    ),
});

export const frameEntrySource = operation({
  label: "stage.frameEntrySource",
  input: z.object({
    root: z.string(),
    screen: stageScreen,
    derived,
    examples: z.record(z.string(), z.unknown()),
  }),
  run: (_, { input: { root, screen, derived, examples } }) => {
    const actions = derived.actions.map(
      (action, at) => `import { ${action.name} as a${at} } from ${JSON.stringify(action.file)};`,
    );
    return [
      `import ${JSON.stringify(join(root, "src/style.css"))};`,
      `import { createElement } from "react";`,
      `import { createScope } from "@tinkered/core";`,
      `import { stageMount } from ${JSON.stringify(join(root, "src/stage/frame.tsx"))};`,
      `import { ${screen.view.name} as Shown } from ${JSON.stringify(derived.view ?? "")};`,
      `import { ${derived.cell.name} as cell } from ${JSON.stringify(derived.cell.file)};`,
      ...actions,
      "",
      `const View = () => createElement(Shown, ${JSON.stringify(screen.view.props)});`,
      `const actions = [${derived.actions.map((_action, at) => `a${at}`).join(", ")}];`,
      `const examples = ${JSON.stringify(examples)};`,
      `const host = document.getElementById("app");`,
      `if (host) await createScope().run(stageMount, { input: { page: document, host, View, cell, actions, examples } });`,
      "",
    ].join("\n");
  },
});

export const moduleCode = operation({
  label: "stage.moduleCode",
  input: z.object({ js: z.string(), css: z.string() }),
  run: (_, { input: { js, css } }) => {
    const style = `const style = document.createElement("style");\nstyle.textContent = ${JSON.stringify(css)};\ndocument.head.append(style);\n`;
    return `${style}${js}`;
  },
});

export const bundleScreen = operation({
  label: "stage.bundleScreen",
  input: z.object({ root: z.string(), screen: stageScreen, derived }),
  depends: { screenExamples, frameEntrySource, moduleCode, sha256Of },
  run: async (deps, { input: { root, screen, derived } }) => {
    const work = join(root, "node_modules/.cache/easel-stage", screen.name);
    await mkdir(work, { recursive: true });
    const entry = join(work, "entry.tsx");
    const examples = deps.screenExamples.run({ input: derived });
    await Bun.write(
      entry,
      deps.frameEntrySource.run({ input: { root, screen, derived, examples } }),
    );

    const built = await Bun.build({
      entrypoints: [entry],
      target: "browser",
      minify: true,
      throw: false,
      external: ["/api/fonts/*"],
      define: { "process.env.NODE_ENV": JSON.stringify("production") },
    });
    if (!built.success) {
      const logs = built.logs.map((log) => log.message).join("\n");
      return { kind: "failed", screen: screen.name, logs } as const;
    }

    const [js = "", css = ""] = await Promise.all(
      [".js", ".css"].map(async (end) =>
        (
          await Promise.all(
            built.outputs.filter((one) => one.path.endsWith(end)).map((one) => one.text()),
          )
        ).join("\n"),
      ),
    );
    const code = deps.moduleCode.run({ input: { js, css } });
    return {
      kind: "built",
      screen: screen.name,
      name: deps.sha256Of.run({ input: code }),
      code,
    } as const;
  },
});
