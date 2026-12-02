import { StageLayer } from "./layer";
import { StageGonePins, StagePinBar, StagePins } from "./pins";
import { StageWalkPlayer, WalkMark } from "./walk";

const pinViews = { Over: StagePins, Under: StagePinBar, Gone: StageGonePins };

const walkViews = { Mark: WalkMark, Player: StageWalkPlayer };

export default function StageView({ canvas }: { canvas: string }) {
  return <StageLayer canvas={canvas} pins={pinViews} walk={walkViews} />;
}
