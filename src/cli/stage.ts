import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { operation, tag } from "@tinkered/core";
import { z } from "zod";

import { canvasKey } from "@/frames/contract";
import { stage } from "@/stage";
import { applyOutput, stageOut, variantName } from "@/stage/contract";
import { stageDelta, writeText } from "@/stage/members";

import { exits } from "./exit";
import { say } from "./output";

export const stageVariants = z
  .array(variantName)
  .min(1)
  .max(12)
  .refine((names) => new Set(names).size === names.length, "a variant twice");

export const stageCommand = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("check"), canvas: canvasKey.optional() }),
  z.object({
    kind: z.literal("put"),
    canvas: canvasKey,
    allowDrop: z.boolean(),
    variants: stageVariants.optional(),
  }),
]);

export type StageCommand = z.infer<typeof stageCommand>;

export const stageRunner = tag<{ command: readonly string[]; cwd: string }>({
  label: "cli.stageRunner",
  default: { command: ["bun", "cmds/stage.ts"], cwd: "." },
});

export const stageTinker = tag<{ command: readonly string[]; cwd: string }>({
  label: "cli.stageTinker",
  default: { command: ["bun", "--bun", "tinker", "check"], cwd: "." },
});

export const runTinkerCheck = operation({
  label: "cli.runTinkerCheck",
  depends: { stageTinker },
  run: async ({ stageTinker }) => {
    const ran = Bun.spawn([...stageTinker.command], {
      cwd: stageTinker.cwd,
      stdout: "pipe",
      stderr: "pipe",
    });
    const [text, errors, exit] = await Promise.all([
      new Response(ran.stdout).text(),
      new Response(ran.stderr).text(),
      ran.exited,
    ]);
    return { exit, text: `${text}${errors}`.trimEnd() };
  },
});

export const runStageApp = operation({
  label: "cli.runStageApp",
  input: z.object({ last: z.string().optional(), variant: variantName.optional() }),
  depends: { stageRunner },
  run: async ({ stageRunner }, { input: { last, variant } }) => {
    const out = await mkdtemp(join(tmpdir(), "easel-stage-"));
    const lastArgs = last === undefined ? [] : ["--last", last];
    const ran = Bun.spawn([...stageRunner.command, "--out", out, ...lastArgs], {
      cwd: stageRunner.cwd,
      env: variant === undefined ? Bun.env : { ...Bun.env, EASEL_STAGE_VARIANT: variant },
      stdout: "pipe",
      stderr: "pipe",
    });

    const [text, errors, exit] = await Promise.all([
      new Response(ran.stdout).text(),
      new Response(ran.stderr).text(),
      ran.exited,
    ]);
    return { out, exit, text: `${text}${errors}`.trimEnd() };
  },
});

export const lastKeysOf = operation({
  label: "cli.stageLastKeys",
  input: z.object({ canvas: canvasKey, dir: z.string() }),
  depends: { heads: stage.api["stage.heads"] },
  run: async ({ heads }, { input: { canvas, dir } }) => {
    const { hashes } = await heads.run({ input: { canvas } });
    const path = join(dir, "last.json");
    await Bun.write(path, JSON.stringify(Object.keys(hashes)));
    return path;
  },
});

export const stageCheckRun = operation({
  label: "cli.stageCheck",
  input: z.object({ canvas: canvasKey.optional() }),
  depends: { runTinkerCheck, runStageApp, lastKeysOf, say },
  run: async ({ runTinkerCheck, runStageApp, lastKeysOf, say }, { input: { canvas } }) => {
    const tinker = await runTinkerCheck.run();
    if (tinker.exit !== 0) {
      say.run({ input: { json: tinker, text: tinker.text, error: true } });
      return exits.no;
    }

    const dir = await mkdtemp(join(tmpdir(), "easel-stage-last-"));
    const last =
      canvas === undefined ? undefined : await lastKeysOf.run({ input: { canvas, dir } });
    const ran = await runStageApp.run({ input: { last } });
    await rm(ran.out, { recursive: true, force: true });
    await rm(dir, { recursive: true, force: true });

    const ok = ran.exit === 0;
    say.run({ input: { json: { exit: ran.exit, text: ran.text }, text: ran.text, error: !ok } });
    return ok ? exits.ok : exits.no;
  },
});

const applied = z.object({ canvas: z.string(), answer: applyOutput, bytes: z.number() });

