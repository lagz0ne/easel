import { join } from "node:path";

import { operation } from "@tinkered/core";
import { z } from "zod";

import { exits } from "./exit";
import {
  optionActCommand,
  optionCommand,
  optionDrop,
  optionMerge,
  optionNew,
  optionPatch,
  optionShow,
  optionTake,
  optionWhere,
  pathExists,
} from "./option";
import { optionCheck } from "./option-check";
import { say } from "./output";

export const optionAct = operation({
  label: "cli.optionAct",
  input: z.object({
    home: z.string(),
    root: z.string(),
    options: z.string(),
    act: optionActCommand,
  }),
  depends: { optionTake, optionShow, optionMerge, optionPatch, optionDrop, optionCheck },
  run: (deps, { input: { home, root, options, act } }) => {
    const at = { root, options, name: act.name };
    switch (act.kind) {
      case "take":
        return deps.optionTake.run({
          input: { ...at, home, paths: act.paths, remove: act.remove },
        });
      case "show":
        return deps.optionShow.run({ input: at });
      case "merge":
        return deps.optionMerge.run({ input: at });
      case "patch":
        return deps.optionPatch.run({ input: at });
      case "drop":
        return deps.optionDrop.run({ input: { options, name: act.name } });
      case "check":
        return deps.optionCheck.run({ input: { ...at, home } });
    }
  },
});

export const optionRun = operation({
  label: "cli.option",
  input: z.object({ home: z.string(), act: optionCommand }),
  depends: { optionWhere, pathExists, optionNew, optionAct, say },
  run: async (deps, { input: { home, act } }) => {
    const where = await deps.optionWhere.run({ input: home });
    if (where.kind === "noRepo") {
      const text = `option: ${home} is not in a git repo. Run easel option in the folder of the app.`;
      deps.say.run({ input: { json: { git: where.why }, text, error: true } });
      return exits.no;
    }

    const { root, options } = where;
    if (act.kind === "new") {
      return deps.optionNew.run({ input: { options, name: act.name, from: act.from } });
    }

    if (!(await deps.pathExists.run({ input: join(options, act.name, "option.json") }))) {
      const text = `option: no option ${act.name} in design/options. Run: easel option new ${act.name}`;
      deps.say.run({ input: { json: { missing: act.name }, text, error: true } });
      return exits.no;
    }

    return deps.optionAct.run({ input: { home, root, options, act } });
  },
});
