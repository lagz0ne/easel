import { z } from "zod";

export const stageDataId = "easel-stage";

export const stageShownMark = "data-stage-shown";

const faults = ["refused", "failed", "invalid", "encode", "decode", "missing", "link"] as const;

export const stageReply = z.union([
  z.object({ ok: z.literal(true), value: z.unknown() }),
  z.object({ ok: z.literal(false), kind: z.enum(faults), payload: z.unknown() }),
]);

export type StageReply = z.infer<typeof stageReply>;

export const stageAnswer = z.object({
  value: z.unknown().optional(),
  replies: z.record(z.string(), z.array(stageReply)),
});

export type StageAnswer = z.infer<typeof stageAnswer>;

export const stageChoices = z.record(
  z.string(),
  z.array(z.object({ kind: z.string(), reply: stageReply })),
);

export type StageChoices = z.infer<typeof stageChoices>;

export const stageMark = "stage";

export const stagePath = z
  .string()
  .max(2_000)
  .regex(/^\/(?!\/)/, "not a path of the app: it starts with one /");

export const stageWait = z.object({ id: z.number(), call: z.string(), kinds: z.array(z.string()) });

export type StageWait = z.infer<typeof stageWait>;

export const stageStatePost = z.object({
  easel: z.literal(stageMark),
  kind: z.literal("state"),
  state: z.string(),
});

export const stageGoPost = z.object({
  easel: z.literal(stageMark),
  kind: z.literal("go"),
  href: stagePath,
});

export const stagePost = z.discriminatedUnion("kind", [
  z.object({ easel: z.literal(stageMark), kind: z.literal("waits"), calls: z.array(stageWait) }),
  stageStatePost,
  stageGoPost,
]);

export type StagePost = z.infer<typeof stagePost>;

export const stageOrder = z.object({
  easel: z.literal(stageMark),
  kind: z.literal("answer"),
  id: z.number(),
  answer: z.string(),
});
