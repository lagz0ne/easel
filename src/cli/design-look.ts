import { join, relative } from "node:path";

import { operation } from "@tinkered/core";
import { z } from "zod";

import { lookFindings } from "@/embed/look.server";

import { exits } from "./exit";
import { say } from "./output";

export const lookCommand = z.object({
  files: z.array(z.string()).min(1),
  baseline: z.boolean(),
});

const baselineFile = z.object({ keys: z.array(z.string()) });

export const lookBaselineRead = operation({
  label: "cli.lookBaselineRead",
  input: z.string(),
  run: async (_, { input: path }) => {
    const file = Bun.file(path);
    if (!(await file.exists())) {
      return [];
    }

    const read = baselineFile.safeParse(await file.json());
    return read.success ? read.data.keys : [];
  },
});

export const lookFile = operation({
  label: "cli.lookFile",
  input: z.object({ home: z.string(), path: z.string(), baseline: z.array(z.string()) }),
  depends: { lookFindings },
  run: async ({ lookFindings }, { input: { home, path, baseline } }) => {
    const html = await Bun.file(join(home, path)).text();
    const judged = await lookFindings.run({ input: { html, baseline } });
    if (judged.kind === "off") {
      return { keys: [], lines: [`${path}: easel-kit off, not checked`], bad: 0 };
    }

    const lines = judged.findings.flatMap((finding) => [
      `${path}:${finding.line} ${finding.rule} ${finding.what}`,
      `  fix: ${finding.fix}`,
    ]);
    return { keys: judged.keys, lines, bad: judged.findings.length };
  },
});

export const designLook = operation({
  label: "cli.designLook",
  input: z.object({ home: z.string(), files: z.array(z.string()), baseline: z.boolean() }),
  depends: { lookBaselineRead, lookFile, say },
  run: async (deps, { input: { home, files, baseline } }) => {
    const path = join(home, "design", ".easel", "look-baseline.json");
    const kept = baseline ? [] : await deps.lookBaselineRead.run({ input: path });
    const each = [];
    for (const file of files) {
      each.push(await deps.lookFile.run({ input: { home, path: file, baseline: kept } }));
    }

    if (baseline) {
      const keys = [...new Set(each.flatMap((one) => one.keys))].sort();
      await Bun.write(path, `${JSON.stringify({ keys }, null, 2)}\n`);
      const text = `look baseline: ${keys.length} findings kept in ${relative(home, path)}`;
      deps.say.run({ input: { json: { keys }, text } });
      return exits.ok;
    }

    const bad = each.reduce((total, one) => total + one.bad, 0);
    const head = `look: ${files.length} files, ${bad} new findings`;
    const text = [head, ...each.flatMap((one) => one.lines)].join("\n");
    deps.say.run({ input: { json: { files: files.length, bad }, text, error: bad > 0 } });
    return bad > 0 ? exits.no : exits.ok;
  },
});
