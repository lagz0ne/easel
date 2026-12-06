import { operation } from "@tinkered/core";
import { z } from "zod";

export const canvasPath = "/easel";

export const canvasScript = "/@easel/canvas";

export const canvasPage = operation({
  label: "embed.canvasPage",
  run: () =>
    [
      "<!doctype html>",
      '<html lang="en">',
      "  <head>",
      '    <meta charset="utf-8" />',
      '    <meta name="viewport" content="width=device-width, initial-scale=1" />',
      "    <title>easel</title>",
      "  </head>",
      '  <body style="margin: 0">',
      '    <div id="easel"></div>',
      `    <script type="module" src="${canvasScript}"></script>`,
      "  </body>",
      "</html>",
      "",
    ].join("\n"),
});

export const canvasModule = operation({
  label: "embed.canvasModule",
  input: z.object({
    canvas: z.string(),
    cases: z.record(z.string(), z.string()),
    annotations: z.string().nullable(),
  }),
  run: (_, { input: { canvas, cases, annotations } }) => {
    const names = Object.keys(cases).sort();
    const notes =
      annotations === null
        ? "const annotations = [];"
        : `import annotations from ${JSON.stringify(annotations)};`;
    const lines = [
      notes,
      'import { createScope } from "@tinkered/core";',
      'import { createElement } from "react";',
      'import { createRoot } from "react-dom/client";',
      `import { EaselCanvas } from ${JSON.stringify(canvas)};`,
      ...names.map((name, index) => `import case${index} from ${JSON.stringify(cases[name])};`),
      `const cases = [${names.map((name, index) => `{ ...case${index}, name: ${JSON.stringify(name)} }`).join(", ")}];`,
      "const scope = await createScope({ capsules: [] }).ready;",
      'createRoot(document.getElementById("easel")).render(createElement(EaselCanvas, { cases, annotations, scope }));',
      "",
    ];
    return lines.join("\n");
  },
});
