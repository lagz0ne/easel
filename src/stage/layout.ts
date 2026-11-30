import { z } from "zod";

const label = z.string().trim().min(1).max(120);

export const stageFrame = z.object({
  key: z.string(),
  screen: z.string(),
  state: z.string(),
  role: z.string(),
  note: z.string().max(2_000).default(""),
  width: z.number().int().min(1).max(16_000).default(1024),
  height: z.number().int().min(1).max(16_000).default(768),
  value: z.unknown().optional(),
});

export type StageFrame = z.infer<typeof stageFrame>;

export const stageLayout = z.object({
  pages: z.array(
    z.object({
      name: label,
      sections: z.array(z.object({ name: label, frames: z.array(stageFrame) })),
    }),
  ),
});

export type StageLayout = z.infer<typeof stageLayout>;

export const screenStates = z.object({ name: z.string(), states: z.array(z.string()) });

export type ScreenStates = z.infer<typeof screenStates>;

export const stageSkip = z.object({
  screen: z.string(),
  state: z.string(),
  reason: z.string().min(1),
});

export type StageSkip = z.infer<typeof stageSkip>;

export const stageRules = [
  "stage/shape",
  "stage/key-twice",
  "stage/no-screen",
  "stage/no-state",
  "stage/no-role",
  "stage/answer",
  "stage/unplaced",
  "stage/key-gone",
  "stage/world",
  "stage/no-cell",
  "stage/layout",
  "stage/build",
] as const;

export const stageFinding = z.object({
  at: z.string(),
  rule: z.enum(stageRules),
  what: z.string(),
  fix: z.string(),
});

export type StageFinding = z.infer<typeof stageFinding>;
