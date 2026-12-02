import { operation } from "@tinkered/core";
import { z } from "zod";

import { headsOutput } from "./contract";
import type { StageMember } from "./contract";
import { memberHashOf } from "./hash";
import { stageLayout } from "./layout";

export const recorded = z.object({
  value: z.unknown().optional(),
  replies: z.record(z.string(), z.array(z.unknown())),
});

export type Recorded = z.infer<typeof recorded>;

export const memberExtras = operation({
  label: "stage.memberExtras",
  input: z.object({
    value: z.unknown().optional(),
    answer: recorded.optional(),
    path: z.string().optional(),
  }),
  run: (_, { input: { value, answer, path } }) => {
    const kept = value ?? answer?.value;
    return {
      ...(kept === undefined ? {} : { value: kept }),
      ...(path === undefined ? {} : { path }),
      replies: answer?.replies ?? {},
    };
  },
});

export const membersOf = operation({
  label: "stage.membersOf",
  input: z.object({
    layout: stageLayout,
    modules: z.record(z.string(), z.string()),
    answers: z.record(z.string(), recorded),
    paths: z.record(z.string(), z.string()).optional(),
  }),
  depends: { memberExtras },
  run: ({ memberExtras }, { input: { layout, modules, answers, paths } }): StageMember[] =>
    layout.pages.flatMap((page, pageOrder) =>
      page.sections.flatMap((section, sectionOrder) =>
        section.frames.map((frame, order) => ({
          ...frame,
          ...memberExtras.run({
            input: { value: frame.value, answer: answers[frame.key], path: paths?.[frame.screen] },
          }),
          page: page.name,
          pageOrder,
          section: section.name,
          sectionOrder,
          order,
          module: modules[frame.screen] ?? "",
        })),
      ),
    ),
});

export const stageDelta = operation({
  label: "stage.delta",
  input: z.object({ members: z.custom<StageMember[]>(), heads: headsOutput }),
  depends: { memberHashOf },
  run: ({ memberHashOf }, { input: { members, heads } }) => {
    const set = members.filter(
      (member) => heads.hashes[member.key] !== memberHashOf.run({ input: member }),
    );
    const keys = new Set(members.map((member) => member.key));
    const drop = Object.keys(heads.hashes).filter((key) => !keys.has(key));
    return { set, drop };
  },
});

export const writeText = operation({
  label: "stage.writeText",
  input: z.object({
    canvas: z.string(),
    rev: z.number(),
    set: z.number(),
    dropped: z.number(),
    modules: z.number(),
    bytes: z.number(),
  }),
  run: (_, { input }) =>
    `stage ${input.canvas} rev ${input.rev}: ${input.set} set, ${input.dropped} dropped, ${input.modules} modules, ${input.bytes} B`,
});
