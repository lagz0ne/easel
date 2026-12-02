import { Link } from "@tanstack/react-router";
import { useData } from "@tinkered/react";

import { stagePageList } from "./pages";

import "./switch.css";

export const stageLayers = ["canvas", "stage"] as const;

export type StageLayerName = (typeof stageLayers)[number];

export function LayerSwitch({ canvas, layer }: { canvas: string; layer: StageLayerName }) {
  const hasStage = useData(stagePageList({ canvas })).length > 0;
  if (!hasStage && layer === "canvas") return null;

  return (
    <nav className="e-stage-switch" aria-label="Layer">
      <Link
        to="/c/$canvas"
        params={{ canvas }}
        search={{ layer: "canvas" }}
        aria-current={layer === "canvas" ? "page" : undefined}
      >
        Canvas
      </Link>
      <Link
        to="/c/$canvas"
        params={{ canvas }}
        search={{ layer: "stage" }}
        aria-current={layer === "stage" ? "page" : undefined}
      >
        Stage
      </Link>
    </nav>
  );
}
