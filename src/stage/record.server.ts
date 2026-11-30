import { createScope, operation } from "@tinkered/core";
import type { Scope } from "@tinkered/core";
import { memory } from "@tinkered/core/testing";
import { z } from "zod";

import type { StageFrame } from "./layout";
import type { Recorded } from "./members";
import { stageReply } from "./reply";
import type { StageReply } from "./reply";

export const screenCall = z.object({ call: z.string(), input: z.unknown() });

export type ScreenCall = z.infer<typeof screenCall>;

export const worldShape = z.object({
  peer: z.custom<Scope.Handle>(
    (value) => typeof value === "object" && value !== null && "run" in value && "close" in value,
  ),
  headersOf: z.custom<(user: string | null) => Promise<Record<string, string>>>(
    (value) => typeof value === "function",
  ),
});

export type StageWorld = z.infer<typeof worldShape>;

export const recordReplies = operation({
  label: "stage.recordReplies",
  input: z.object({ world: worldShape, user: z.string().nullable(), calls: z.array(screenCall) }),
  run: async (_, { input: { world, user, calls } }) => {
    const headers = await world.headersOf(user);
    const client = await createScope({
      capsules: [memory.client({ peer: world.peer, headers })],
    }).ready;

    const replies: Record<string, StageReply[]> = {};
    for (const { call, input } of calls) {
      const reply = await client.run(memory.client.call, {
        input: { address: call, value: input, meta: headers },
      });
      replies[call] = [...(replies[call] ?? []), stageReply.parse(reply)];
    }

    await client.close();
    return replies;
  },
});

export const recordFrames = operation({
  label: "stage.recordFrames",
  input: z.object({
    world: worldShape,
    frames: z.custom<StageFrame[]>(),
    calls: z.record(z.string(), z.array(screenCall)),
    roles: z.record(z.string(), z.string().nullable()),
    samples: z.record(z.string(), z.record(z.string(), z.unknown())),
  }),
  depends: { recordReplies },
  run: async ({ recordReplies }, { input }) => {
    const { world, frames, calls, roles, samples } = input;
    const byRoleAndScreen = new Map<string, Record<string, StageReply[]>>();
    const answers: Record<string, Recorded> = {};

    for (const frame of frames) {
      const at = `${frame.role}\u0000${frame.screen}`;
      const user = roles[frame.role] ?? null;
      const replies =
        byRoleAndScreen.get(at) ??
        (await recordReplies.run({ input: { world, user, calls: calls[frame.screen] ?? [] } }));
      byRoleAndScreen.set(at, replies);

      const sample = samples[frame.screen]?.[frame.state];
      answers[frame.key] = { ...(sample === undefined ? {} : { value: sample }), replies };
    }
    return answers;
  },
});
