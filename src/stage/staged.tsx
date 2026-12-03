import { resource, tag } from "@tinkered/core";
import { useData } from "@tinkered/react";
import type { ReactNode } from "react";

import { findText, rankNames } from "@/viewer/find";
import type { Staged } from "@/viewer/find";
import { stagePagePrefix, turnTo } from "@/viewer/pages";

import { stage } from "./index";
import { layerCanvas } from "./pages";

export const stageIndex = resource({
  label: "stage.index",
  config: { canvas: layerCanvas.required },
  depends: (c) => ({
    rows: stage.board.stageFrames.where({ canvas: c.canvas }),
    text: findText,
    rankNames,
  }),
  factory: ({ rows, text, rankNames }): Staged => {
    const sorted = [...rows.get()].sort(
      (a, b) => a.pageOrder - b.pageOrder || a.sectionOrder - b.sectionOrder || a.order - b.order,
    );
    const all = sorted.map((row) => ({
      id: row.key,
      name: `${row.screen} ${row.state} as ${row.role}`,
      page: stagePagePrefix + row.page,
    }));
    const pages = Object.fromEntries(all.map((one) => [one.id, one.page]));
    return { ...rankNames.run({ input: { all, text } }), pages };
  },
});

export function StagedRows({
  canvas,
  children,
}: {
  canvas: string;
  children: (staged: Staged) => ReactNode;
}) {
  const staged = useData(stageIndex({ canvas }));
  return <>{children(staged)}</>;
}

const layerFirst = tag<string>({ label: "stage.layerFirst" });

const layerParam = "layer";

export const openStageLayer = resource({
  label: "stage.openLayer",
  config: { canvas: layerCanvas.required, first: layerFirst.required },
  depends: { turnTo },
  factory: ({ turnTo }, { config: { canvas, first } }) => {
    queueMicrotask(() => {
      const url = new URL(location.href);
      url.searchParams.delete(layerParam);
      history.replaceState(history.state, "", url);
      if (first !== "") turnTo.run({ input: { canvas, page: first } });
    });
    return first;
  },
});

export function OldStageLink({
  canvas,
  first,
  children,
}: {
  canvas: string;
  first: string;
  children: ReactNode;
}) {
  useData(openStageLayer({ canvas, first }));
  return <>{children}</>;
}
