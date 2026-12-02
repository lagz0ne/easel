import { StageLayer } from "./layer";
import { StageGonePins, StagePinBar, StagePins } from "./pins";

const pinViews = { Over: StagePins, Under: StagePinBar, Gone: StageGonePins };

export default function StageView({ canvas }: { canvas: string }) {
  return <StageLayer canvas={canvas} pins={pinViews} />;
}
