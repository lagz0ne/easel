import { operation } from "@tinkered/core";
import { z } from "zod";

import { layoutKey } from "./contract";
import { screenStates, stageLayout, stageSkip } from "./layout";
import type { StageFinding, StageFrame } from "./layout";

const refusalOf = z.custom<(value: unknown) => string | null>(
  (value) => typeof value === "function",
);

export const checkInput = z.object({
  layout: stageLayout,
  screens: z.array(screenStates),
  roles: z.array(z.string()),
  skip: z.array(stageSkip),
  refusals: z.record(z.string(), refusalOf),
  lastKeys: z.array(z.string()).nullable(),
});

export type CheckInput = z.infer<typeof checkInput>;

export const framesOfLayout = operation({
  label: "stage.framesOfLayout",
  input: stageLayout,
  run: (_, { input }) =>
    input.pages.flatMap((page) => page.sections.flatMap((section) => section.frames)),
});

export const keyFindings = operation({
  label: "stage.keyFindings",
  input: z.custom<StageFrame[]>(),
  run: (_, { input: frames }): StageFinding[] => {
    const shape = frames
      .filter((frame) => !layoutKey.safeParse(frame.key).success)
      .map((frame) => ({
        at: frame.key,
        rule: "stage/shape" as const,
        what: "the stage key has a character that is not a-z, 0-9, . or -",
        fix: "Rename the frame in ia.layout: lower case, with . or - between the words.",
      }));
    const seen = new Map<string, number>();
    for (const frame of frames) seen.set(frame.key, (seen.get(frame.key) ?? 0) + 1);

    const twice = [...seen]
      .filter(([, count]) => count > 1)
      .map(([key, count]) => ({
        at: key,
        rule: "stage/key-twice" as const,
        what: `${count} frames have this stage key`,
        fix: "Give each frame its own stage key in ia.layout, for example <role>.<screen>.<state>.",
      }));
    return [...shape, ...twice];
  },
});

export const frameFindings = operation({
  label: "stage.frameFindings",
  input: z.object({ frame: z.custom<StageFrame>(), given: checkInput }),
  run: (_, { input: { frame, given } }): StageFinding[] => {
    const screen = given.screens.find((one) => one.name === frame.screen);
    if (!screen) {
      const names = given.screens.map((one) => one.name).join(", ");
      return [
        {
          at: frame.key,
          rule: "stage/no-screen",
          what: `no screen ${frame.screen}`,
          fix: `Add the screen to stage.screens, or use one of: ${names}.`,
        },
      ];
    }

    const found: StageFinding[] = [];
    if (!screen.states.includes(frame.state)) {
      const what = `the map of ${screen.name} has no state ${frame.state}`;
      found.push({
        at: frame.key,
        rule: "stage/no-state",
        what,
        fix: `Use a state of the map: ${screen.states.join(", ")}.`,
      });
    }
    if (!given.roles.includes(frame.role)) {
      const what = `no role ${frame.role}`;
      found.push({
        at: frame.key,
        rule: "stage/no-role",
        what,
        fix: `Add the role to stage.roles, or use one of: ${given.roles.join(", ")}.`,
      });
    }

    const refused =
      frame.value === undefined ? null : (given.refusals[screen.name]?.(frame.value) ?? null);
    if (refused !== null) {
      const fix = "Change the value in ia.layout, or the world operation that makes it.";
      found.push({
        at: frame.key,
        rule: "stage/answer",
        what: `the cell of ${screen.name} refuses the value: ${refused}`,
        fix,
      });
    }
    return found;
  },
});

export const coverFindings = operation({
  label: "stage.coverFindings",
  input: z.object({ frames: z.custom<StageFrame[]>(), given: checkInput }),
  run: (_, { input: { frames, given } }): StageFinding[] => {
    const placed = new Set(frames.map((frame) => `${frame.screen}\u0000${frame.state}`));
    const skipped = new Set(given.skip.map((one) => `${one.screen}\u0000${one.state}`));
    const unplaced = given.screens.flatMap((screen) =>
      screen.states
        .filter((state) => !placed.has(`${screen.name}\u0000${state}`))
        .filter((state) => !skipped.has(`${screen.name}\u0000${state}`))
        .map((state) => ({
          at: screen.name,
          rule: "stage/unplaced" as const,
          what: `the state ${state} has no frame`,
          fix: `Add a frame for ${screen.name} ${state} in ia.layout, or list it in stage.skip with a reason.`,
        })),
    );

    const keys = new Set(frames.map((frame) => frame.key));
    const gone = (given.lastKeys ?? [])
      .filter((key) => !keys.has(key))
      .map((key) => ({
        at: key,
        rule: "stage/key-gone" as const,
        what: "this stage key is on the canvas, and not in this layout",
        fix: "Put the frame back, or run easel stage put with --allow-drop.",
      }));
    return [...unplaced, ...gone];
  },
});

export const stageCheck = operation({
  label: "stage.check",
  input: checkInput,
  depends: { framesOfLayout, keyFindings, frameFindings, coverFindings },
  run: (deps, { input }): StageFinding[] => {
    const frames = deps.framesOfLayout.run({ input: input.layout });
    const keys = deps.keyFindings.run({ input: frames });
    const each = frames.flatMap((frame) =>
      deps.frameFindings.run({ input: { frame, given: input } }),
    );
    const cover = deps.coverFindings.run({ input: { frames, given: input } });
    return [...keys, ...each, ...cover];
  },
});

export const findingText = operation({
  label: "stage.findingText",
  input: z.custom<StageFinding[]>(),
  run: (_, { input }) => {
    if (input.length === 0) return "stage check: OK";

    const lines = input.map((one) => `${one.at} ${one.rule} ${one.what}\n  ${one.fix}`);
    const next = "Next: fix each finding, then run easel stage check again.";
    return [...lines, `stage check: ${input.length} findings.`, next].join("\n");
  },
});
