import { capsule, operation, resource, tag } from "@tinkered/core";
import { z } from "zod";

import { actStep } from "./layers";
import type { ActStep } from "./layers";

export type StageRun = { label: string };

export const phoneWidth = 768;

export const stageSteps = tag<readonly ActStep[]>({ label: "embed.stageSteps", default: [] });

export const stageMarks = tag<readonly string[]>({ label: "embed.stageMarks", default: [] });

export const markColor = "#f59e0b";

const easelId = /^[0-9a-f]{8}$/;

export const stageLog = resource({
  label: "embed.stageLog",
  factory: () => ({ runs: new Array<StageRun>() }),
});

const keptRuns = { role: "state", explain: "Each run that the easel stage saw, in order" } as const;

const caseClicks = { role: "worker", explain: "Clicks the steps of the case after start" } as const;

const annotationMarks = {
  role: "worker",
  explain: "Draws an outline on each element that an annotation names",
} as const;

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

export const markStyle = operation({
  label: "embed.markStyle",
  input: z.array(z.string()),
  run: (_, { input }) => {
    const ids = input.filter((id) => easelId.test(id));
    const head = globalThis.document?.head;
    if (head === undefined || head === null || ids.length === 0) {
      return { kind: "unmarked" as const };
    }

    const style = document.createElement("style");
    style.dataset.easelMarks = "";
    const targets = ids.map((id) => `[data-easel-id="${id}"]`).join(", ");
    style.textContent = `${targets} { outline: 2px solid ${markColor}; outline-offset: 2px; }`;
    head.append(style);
    return { kind: "marked" as const, count: ids.length };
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
  config: { act: stageSteps.optional, marks: stageMarks.optional },
  exports: { stageLog, stageList, stageAct, markStyle },
  governance: true,
  hooks: {
    async start(event) {
      await event.next();
      const marks = event.config.marks;
      const ids = marks.present ? [...marks.value] : [];
      if (ids.length > 0) {
        await event.run(markStyle, { input: ids }, annotationMarks);
      }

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
