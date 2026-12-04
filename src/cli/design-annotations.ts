import { readdir, stat } from "node:fs/promises";
import { join, relative } from "node:path";

import { operation } from "@tinkered/core";
import { z } from "zod";

import { annotationFindings, annotationList } from "@/embed/annotations";
import { viewOpenings } from "@/embed/walk.server";

import { exits } from "./exit";
import { say } from "./output";

const annotationsPath = "design/annotations.json";

export const copyIdViews = operation({
  label: "cli.copyIdViews",
  input: z.string(),
  depends: { viewOpenings },
  run: async ({ viewOpenings }, { input: copy }) => {
    const entries = await readdir(copy, { withFileTypes: true, recursive: true });
    const where: Record<string, string> = {};
    for (const entry of entries.filter((one) => one.isFile() && one.name.endsWith(".tsx"))) {
      const path = join(entry.parentPath, entry.name);
      const source = await Bun.file(path).text();
      const file = relative(copy, path);
      for (const opening of viewOpenings.run({ input: { path, source, file } })) {
        where[opening.id] = opening.view;
      }
    }

    return where;
  },
});

export const designAnnotations = operation({
  label: "cli.designAnnotations",
  input: z.string(),
  depends: { copyIdViews, annotationFindings, say },
  run: async (deps, { input: home }) => {
    const file = Bun.file(join(home, annotationsPath));
    if (!(await file.exists())) {
      const text = `easel annotations: OK (no ${annotationsPath})`;
      deps.say.run({ input: { json: { annotations: 0, findings: [] }, text } });
      return exits.ok;
    }

    const text = await file.text();
    const read = annotationList.safeParse(
      await file.json().then(
        (value: unknown) => value,
        () => null,
      ),
    );
    if (!read.success) {
      const what = read.error.issues[0]?.message ?? "not JSON";
      const lines = [
        `${annotationsPath}:1 easel/annotations-file ${what}`,
        "  fix: write a list of { id, view, base, text }",
      ];
      deps.say.run({ input: { json: { invalid: what }, text: lines.join("\n") } });
      return exits.invalid;
    }

    const copy = join(home, "design", "copy");
    const found = await stat(copy).then(
      () => true,
      () => false,
    );
    if (!found) {
      const lines = [
        `${annotationsPath}:1 easel/no-copy no design/copy, so no element has an easel id`,
        "  fix: run easel copy, then easel ids",
      ];
      deps.say.run({ input: { json: { missing: "design/copy" }, text: lines.join("\n") } });
      return exits.no;
    }

    const where = await deps.copyIdViews.run({ input: copy });
    const annotations = read.data;
    const findings = deps.annotationFindings.run({ input: { annotations, where, text } });
    if (findings.length === 0) {
      const ids = Object.keys(where).length;
      const ok = `easel annotations: OK (${annotations.length} annotations, ${ids} element ids)`;
      deps.say.run({ input: { json: { annotations: annotations.length, findings }, text: ok } });
      return exits.ok;
    }

    const lines = findings.flatMap((one) => [
      `${annotationsPath}:${one.line} ${one.rule} ${one.what}`,
      `  fix: ${one.fix}`,
    ]);
    deps.say.run({
      input: { json: { annotations: annotations.length, findings }, text: lines.join("\n") },
    });
    return exits.no;
  },
});
