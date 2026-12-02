import { createScope, operation, resource, tag, transport } from "@tinkered/core";
import type { Capsule, Operation, Scope, Tag } from "@tinkered/core";
import { preset } from "@tinkered/core/testing";
import { ScopeProvider } from "@tinkered/react";
import type { ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { z } from "zod";

import { answerOf, exampleCall } from "@/map/trial";
import { cellShape, unitReader } from "@/map/units";

import {
  stageAnswer,
  stageChoices,
  stageDataId,
  stageMark,
  stageOrder,
  stagePath,
  stageReply,
  stageShownMark,
} from "./reply";
import type { StageChoices } from "./reply";

const examples = z.record(z.string(), stageReply);

type Waiting = { call: string; kinds: string[]; give: (reply: transport.Reply) => void };

export const stageDecider = resource({
  label: "stage.decider",
  target: "scope",
  depends: { units: unitReader },
  factory: ({ units }) => {
    const waits = new Map<number, Waiting>();
    const now: { to: Window | null; choices: StageChoices; open: boolean; serial: number } = {
      to: null,
      choices: {},
      open: false,
      serial: 0,
    };

    const decider = {
      start: (to: Window | undefined, choices: StageChoices) => {
        now.to = to ?? null;
        now.choices = choices;
        now.open = false;
      },

      open: () => {
        now.open = true;
      },

      tellWaits: () => {
        const calls = [...waits].map(([id, wait]) => ({ id, call: wait.call, kinds: wait.kinds }));
        now.to?.postMessage({ easel: stageMark, kind: "waits", calls }, "*");
      },

      wait: (address: string): Promise<transport.Reply> | null => {
        const kinds = (now.choices[address] ?? []).map((choice) => choice.kind);
        if (!now.open || !now.to || kinds.length === 0) return null;

        return new Promise<transport.Reply>((give) => {
          now.serial += 1;
          waits.set(now.serial, { call: address, kinds, give });
          decider.tellWaits();
        });
      },

      pick: (id: number, kind: string) => {
        const wait = waits.get(id);
        const given = now.choices[wait?.call ?? ""]?.find((choice) => choice.kind === kind);
        if (!wait || !given) return;

        waits.delete(id);
        decider.tellWaits();
        wait.give(given.reply);
      },

      follow: (event: MouseEvent) => {
        const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
        if (!link) return;

        event.preventDefault();
        event.stopPropagation();
        const href = stagePath.safeParse(link.getAttribute("href"));
        if (href.success) {
          now.to?.postMessage({ easel: stageMark, kind: "go", href: href.data }, "*");
        }
      },

      tellState: (value: unknown) => {
        now.to?.postMessage({ easel: stageMark, kind: "state", state: units.kindOf(value) }, "*");
      },

      hear: (event: MessageEvent) => {
        if (!now.to || event.source !== now.to) return;
        const order = stageOrder.safeParse(event.data);
        if (order.success) {
          decider.pick(order.data.id, order.data.answer);
        }
      },
    };

    return decider;
  },
});

const waitShape = z.custom<(address: string) => Promise<transport.Reply> | null>(
  (value) => typeof value === "function",
);

export const stageReplies = operation({
  label: "stage.frameReplies",
  input: z.object({ answer: stageAnswer, examples, wait: waitShape }),
  run: (_, { input: { answer, examples, wait } }) => {
    const left = new Map(Object.entries(answer.replies).map(([call, list]) => [call, [...list]]));
    const never = new Promise<transport.Reply>(() => {});
    return (address: string): Promise<transport.Reply> => {
      const recorded = left.get(address)?.shift();
      if (recorded) return Promise.resolve(recorded);

      const example = examples[address];
      return wait(address) ?? (example ? Promise.resolve(example) : never);
    };
  },
});

export const watchedOf = tag<(address: string) => readonly transport.Reply[]>({
  label: "stage.watchedOf",
});

export const stageWatch: transport.Watch = operation({
  label: "stage.watch",
  input: transport.watchInput,
  depends: { watchedOf },
  run: async ({ watchedOf }, { input }) => {
    for (const reply of watchedOf(input.address)) input.push(reply);

    const left = input.left;
    if (!left || left.aborted) return;
    await new Promise<void>((done) => left.addEventListener("abort", () => done(), { once: true }));
  },
});

export const stageWatched = operation({
  label: "stage.frameWatched",
  input: stageAnswer,
  run:
    (_, { input: answer }) =>
    (address: string): readonly transport.Reply[] =>
      answer.replies[address] ?? [],
});

const frameExtra = z.object({
  capsules: z.array(z.custom<Capsule.Installable>()),
  tags: z.array(z.custom<Tag.Binding<unknown>>()),
});

export type FrameExtra = z.infer<typeof frameExtra>;

const unitShape = z.custom<Operation.Handle<unknown, unknown>>(
  (value) => typeof value === "object" && value !== null && "run" in value,
);

export const stageExtra = operation({
  label: "stage.frameExtra",
  input: z.object({ frameScope: unitShape.optional() }),
  run: async (_, { input: { frameScope } }): Promise<FrameExtra> => {
    if (!frameScope) return { capsules: [], tags: [] };

    const host = createScope();
    const made = await host.run(frameScope, { input: { call: exampleCall, watch: stageWatch } });
    await host.close();
    return frameExtra.parse(made);
  },
});

export const stageScope = operation({
  label: "stage.frameScope",
  input: z.object({
    cell: cellShape.optional(),
    actions: z.array(z.unknown()),
    answer: stageAnswer,
    examples,
    extra: frameExtra,
  }),
  depends: { units: unitReader, stageReplies, stageWatched, decider: stageDecider },
  run: ({ units, stageReplies, stageWatched, decider }, { input }) => {
    const { cell, answer, extra } = input;
    const found = input.actions.flatMap((unit) => units.actionOf(unit, cell) ?? []);
    const rpcs = [...new Set(found.flatMap((action) => action.rpcs))];
    const tags = [...new Set(found.flatMap((action) => action.tags))];

    const remote = { call: exampleCall, watch: stageWatch };
    const capsules: Capsule.Installable[] = [
      ...rpcs.map((rpc) => rpc({ remote })),
      ...extra.capsules,
    ];
    const quiet: Array<Tag.Binding<unknown>> = tags.map((tag) => ({ tag, value: () => undefined }));

    const reply = stageReplies.run({
      input: { answer, examples: input.examples, wait: decider.wait },
    });
    const watched = stageWatched.run({ input: answer });
    const presets: Scope.Preset[] =
      answer.value === undefined || cell === undefined ? [] : [preset<unknown>(cell, answer.value)];
    const bound = [
      { tag: answerOf, value: reply },
      { tag: watchedOf, value: watched },
    ];
    return { capsules, tags: [...bound, ...quiet, ...extra.tags], presets };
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
    cell: cellShape.optional(),
    frameScope: unitShape.optional(),
    actions: z.array(z.unknown()),
    examples,
    choices: stageChoices.optional(),
    to: z.custom<Window>((value) => typeof value === "object" && value !== null).optional(),
  }),
  depends: { stageScope, stageExtra, decider: stageDecider },
  run: async ({ stageScope, stageExtra, decider }, { input }) => {
    const { page, host, View, frameScope, choices, to, ...units } = input;
    const text = page.getElementById(stageDataId)?.textContent ?? "";
    const answer = jsonOf.pipe(stageAnswer).safeParse(text);
    if (!answer.success) {
      page.documentElement.setAttribute(stageShownMark, "noAnswer");
      return { kind: "noAnswer" } as const;
    }

    const extra = await stageExtra.run({ input: { frameScope } });
    const options = stageScope.run({ input: { ...units, answer: answer.data, extra } });
    const live = await createScope(options).ready;
    decider.start(to, choices ?? {});
    page.defaultView?.addEventListener("message", decider.hear);
    page.addEventListener("click", decider.follow, true);
    if (units.cell) {
      const held = live.controller(units.cell);
      held.watch(() => decider.tellState(held.get()));
    }
    createRoot(host).render(
      <ScopeProvider scope={live}>
        <View />
      </ScopeProvider>,
    );
    page.documentElement.setAttribute(stageShownMark, "shown");
    decider.open();
    return { kind: "shown" } as const;
  },
});