export const applyText = operation({
  label: "cli.stageApplyText",
  input: applied,
  depends: { writeText },
  run: ({ writeText }, { input: { canvas, answer, bytes } }) => {
    switch (answer.kind) {
      case "applied":
        return { exit: exits.ok, text: writeText.run({ input: { canvas, ...answer, bytes } }) };
      case "same":
        return { exit: exits.ok, text: `stage ${canvas} rev ${answer.rev}: same` };
      case "changed":
        return {
          exit: exits.no,
          text: `stage ${canvas}: another write made rev ${answer.rev}. Run easel stage put again.`,
        };
      case "keyGone":
        return {
          exit: exits.no,
          text: `stage ${canvas}: the write drops ${answer.keys.join(", ")}. Put the frames back, or run easel stage put with --allow-drop.`,
        };
      case "noModule":
      case "badModule":
        return {
          exit: exits.failed,
          text: `stage ${canvas}: the server refused the modules ${answer.names.join(", ")} (${answer.kind}). Run easel stage put again.`,
        };
      case "noCanvas":
        return {
          exit: exits.no,
          text: `stage: no canvas ${answer.canvas}. Make it with easel canvas new.`,
        };
    }
  },
});

const stageRunDir = z.object({ out: z.string(), variant: variantName.optional() });

export const runMembers = operation({
  label: "cli.stageRunMembers",
  input: z.object({ made: stageOut, variant: variantName.optional(), first: z.boolean() }),
  run: (_, { input: { made, variant, first } }) =>
    made.members.map((member) => {
      if (variant === undefined) return member;
      return { ...member, key: first ? member.key : `${member.key}@${variant}`, variant };
    }),
});

export const removeRunDirs = operation({
  label: "cli.stageRemoveRunDirs",
  input: z.array(stageRunDir),
  run: (_, { input: runs }) =>
    Promise.all(runs.map((one) => rm(one.out, { recursive: true, force: true }))),
});

export const stageWrite = operation({
  label: "cli.stageWrite",
  input: z.object({ runs: z.array(stageRunDir).min(1), canvas: canvasKey, allowDrop: z.boolean() }),
  depends: {
    heads: stage.api["stage.heads"],
    missing: stage.api["stage.missing"],
    stageDelta,
    runMembers,
  },
  run: async (deps, { input: { runs, canvas, allowDrop } }) => {
    const made = await Promise.all(
      runs.map(async (one) => ({
        ...one,
        made: stageOut.parse(JSON.parse(await Bun.file(join(one.out, "stage.json")).text())),
      })),
    );
    const members = made.flatMap((one, index) =>
      deps.runMembers.run({ input: { made: one.made, variant: one.variant, first: index === 0 } }),
    );
    const homes = new Map(made.flatMap((one) => one.made.modules.map((name) => [name, one.out])));
    const heads = await deps.heads.run({ input: { canvas } });
    const { set, drop } = deps.stageDelta.run({ input: { members, heads } });

    const names = [...new Set(set.map((member) => member.module))];
    const { missing } = await deps.missing.run({ input: { names } });
    const modules = await Promise.all(
      missing.map(async (name) => ({
        name,
        code: await Bun.file(join(homes.get(name) ?? "", "m", name)).text(),
      })),
    );
    return { canvas, base: heads.rev, set, drop, allowDrop, modules };
  },
});

export const stagePutRun = operation({
  label: "cli.stagePut",
  input: z.object({
    canvas: canvasKey,
    allowDrop: z.boolean(),
    variants: stageVariants.optional(),
  }),
  depends: {
    runStageApp,
    stageWrite,
    removeRunDirs,
    apply: stage.api["stage.apply"],
    applyText,
    say,
  },
  run: async (deps, { input: { canvas, allowDrop, variants } }) => {
    const runs: Array<z.infer<typeof stageRunDir>> = [];
    for (const variant of variants ?? [undefined]) {
      const ran = await deps.runStageApp.run({ input: { variant } });
      runs.push({ out: ran.out, variant });
      if (ran.exit !== 0) {
        await deps.removeRunDirs.run({ input: runs });
        const text = variant === undefined ? ran.text : `variant ${variant}: ${ran.text}`;
        deps.say.run({ input: { json: { exit: ran.exit, text }, text, error: true } });
        return exits.no;
      }
    }

    const write = await deps.stageWrite.run({ input: { runs, canvas, allowDrop } });
    await deps.removeRunDirs.run({ input: runs });
    const answer = await deps.apply.run({ input: write });
    const bytes = new TextEncoder().encode(JSON.stringify(write)).length;

    const told = deps.applyText.run({ input: { canvas, answer, bytes } });
    deps.say.run({
      input: { json: { ...answer, bytes }, text: told.text, error: told.exit !== 0 },
    });
    return told.exit;
  },
});

export const stageRun = operation({
  label: "cli.stage",
  input: stageCommand,
  depends: { stageCheckRun, stagePutRun },
  run: ({ stageCheckRun, stagePutRun }, { input }) => {
    switch (input.kind) {
      case "check":
        return stageCheckRun.run({ input });
      case "put":
        return stagePutRun.run({ input });
    }
  },
});
