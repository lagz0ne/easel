import { createScope, operation } from "@tinkered/core";
import type { Capsule, Scope, Tag, transport } from "@tinkered/core";
import { preset } from "@tinkered/core/testing";
import { ScopeProvider } from "@tinkered/react";
import type { ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { z } from "zod";

import { answerOf, exampleCall, exampleWatch } from "@/map/trial";
import { cellShape, unitReader } from "@/map/units";

export const stageDataId = "easel-stage";

export const stageShownMark = "data-stage-shown";

const faults = ["refused", "failed", "invalid", "encode", "decode", "missing", "link"] as const;

export const stageReply = z.union([
  z.object({ ok: z.literal(true), value: z.unknown() }),
  z.object({ ok: z.literal(false), kind: z.enum(faults), payload: z.unknown() }),
]);

export const stageAnswer = z.object({
  value: z.unknown().optional(),
  replies: z.record(z.string(), z.array(stageReply)),
});

export type StageAnswer = z.infer<typeof stageAnswer>;

const examples = z.record(z.string(), stageReply);

export const stageReplies = operation({
  label: "stage.frameReplies",
  input: z.object({ answer: stageAnswer, examples }),
  run: (_, { input: { answer, examples } }) => {
    const left = new Map(Object.entries(answer.replies).map(([call, list]) => [call, [...list]]));
    const never = new Promise<transport.Reply>(() => {});
    return (address: string): Promise<transport.Reply> => {
      const next = left.get(address)?.shift() ?? examples[address];
      return next ? Promise.resolve(next) : never;
    };
  },
});

export const stageScope = operation({
  label: "stage.frameScope",
  input: z.object({
    cell: cellShape,
    actions: z.array(z.unknown()),
    answer: stageAnswer,
    examples,
  }),
  depends: { units: unitReader, stageReplies },
  run: ({ units, stageReplies }, { input }) => {
    const { cell, answer } = input;
    const found = input.actions.flatMap((unit) => units.actionOf(unit, cell) ?? []);
    const rpcs = [...new Set(found.flatMap((action) => action.rpcs))];
    const tags = [...new Set(found.flatMap((action) => action.tags))];

    const capsules: Capsule.Installable[] = rpcs.map((rpc) =>
      rpc({ remote: { call: exampleCall, watch: exampleWatch } }),
    );
    const quiet: Array<Tag.Binding<unknown>> = tags.map((tag) => ({ tag, value: () => undefined }));

    const reply = stageReplies.run({ input: { answer, examples: input.examples } });
    const presets: Scope.Preset[] =
      answer.value === undefined ? [] : [preset<unknown>(cell, answer.value)];
    return { capsules, tags: [{ tag: answerOf, value: reply }, ...quiet], presets };
  },
});

const jsonOf = z.string().transform((text, ctx): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    ctx.addIssue({ code: "custom", message: "not JSON" });
    return z.NEVER;
  }
});

export const stageMount = operation({
  label: "stage.mount",
  input: z.object({
    page: z.custom<Document>((value) => value instanceof Document),
    host: z.custom<HTMLElement>((value) => value instanceof HTMLElement),
    View: z.custom<() => ReactElement>((value) => typeof value === "function"),
    cell: cellShape,
    actions: z.array(z.unknown()),
    examples,
  }),
  depends: { stageScope },
  run: async ({ stageScope }, { input }) => {
    const { page, host, View, ...units } = input;
    const text = page.getElementById(stageDataId)?.textContent ?? "";
    const answer = jsonOf.pipe(stageAnswer).safeParse(text);
    if (!answer.success) {
      page.documentElement.setAttribute(stageShownMark, "noAnswer");
      return { kind: "noAnswer" } as const;
    }

    const options = stageScope.run({ input: { ...units, answer: answer.data } });
    const live = await createScope(options).ready;
    createRoot(host).render(
      <ScopeProvider scope={live}>
        <View />
      </ScopeProvider>,
    );
    page.documentElement.setAttribute(stageShownMark, "shown");
    return { kind: "shown" } as const;
  },
});
