import { operation, resource, tag } from "@tinkered/core";
import { z } from "zod";

import { frames } from "@/frames";
import { boardCase, caseValues } from "@/frames/cases";
import { fixtureSwitch } from "@/kit/fixtures";

export const caseOverBoard = operation({
  label: "viewer.caseOverBoard",
  input: z.object({ board: z.record(z.string(), z.string()), values: caseValues }),
  run: (_, { input: { board, values } }): Record<string, string> => {
    const set = { ...board, ...values.switches };
    return values.fixture === null ? set : { ...set, [fixtureSwitch]: values.fixture };
  },
});

const caseCanvas = tag<string>({ label: "viewer.caseCanvas" });

const caseFrame = tag<string>({ label: "viewer.caseFrame" });

export const frameCase = resource({
  label: "viewer.frameCase",
  config: { canvas: caseCanvas.required, id: caseFrame.required },
  depends: { shown: frames.board.frames },
  factory: ({ shown }, { config: { canvas, id } }) =>
    shown.get().find((one) => one.canvas === canvas && one.id === id)?.case ?? null,
});

const groupBox = z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() });

const groupFrame = groupBox.extend({
  id: z.string(),
  case: boardCase.nullable().optional(),
});

const groupCase = caseValues.extend({ id: z.string(), name: z.string() });

export const caseGroup = z.object({
  source: groupBox.extend({ id: z.string() }),
  cases: z.array(groupCase),
});

export type CaseGroup = z.infer<typeof caseGroup>;

export const caseGroupOf = operation({
  label: "viewer.caseGroupOf",
  input: z.object({ section: groupBox, frames: z.array(groupFrame) }),
  run: (_, { input: { section, frames } }): CaseGroup | null => {
    const inside = frames.filter((f) => {
      const [x, y] = [f.x + f.w / 2, f.y + f.h / 2];
      return (
        x >= section.x && x <= section.x + section.w && y >= section.y && y <= section.y + section.h
      );
    });
    const sourceIds = new Set(inside.flatMap((f) => (f.case ? [f.case.source] : [])));
    const source = inside.find((f) => !f.case && sourceIds.has(f.id));
    if (!source) return null;

    const cases = inside
      .filter((f) => f.case?.source === source.id)
      .sort((a, b) => a.y - b.y || a.x - b.x)
      .flatMap((f) =>
        f.case
          ? [{ id: f.id, name: f.case.name, fixture: f.case.fixture, switches: f.case.switches }]
          : [],
      );
    const { id, x, y, w, h } = source;
    return { source: { id, x, y, w, h }, cases };
  },
});

export const caseOnScreen = operation({
  label: "viewer.caseOnScreen",
  input: z.object({
    board: z.record(z.string(), z.string()),
    shown: z.record(z.string(), z.string()),
    cases: z.array(groupCase),
  }),
  depends: { caseOverBoard },
  run: ({ caseOverBoard }, { input: { board, shown, cases } }) => {
    const at = cases.findIndex((one) => {
      const over = Object.entries(caseOverBoard.run({ input: { board, values: one } }));

      return (
        over.length === Object.keys(shown).length &&
        over.every(([name, value]) => shown[name] === value)
      );
    });
    const found = cases[at];
    return found ? { name: found.name, n: at + 1 } : null;
  },
});

const casePage = tag<string>({ label: "viewer.casePage" });

export const caseGroups = resource({
  label: "viewer.caseGroups",
  config: { canvas: caseCanvas.required, page: casePage.required },
  depends: (c) => ({
    sections: frames.board.sections.where({ canvas: c.canvas, page: c.page }),
    list: frames.board.frames.where({ canvas: c.canvas, page: c.page }),
    caseGroupOf,
  }),
  factory: ({ sections, list, caseGroupOf }) => {
    const shown = list.get() ?? [];
    return (sections.get() ?? []).flatMap((section) => {
      const group = caseGroupOf.run({ input: { section, frames: [...shown] } });
      return group ? [{ section, ...group }] : [];
    });
  },
});
