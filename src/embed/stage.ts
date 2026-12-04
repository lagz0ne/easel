import { capsule, operation, resource } from "@tinkered/core";
import { z } from "zod";

export type StageRun = { label: string };

export const stageLog = resource({
  label: "embed.stageLog",
  factory: () => ({ runs: new Array<StageRun>() }),
});

const keptRuns = { role: "state", explain: "Each run that the easel stage saw, in order" } as const;

const labelled = z.object({ label: z.string() });

export const stageList = operation({
  label: "embed.stageList",
  depends: { stageLog },
  run: ({ stageLog }) => [...stageLog.runs],
});

export const easelStage = capsule({
  label: "easel.stage",
  exports: { stageLog, stageList },
  governance: true,
  hooks: {
    run(event) {
      const unit = labelled.safeParse(Reflect.get(event, "target") ?? Reflect.get(event, "op"));
      const label = unit.success ? unit.data.label : "inline";
      void event.load(stageLog, keptRuns).then((log) => log.runs.push({ label }));
      return event.next();
    },
  },
});
