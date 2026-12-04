import { capsule, operation, resource, tag } from "@tinkered/core";
import { z } from "zod";

import { actStep } from "./layers";
import type { ActStep } from "./layers";

export type StageRun = { label: string };

export const phoneWidth = 768;

export const stageSteps = tag<readonly ActStep[]>({ label: "embed.stageSteps", default: [] });

export const stageLog = resource({
  label: "embed.stageLog",
  factory: () => ({ runs: new Array<StageRun>() }),
});

const keptRuns = { role: "state", explain: "Each run that the easel stage saw, in order" } as const;

const caseClicks = { role: "worker", explain: "Clicks the steps of the case after start" } as const;

const labelled = z.object({ label: z.string() });

export const stageList = operation({
  label: "embed.stageList",
  depends: { stageLog },
  run: ({ stageLog }) => [...stageLog.runs],
});

export const actClick = operation({
  label: "embed.actClick",
  input: z.object({ selector: z.string(), waitMs: z.number() }),
  run: async (_, { input: { selector, waitMs } }) => {
    for (let waited = 0; waited <= waitMs; waited += 50) {
      const found = globalThis.document?.querySelector<HTMLElement>(selector);
      if (found !== null && found !== undefined) {
        found.click();
        return { kind: "clicked" as const, selector };
      }

      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return { kind: "missing" as const, selector };
  },
});

export const stageAct = operation({
  label: "embed.stageAct",
  input: z.object({ steps: z.array(actStep), width: z.number(), waitMs: z.number() }),
  depends: { actClick },
  run: async ({ actClick }, { input: { steps, width, waitMs } }) => {
    const place = width < phoneWidth ? "phone" : "wide";
    const done = [];
    for (const step of steps.filter((one) => (one.on ?? place) === place)) {
      done.push(await actClick.run({ input: { selector: step.click, waitMs } }));
    }
    return done;
  },
});

export const easelStage = capsule({
  label: "easel.stage",
  config: { act: stageSteps.optional },
  exports: { stageLog, stageList, stageAct },
  governance: true,
  hooks: {
    async start(event) {
      await event.next();
      const act = event.config.act;
      const steps = act.present ? [...act.value] : [];
      if (steps.length === 0) return;

      const width = globalThis.innerWidth ?? 0;
      void event.run(stageAct, { input: { steps, width, waitMs: 5000 } }, caseClicks);
    },
    run(event) {
      const unit = labelled.safeParse(Reflect.get(event, "target") ?? Reflect.get(event, "op"));
      const label = unit.success ? unit.data.label : "inline";
      void event.load(stageLog, keptRuns).then((log) => log.runs.push({ label }));
      return event.next();
    },
  },
});
