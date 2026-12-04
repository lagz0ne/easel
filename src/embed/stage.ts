import { capsule, data } from "@tinkered/core";

export type StageRun = { label: string };

export const stageRuns = data<StageRun[]>({ label: "embed.stageRuns", initial: [] });

const keptRuns = { role: "state", explain: "Each run that the easel stage saw, in order" } as const;

export const easelStage = capsule({
  label: "easel.stage",
  exports: { stageRuns },
  governance: true,
  hooks: {
    run(event) {
      const { target } = event;
      const label = "label" in target && typeof target.label === "string" ? target.label : "inline";
      event.load(stageRuns, keptRuns).update((list) => [...list, { label }]);
      return event.next();
    },
  },
});
