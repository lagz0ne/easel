import { data } from "@tinkered/core";

export type WalkTold =
  | { kind: "none" }
  | { kind: "noFrame"; href: string }
  | { kind: "offStage"; state: string };

export type StageWalk = {
  trail: readonly string[];
  told: WalkTold;
  compare: boolean;
  run: number;
};

export const stageWalk = data<StageWalk | null>({ label: "stage.walk", initial: null });

export const walkTalkId = "walk";

export const walkTrailCap = 50;

export const compareHeight = 420;
