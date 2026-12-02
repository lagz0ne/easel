import { data, remoteData, rpc } from "@tinkered/core";
import { z } from "zod";

export const layoutKey = z
  .string()
  .max(80)
  .regex(/^[a-z0-9]+([.-][a-z0-9]+)*$/, "not a stage key: a-z, 0-9, and . or - between them");

export const variantName = z
  .string()
  .max(40)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "not a variant: a-z, 0-9, and - between them");

export const stageKey = z
  .string()
  .max(80)
  .regex(
    /^[a-z0-9]+([.-][a-z0-9]+)*(@[a-z0-9]+(-[a-z0-9]+)*)?$/,
    "not a stage key: a-z, 0-9, and . or - between them, then @ and a variant",
  );

export const screenPath = z
  .string()
  .max(200)
  .regex(/^\/(?!\/)/, "not a route pattern: it starts with one /");

export const moduleName = z.string().regex(/^[0-9a-f]{64}$/, "not a stage module name");

export const memberHash = z.string().regex(/^[0-9a-f]{64}$/, "not a member hash");

const order = z.number().int().min(0).max(100_000);

const side = z.number().int().min(1).max(16_000);

const label = z.string().trim().min(1).max(120);

export const stageMember = z.object({
  key: stageKey,
  screen: label,
  state: label,
  role: label,
  note: z.string().max(2_000),
  width: side,
  height: side,
  value: z.unknown().optional(),
  page: label,
  pageOrder: order,
  section: label,
  sectionOrder: order,
  order,
  module: moduleName,
  replies: z.record(z.string(), z.array(z.unknown())),
  path: screenPath.optional(),
  variant: variantName.optional(),
});

export type StageMember = z.infer<typeof stageMember>;

export const boardFrame = stageMember
  .omit({ value: true, replies: true })
  .extend({ canvas: z.string(), hash: memberHash });

export type BoardFrame = z.infer<typeof boardFrame>;

export const stageFrames = data({
  label: "stage.frames",
  mode: "keyed",
  parse: boardFrame,
  key: (one) => ({ canvas: one.canvas, page: one.page, key: one.key }),
});

export const boardPage = z.object({
  canvas: z.string(),
  page: z.string(),
  order: z.number(),
  frames: z.number(),
});

export type BoardPage = z.infer<typeof boardPage>;

export const stagePages = data({
  label: "stage.pages",
  mode: "keyed",
  parse: boardPage,
  key: (one) => ({ canvas: one.canvas, page: one.page }),
});

export const stageBoard = remoteData({ stagePages, stageFrames });

export const maxMembers = 2_000;

export const maxModules = 200;

export const stageModule = z.object({ name: moduleName, code: z.string().min(1) });

export const applyInput = z.object({
  canvas: z.string(),
  base: z.number().int().min(0),
  set: z
    .array(stageMember)
    .max(maxMembers)
    .refine(
      (list) => new Set(list.map((one) => one.key)).size === list.length,
      "a stage key twice",
    ),
  drop: z
    .array(stageKey)
    .max(maxMembers)
    .refine((keys) => new Set(keys).size === keys.length, "a stage key twice"),
  allowDrop: z.boolean(),
  modules: z.array(stageModule).max(maxModules),
});

export type ApplyInput = z.infer<typeof applyInput>;

export const applyOutput = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("applied"),
    rev: z.number(),
    set: z.number(),
    dropped: z.number(),
    modules: z.number(),
  }),
  z.object({ kind: z.literal("same"), rev: z.number() }),
  z.object({ kind: z.literal("changed"), rev: z.number() }),
  z.object({ kind: z.literal("keyGone"), keys: z.array(z.string()) }),
  z.object({ kind: z.literal("noModule"), names: z.array(z.string()) }),
  z.object({ kind: z.literal("badModule"), names: z.array(z.string()) }),
  z.object({ kind: z.literal("noCanvas"), canvas: z.string() }),
]);

export type ApplyOutput = z.infer<typeof applyOutput>;

export const headsOutput = z.object({ rev: z.number(), hashes: z.record(z.string(), memberHash) });

export const stageContracts = {
  "stage.heads": { input: z.object({ canvas: z.string() }), output: headsOutput },
  "stage.missing": {
    input: z.object({ names: z.array(moduleName).max(maxModules) }),
    output: z.object({ missing: z.array(z.string()) }),
  },
  "stage.apply": { input: applyInput, output: applyOutput },
  "stage.answer": {
    input: z.object({ canvas: z.string(), key: stageKey }),
    output: z.discriminatedUnion("kind", [
      z.object({
        kind: z.literal("found"),
        hash: memberHash,
        value: z.unknown().optional(),
        replies: stageMember.shape.replies,
      }),
      z.object({ kind: z.literal("gone") }),
    ]),
  },
} as const;

export const stageApi = rpc(stageContracts);

export const stageModulePath = "/api/stage/m/";

export const stageOut = z.object({ members: z.array(stageMember), modules: z.array(moduleName) });
