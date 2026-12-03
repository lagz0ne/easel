import { resource, tag } from "@tinkered/core";

import type { BoardPage } from "./contract";
import { stage } from "./index";

export const layerCanvas = tag<string>({ label: "stage.layerCanvas" });

export const stagePageList = resource({
  label: "stage.pageList",
  config: { canvas: layerCanvas.required },
  depends: (c) => ({ pages: stage.board.stagePages.where({ canvas: c.canvas }) }),
  factory: ({ pages }): BoardPage[] => [...pages.get()].sort((a, b) => a.order - b.order),
});

export const stagePagesShown = resource({
  label: "stage.pagesShown",
  config: { canvas: layerCanvas.required },
  depends: (c) => ({
    pages: stagePageList({ canvas: c.canvas }),
    state: stage.board.status(stage.board.stagePages.where({ canvas: c.canvas })),
  }),
  factory: ({ pages, state }) => ({
    loaded: (state.get()?.status ?? "pending") !== "pending",
    pages: pages.get(),
  }),
});
