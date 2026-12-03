import { data, operation, resource, tag } from "@tinkered/core";
import { z } from "zod";

import { frames } from "@/frames";
import { firstPage } from "@/frames/contract";

import { openMenu } from "./overlays";
import { stage } from "./stage";

const pagesCanvas = tag<string>({ label: "viewer.pagesCanvas" });

const pagesPage = tag<string>({ label: "viewer.pagesPage" });

const pagesStage = tag<string>({ label: "viewer.pagesStage" });

export const pageParam = "page";

export const stagePagePrefix = "stage:";

export const stageKeysShape = z.object({ loaded: z.boolean(), keys: z.array(z.string()) });

export const noStageKeys = JSON.stringify({ loaded: true, keys: [] });

export const pagePicked = data<{ canvas: string; page: string } | null>({
  label: "viewer.pagePicked",
  initial: null,
});

export const addressPage = resource({
  label: "viewer.addressPage",
  factory: () => new URLSearchParams(location.search).get(pageParam),
});

export const pageList = resource({
  label: "viewer.pageList",
  config: { canvas: pagesCanvas.required },
  depends: (c) => ({ all: frames.board.pages.where({ canvas: c.canvas }) }),
  factory: ({ all }) => (all.get() ?? []).toSorted((a, b) => a.order - b.order),
});

const keepsStagePage = operation({
  label: "viewer.keepsStagePage",
  input: z.object({ wanted: z.string().nullable(), stageKeys: stageKeysShape }),
  run: (_, { input: { wanted, stageKeys } }) => {
    if (wanted === null || !wanted.startsWith(stagePagePrefix)) return false;

    return !stageKeys.loaded || stageKeys.keys.includes(wanted);
  },
});

const pageToShow = operation({
  label: "viewer.pageToShow",
  input: z.object({
    wanted: z.string().nullable(),
    keys: z.array(z.string()),
    loaded: z.boolean(),
    stageKeys: stageKeysShape,
  }),
  depends: { keepsStagePage },
  run: ({ keepsStagePage }, { input: { wanted, keys, loaded, stageKeys } }) => {
    if (keepsStagePage.run({ input: { wanted, stageKeys } })) return wanted;
    if (!loaded) return wanted;
    if (wanted !== null && keys.includes(wanted)) return wanted;

    return keys[0] ?? firstPage.key;
  },
});

export const shownPage = resource({
  label: "viewer.shownPage",
  config: { canvas: pagesCanvas.required, stage: pagesStage.required },
  depends: (c) => ({
    list: pageList({ canvas: c.canvas }),
    state: frames.board.status(frames.board.pages.where({ canvas: c.canvas })),
    picked: pagePicked,
    asked: addressPage,
    pageToShow,
  }),
  factory: ({ list, state, picked, asked, pageToShow }, ctx) => {
    const wanted = picked?.canvas === ctx.config.canvas ? picked.page : asked;
    const keys = list.get().map((p) => p.key);
    const loaded = (state.get()?.status ?? "pending") !== "pending";
    const stageKeys = stageKeysShape.parse(JSON.parse(ctx.config.stage));
    return pageToShow.run({ input: { wanted, keys, loaded, stageKeys } });
  },
});

export const pageInAddress = resource({
  label: "viewer.pageInAddress",
  config: { canvas: pagesCanvas.required, stage: pagesStage.required },
  depends: (c) => ({ page: shownPage({ canvas: c.canvas, stage: c.stage }) }),
  factory: ({ page }) => {
    const now = page.get();
    const url = new URL(location.href);
    if (now === null || url.searchParams.get(pageParam) === now) return now;

    url.searchParams.set(pageParam, now);
    history.replaceState(history.state, "", url);
    return now;
  },
});

export const shellBoxes = resource({
  label: "viewer.shellBoxes",
  config: { canvas: pagesCanvas.required, page: pagesPage.required },
  depends: (c) => ({
    list: frames.board.frames.where({ canvas: c.canvas, page: c.page }),
    at: stage,
  }),
  factory: ({ list, at }) => {
    const now = list.get() ?? [];
    at.rebox(now);
    return now.length;
  },
});

export const turnTo = operation({
  label: "viewer.turnTo",
  input: z.object({ canvas: z.string(), page: z.string() }),
  depends: { picked: pagePicked.controller },
  run: ({ picked }, { input }) => picked.set(input),
});

export const pickPage = operation({
  label: "viewer.pickPage",
  input: z.object({ canvas: z.string(), page: z.string(), shown: z.string() }),
  depends: { at: stage, menu: openMenu.controller, turnTo },
  run: ({ at, menu, turnTo }, { input: { canvas, page, shown } }) => {
    menu.set(null);
    at.dropGoal();
    if (page === shown) return at.fit();

    turnTo.run({ input: { canvas, page } });
  },
});

const spot = z.object({ x: z.number(), y: z.number() });

export const showFrameOf = operation({
  label: "viewer.showFrameOf",
  input: z.object({ canvas: z.string(), id: z.string(), spot: spot.nullable() }),
  depends: { ask: frames.pass["share.frame"], at: stage, turnTo },
  run: async ({ ask, at, turnTo }, { input: { canvas, id, spot } }) => {
    const answer = await ask.run({ input: { canvas, id } });
    switch (answer.kind) {
      case "found":
        at.seek(
          spot
            ? { to: "spot", page: answer.page, id, ...spot }
            : { to: "frame", page: answer.page, id },
        );
        turnTo.run({ input: { canvas, page: answer.page } });
        return answer;
      case "gone":
        return answer;
    }
  },
});

export const showRequest = operation({
  label: "viewer.showRequest",
  input: z.object({
    canvas: z.string(),
    shown: z.string(),
    here: z.boolean(),
    r: z.object({
      frameId: z.string().nullable(),
      page: z.string().nullable(),
      x: z.number(),
      y: z.number(),
    }),
    gone: z.object({ page: z.string(), x: z.number(), y: z.number() }).nullable(),
    stageFrame: z.object({ key: z.string(), page: z.string() }).nullable(),
  }),
  depends: { at: stage, turnTo, showFrameOf },
  run: async ({ at, turnTo, showFrameOf }, { input }) => {
    const { canvas, shown, here, r, gone, stageFrame } = input;
    const { frameId: id, x, y } = r;
    if (stageFrame !== null) {
      at.seek({ to: "spot", page: stageFrame.page, id: stageFrame.key, x, y });
      return turnTo.run({ input: { canvas, page: stageFrame.page } });
    }
    if (id === null) {
      const page = r.page ?? shown;
      at.seek({ to: "point", page, x, y });
      return turnTo.run({ input: { canvas, page } });
    }
    if (here) return at.seek({ to: "spot", page: shown, id, x, y });
    if (gone === null) {
      await showFrameOf.run({ input: { canvas, id, spot: { x, y } } });
      return;
    }

    at.seek({ to: "point", ...gone });
    turnTo.run({ input: { canvas, page: gone.page } });
  },
});
