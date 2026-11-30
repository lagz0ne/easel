import { operation, resource, tag } from "@tinkered/core";
import { useData, useRun } from "@tinkered/react";
import { z } from "zod";

import { caseValues } from "@/frames/cases";

import { caseGroups, caseOnScreen } from "./cases";
import type { CaseGroup } from "./cases";
import { caseEdgeStep, caseHeadFarZoom } from "./settings";
import { pickCase, picksShown, pickView, stacksInAddress, stacksNow, stackView } from "./switches";

const stackCanvas = tag<string>({ label: "viewer.stackCanvas" });

const stackPage = tag<string>({ label: "viewer.stackPage" });

const edgeSteps = [2, 1] as const;

export const caseStacks = resource({
  label: "viewer.caseStacks",
  config: { canvas: stackCanvas.required, page: stackPage.required },
  depends: (c) => ({
    groups: caseGroups({ canvas: c.canvas, page: c.page }),
    stacks: stacksNow({}),
    picks: picksShown({}),
    step: caseEdgeStep,
    farZoom: caseHeadFarZoom,
    caseOnScreen,
  }),
  factory: ({ groups, stacks, picks, step, farZoom, caseOnScreen }) => {
    const [stacked, now] = [stacks.get(), picks.get()];
    return groups.get().map((group) => {
      const { id, x, y, w, h } = group.source;
      const edges = edgeSteps.map((n) => ({ x: x + n * step, y: y + n * step, w, h }));

      const shown = { ...now.board, ...now.frames[id] };
      const onScreen = caseOnScreen.run({
        input: { board: now.board, shown, own: now.frames[id] ?? {}, cases: group.cases },
      });
      const count = group.cases.length;
      const stackLabel = onScreen
        ? `${onScreen.name} · ${onScreen.n} of ${count}`
        : `not a case · ${count} cases`;
      const isStacked = stacked.includes(id);

      return {
        ...group,
        stacked: isStacked,
        edges,
        onScreen,
        label: isStacked ? stackLabel : `${count} cases`,
        headGrowsTo: 1 / farZoom,
      };
    });
  },
});

export const stackedCases = resource({
  label: "viewer.stackedCases",
  config: { canvas: stackCanvas.required, page: stackPage.required },
  depends: (c) => ({ groups: caseStacks({ canvas: c.canvas, page: c.page }) }),
  factory: ({ groups }) =>
    groups.get().flatMap((group) => (group.stacked ? group.cases.map((one) => one.id) : [])),
});

export function CaseEdges({ canvas, page }: { canvas: string; page: string }) {
  useData(stacksInAddress({}));
  const groups = useData(caseStacks({ canvas, page }));
  return (
    <>
      {groups.flatMap((group) =>
        group.stacked
          ? group.edges.map((edge, at) => (
              <div
                key={`${group.source.id}-${at}`}
                data-case-edge={group.source.id}
                aria-hidden="true"
                style={{
                  position: "absolute",
                  left: edge.x,
                  top: edge.y,
                  width: edge.w,
                  height: edge.h,
                  boxSizing: "border-box",
                  border: "1px solid var(--e-line)",
                  borderRadius: "var(--e-radius)",
                  background: "var(--e-card)",
                  pointerEvents: "none",
                }}
              />
            ))
          : [],
      )}
    </>
  );
}

export const pickGroupView = operation({
  label: "viewer.pickGroupView",
  input: z.object({
    id: z.string(),
    view: z.enum(["spread", stackView]),
    first: caseValues.nullable(),
  }),
  depends: { stacks: stacksNow({}), pickView, pickCase },
  run: ({ stacks, pickView, pickCase }, { input: { id, view, first } }) => {
    const toStack = view === stackView && !stacks.get().includes(id);
    if (toStack && first !== null) pickCase.run({ input: { id, values: first } });
    pickView.run({ input: { id, view } });
  },
});

type Shown = CaseGroup & {
  stacked: boolean;
  label: string;
  headGrowsTo: number;
  section: { name: string; w: number };
};

const viewButton = {
  font: "inherit",
  padding: "2px var(--e-2)",
  borderRadius: "var(--e-radius)",
  cursor: "pointer",
};

const pressedLook = {
  ...viewButton,
  border: "1px solid var(--e-primary)",
  background: "var(--e-primary)",
  color: "var(--e-on-primary)",
};

const freeLook = {
  ...viewButton,
  border: "1px solid var(--e-line)",
  background: "var(--e-card)",
  color: "var(--e-text)",
};

export function CaseGroupHead({ group }: { group: Shown }) {
  const pick = useRun(pickGroupView);
  const [first] = group.cases;
  const firstValues = first ? { fixture: first.fixture, switches: first.switches } : null;

  const views = [
    { view: "spread", name: "Spread", pressed: !group.stacked },
    { view: stackView, name: "Stack", pressed: group.stacked },
  ] as const;
  const growOnScreen = `min(var(--e-unzoom, 1), ${group.headGrowsTo})`;

  return (
    <div
      data-own-pointer=""
      data-case-head={group.source.id}
      style={{
        position: "absolute",
        left: 0,
        bottom: 0,
        maxWidth: `calc(${group.section.w}px / ${growOnScreen})`,
        boxSizing: "border-box",
        display: "flex",
        alignItems: "center",
        gap: "var(--e-2)",
        marginBottom: "calc(var(--e-size-1) * 2.5 * var(--e-unzoom, 1))",
        padding: "var(--e-1) var(--e-2)",
        border: "1px solid var(--e-line)",
        borderRadius: "var(--e-radius)",
        background: "var(--e-card)",
        fontSize: "var(--e-size-2)",
        whiteSpace: "nowrap",
        overflow: "hidden",
        transform: `scale(${growOnScreen})`,
        transformOrigin: "0 100%",
        pointerEvents: "auto",
      }}
    >
      <span
        style={{
          minWidth: 0,
          overflow: "hidden",
          textOverflow: "ellipsis",
          color: "var(--e-text)",
          fontWeight: "var(--e-w-strong)",
        }}
      >
        {group.section.name}
      </span>
      <span
        role="toolbar"
        aria-label={`View of ${group.section.name}`}
        style={{ display: "flex", flex: "none", gap: 2 }}
      >
        {views.map((one) => (
          <button
            key={one.view}
            type="button"
            aria-pressed={one.pressed}
            style={one.pressed ? pressedLook : freeLook}
            onClick={() =>
              pick.run({ input: { id: group.source.id, view: one.view, first: firstValues } })
            }
          >
            {one.name}
          </button>
        ))}
      </span>
      <span
        style={{
          minWidth: 0,
          color: "var(--e-muted)",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {group.label}
      </span>
    </div>
  );
}
