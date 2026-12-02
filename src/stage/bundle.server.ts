import { mkdir } from "node:fs/promises";
import { join } from "node:path";

import { operation } from "@tinkered/core";
import { z } from "zod";

import { walkReplies } from "@/map/show";
import type { Derived } from "@/map/source.server";

import { sha256Of } from "./hash";

export const unitRef = z.object({ name: z.string(), file: z.string() });

const screenView = z.object({ name: z.string(), props: z.record(z.string(), z.unknown()) });

export const cellScreen = z.object({ name: z.string(), cell: z.string(), view: screenView });

export const plainScreen = z.object({
  name: z.string(),
  view: screenView.extend({ file: z.string() }),
  scope: unitRef,
  contracts: z.array(z.record(z.string(), z.unknown())).optional(),
});

export const stageScreen = z.union([cellScreen, plainScreen]);

export type StageScreen = z.infer<typeof stageScreen>;

export const plainState = "shown";

export const frameEntry = z.object({
  view: z.string(),
  cell: unitRef.nullable(),
  actions: z.array(unitRef),
  scope: unitRef.nullable(),
  examples: z.record(z.string(), z.unknown()),
  choices: z.record(z.string(), z.array(z.object({ kind: z.string(), reply: z.unknown() }))),
});

export type FrameEntry = z.infer<typeof frameEntry>;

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

export const cellEntry = operation({
  label: "stage.cellEntry",
  input: derived,
  depends: { screenExamples, walkReplies },
  run: ({ screenExamples, walkReplies }, { input }): FrameEntry => ({
    view: input.view ?? "",
    cell: { name: input.cell.name, file: input.cell.file },
    actions: input.actions.map(({ name, file }) => ({ name, file })),
    scope: null,
    examples: screenExamples.run({ input }),
    choices: walkReplies.run({ input: input.contracts }),
  }),
});

export const plainEntry = operation({
  label: "stage.plainEntry",
  input: z.object({ root: z.string(), screen: plainScreen }),
  depends: { walkReplies },
  run: ({ walkReplies }, { input: { root, screen } }): FrameEntry => ({
    view: join(root, screen.view.file),
    cell: null,
    actions: [],
    scope: { name: screen.scope.name, file: join(root, screen.scope.file) },
    examples: {},
    choices: walkReplies.run({ input: screen.contracts ?? [] }),
  }),
});

export const frameEntrySource = operation({
  label: "stage.frameEntrySource",
  input: z.object({ root: z.string(), view: screenView, entry: frameEntry }),
  run: (_, { input: { root, view, entry } }) => {
    const cell = entry.cell
      ? `import { ${entry.cell.name} as cell } from ${JSON.stringify(entry.cell.file)};`
      : "const cell = undefined;";
    const scope = entry.scope
      ? `import { ${entry.scope.name} as frameScope } from ${JSON.stringify(entry.scope.file)};`
      : "const frameScope = undefined;";
    const actions = entry.actions.map(
      (action, at) => `import { ${action.name} as a${at} } from ${JSON.stringify(action.file)};`,
    );
    return [
      `import ${JSON.stringify(join(root, "src/style.css"))};`,
      `import { createElement } from "react";`,
      `import { createScope } from "@tinkered/core";`,
      `import { stageMount } from ${JSON.stringify(join(import.meta.dirname, "frame.tsx"))};`,
      `import { ${view.name} as Shown } from ${JSON.stringify(entry.view)};`,
      cell,
      scope,
      ...actions,
      "",
      `const View = () => createElement(Shown, ${JSON.stringify(view.props)});`,
      `const actions = [${entry.actions.map((_action, at) => `a${at}`).join(", ")}];`,
      `const examples = ${JSON.stringify(entry.examples)};`,
      `const choices = ${JSON.stringify(entry.choices)};`,
      `const host = document.getElementById("app");`,
      `if (host) await createScope().run(stageMount, { input: { page: document, host, View, cell, frameScope, actions, examples, choices, to: window.parent } });`,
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
  input: z.object({
    root: z.string(),
    screen: z.object({ name: z.string(), view: screenView }),
    entry: frameEntry,
  }),
  depends: { frameEntrySource, moduleCode, sha256Of },
  run: async (deps, { input: { root, screen, entry } }) => {
    const text = deps.frameEntrySource.run({ input: { root, view: screen.view, entry } });
    const work = join(root, "node_modules/.cache/easel-stage", deps.sha256Of.run({ input: text }));
    await mkdir(work, { recursive: true });
    const source = join(work, "entry.tsx");
    await Bun.write(source, text);

    const built = await Bun.build({
      entrypoints: [source],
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
