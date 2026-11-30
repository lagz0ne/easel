import { capsule } from "@tinkered/core";

import { stageApi, stageBoard } from "./contract";

export const stage = capsule({
  label: "stage",
  exports: { api: stageApi, board: stageBoard },
});
