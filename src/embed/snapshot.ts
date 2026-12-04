import { operation } from "@tinkered/core";
import { z } from "zod";

export const snapshotsPath = "design/.easel/snapshots";

export const pushedPath = "design/.easel/pushed.json";

export const snapshotKey = z.string().regex(/^[\w.-]+@(\d+)x(\d+)$/, "not <case>@<width>x<height>");

export const snapshotBox = z.object({
  id: z.string().regex(/^[0-9a-f]{8}$/),
  x: z.number(),
  y: z.number(),
  w: z.number(),
  h: z.number(),
});

export type SnapshotBox = z.infer<typeof snapshotBox>;

export const snapshotMeta = z.object({
  case: z.string(),
  size: z.string().regex(/^\d+x\d+$/),
  base: z.string(),
  boxes: z.array(snapshotBox),
});

export const pushedFrame = z.object({
  id: z.string().regex(/^[0-9a-f]{12}$/),
  version: z.number(),
  hash: z.string(),
});

export type PushedFrame = z.infer<typeof pushedFrame>;

export const pushedFile = z.object({
  canvas: z.string(),
  frames: z.record(z.string(), pushedFrame),
});

export type PushedFile = z.infer<typeof pushedFile>;

export const boxAt = operation({
  label: "embed.boxAt",
  input: z.object({ boxes: z.array(snapshotBox), x: z.number(), y: z.number() }),
  run: (_, { input: { boxes, x, y } }) => {
    const under = boxes.filter(
      (box) => x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h,
    );
    const smallest = under.toSorted((a, b) => a.w * a.h - b.w * b.h)[0];
    if (smallest === undefined) {
      return { kind: "none" as const };
    }

    return { kind: "found" as const, box: smallest };
  },
});
