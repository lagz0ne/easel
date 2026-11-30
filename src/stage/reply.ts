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
