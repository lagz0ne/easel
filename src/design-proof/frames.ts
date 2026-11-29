import { operation } from "@tinkered/core";
import { z } from "zod";

import { livePage } from "@/live/screens";
import { liveColor } from "@/live/values";

import {
  CONTRAST_PAIRS,
  E8_PAGE,
  EPIC_PAGES,
  GATE_PAGES,
  LIBRARY,
  PRODUCT,
  READY,
  SCREEN,
  SYSTEM_PAGES,
  TOKEN_CONTRAST,
  blocksIn,
  canvasIn,
  tokensIn,
} from "./tables";
import type { CanvasFrame, Chosen, Finding, Frame, Kind, Themed, Tokens } from "./tables";

const themes = ["light", "dark"] as const;

export const chooseFrames = operation({
  label: "designProof.chooseFrames",
  input: canvasIn,
  run: (_, { input: canvas }): Chosen => {
    const shown = canvas.filter((c) => c.page !== livePage.key && c.page !== E8_PAGE);

    const epicKind = (f: CanvasFrame): Kind | undefined => {
      if (f.name.includes(" states: ")) return "sheet";
      if (GATE_PAGES.has(f.id)) return "page";

      return f.w === SCREEN.w && f.h === SCREEN.h ? "screen" : undefined;
    };
    const epicKinds = shown.map(epicKind);

    const kindOf = (f: CanvasFrame, at: number): Kind | undefined => {
      if (f.canvas === LIBRARY) return SYSTEM_PAGES.has(f.page) ? "main" : undefined;

      const kind = EPIC_PAGES[f.page] === undefined ? undefined : epicKinds[at];
      return kind ?? (READY.has(f.status) ? "ready" : undefined);
    };
    const kinds = shown.map(kindOf);

    const chosen: Chosen = { frames: [], ready: 0, drafts: 0, epics: new Map() };
    shown.forEach((f, at) => {
      const kind = kinds[at];
      const epic = EPIC_PAGES[f.page];
      if (kind === "ready") chosen.ready += 1;
      if (kind === undefined) {
        chosen.drafts += 1;
        return;
      }

      const frame: Frame = { id: f.id, kind, canvas: f.canvas, ...(epic ? { epic } : {}) };
      chosen.frames.push(frame);
      if (epic) chosen.epics.set(epic, (chosen.epics.get(epic) ?? 0) + 1);
    });
    return chosen;
  },
});

export const libraryTokens = operation({
  label: "designProof.libraryTokens",
  input: z.object({ canvas: canvasIn, tokens: blocksIn }),
  run: (_, { input: { canvas, tokens } }): Tokens => {
    const out = new Map<string, Themed>();
    for (const f of canvas.filter((c) => c.canvas === LIBRARY)) {
      for (const [name, themed] of tokens.get(f.id) ?? []) {
        out.set(name, { ...out.get(name), ...themed });
      }
    }
    return out;
  },
});

export const checkContrast = operation({
  label: "designProof.checkContrast",
  input: tokensIn,
  run: (_, { input: tokens }): Array<Finding> => {
    const lin = (c: string | undefined): number => {
      const v = Number.parseInt(c ?? "0", 16) / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };

    const luminance = (hex: string): number | undefined => {
      const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
      if (m === null) return undefined;

      const [r = 0, g = 0, b = 0] = [m[1], m[2], m[3]].map(lin);
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };

    const pairs = themes.flatMap((theme) => CONTRAST_PAIRS.map(([fg, bg]) => ({ fg, bg, theme })));
    const findingOf = ({ fg, bg, theme }: (typeof pairs)[number]): Array<Finding> => {
      const [a, b] = [tokens.get(fg)?.[theme] ?? "", tokens.get(bg)?.[theme] ?? ""].map(luminance);
      if (a === undefined || b === undefined) {
        return [
          {
            frame: LIBRARY,
            rule: "S14",
            what: `${fg} on ${bg} (${theme}) is not a #rrggbb colour`,
          },
        ];
      }

      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      const what = `${fg} on ${bg} (${theme}) is ${ratio.toFixed(2)}:1, under ${TOKEN_CONTRAST}:1`;
      return ratio < TOKEN_CONTRAST ? [{ frame: LIBRARY, rule: "S14", what }] : [];
    };
    return pairs.flatMap(findingOf);
  },
});

export const checkTokens = operation({
  label: "designProof.checkTokens",
  input: z.object({ library: tokensIn, frames: z.custom<Array<Frame>>(), tokens: blocksIn }),
  depends: { liveColor },
  run: ({ liveColor }, { input: { library, frames, tokens } }): Array<Finding> => {
    const used = frames
      .filter((one) => one.canvas === PRODUCT)
      .flatMap((f) => [...(tokens.get(f.id) ?? [])].map(([name, themed]) => ({ name, themed })));

    const items = used.flatMap(({ name, themed }) => {
      const own = library.get(name);
      if (own === undefined) {
        return [{ name, theme: "light" as const, copy: "", main: "", missing: true }];
      }

      return themes.map((theme) => {
        const copy = themed[theme] ?? "";
        return { name, theme, copy, main: own[theme] ?? "", missing: false };
      });
    });

    const sameOf = ({ copy, main, missing }: (typeof items)[number]): boolean => {
      if (missing || copy === "" || main === "" || copy === main) return true;

      const x = liveColor.run({ input: copy });
      const y = liveColor.run({ input: main });
      if (x.kind === "color" && y.kind === "color") return x.key === y.key;

      return copy.replace(/\s+/g, " ") === main.replace(/\s+/g, " ");
    };
    const sames = items.map(sameOf);

    return items.flatMap(({ name, theme, copy, main, missing }, at): Array<Finding> => {
      if (missing) {
        return [{ frame: PRODUCT, rule: "S13", what: `${name} is not in the design system` }];
      }

      const what = `${name} (${theme}) is ${copy}, the design system has ${main}`;
      return sames[at] === true ? [] : [{ frame: PRODUCT, rule: "S13", what }];
    });
  },
});
