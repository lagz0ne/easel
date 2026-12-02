import { data, operation, resource, tag } from "@tinkered/core";
import { useData, useResource, useRun } from "@tinkered/react";
import type { CSSProperties } from "react";
import { z } from "zod";

import { layoutKey } from "./contract";
import type { BoardFrame } from "./contract";
import { stage } from "./index";
import { askAnswer, stageEars, stageFrameDoc, stageSandbox, stageTalk, WaitPicks } from "./layer";
import type { FrameTalk, StagePinViews } from "./layer";
import { layerCanvas } from "./pages";
import { cancelStagePin, stagePinDraft, stagePinFor } from "./pins";
import { stageGoPost, stagePost, stageStatePost } from "./reply";
import type { StagePost } from "./reply";
import { compareHeight, stageWalk, walkTalkId, walkTrailCap } from "./walking";
import type { StageWalk, WalkTold } from "./walking";

import "./walk.css";

const rowsShape = z.custom<readonly BoardFrame[]>((value) => Array.isArray(value));

const rowShape = z.custom<BoardFrame>(
  (value) => typeof value === "object" && value !== null && "key" in value,
);

const noTold: WalkTold = { kind: "none" };

export const pathFits = operation({
  label: "stage.pathFits",
  input: z.object({ pattern: z.string(), href: z.string() }),
  run: (_, { input: { pattern, href } }) => {
    const [want, got] = [pattern, href].map((path) =>
      (path.split(/[?#]/)[0] ?? "").split("/").filter((part) => part !== ""),
    );
    if (!want || !got || want.length !== got.length) return null;

    const fits = want.every((part, at) => part.startsWith("$") || part === got[at]);
    return fits ? want.filter((part) => part.startsWith("$")).length : null;
  },
});

export const layoutFirst = operation({
  label: "stage.layoutFirst",
  input: rowsShape,
  run: (_, { input: rows }) =>
    [...rows].sort(
      (a, b) => a.pageOrder - b.pageOrder || a.sectionOrder - b.sectionOrder || a.order - b.order,
    )[0] ?? null,
});

export const walkTarget = operation({
  label: "stage.walkTarget",
  input: z.object({ rows: rowsShape, from: rowShape, href: z.string() }),
  depends: { pathFits, layoutFirst },
  run: ({ pathFits, layoutFirst }, { input: { rows, from, href } }) => {
    const fitting = rows.flatMap((row) => {
      const onMap = layoutKey.safeParse(row.key).success;
      if (!onMap || row.role !== from.role || row.path === undefined) return [];

      const free = pathFits.run({ input: { pattern: row.path, href } });
      return free === null ? [] : [{ row, free }];
    });
    const fewest = Math.min(...fitting.map((one) => one.free));
    const best = fitting.filter((one) => one.free === fewest).map((one) => one.row);
    return layoutFirst.run({ input: best });
  },
});

export const stateTarget = operation({
  label: "stage.stateTarget",
  input: z.object({ rows: rowsShape, from: rowShape, state: z.string() }),
  depends: { layoutFirst },
  run: ({ layoutFirst }, { input: { rows, from, state } }) =>
    layoutFirst.run({
      input: rows.filter(
        (row) =>
          layoutKey.safeParse(row.key).success &&
          row.screen === from.screen &&
          row.role === from.role &&
          row.state === state,
      ),
    }),
});

export const variantsOf = operation({
  label: "stage.variantsOf",
  input: z.object({ rows: rowsShape, of: rowShape }),
  run: (_, { input: { rows, of } }) => [
    ...rows.filter((row) => row.key === of.key),
    ...rows
      .filter((row) => row.key.startsWith(`${of.key}@`))
      .sort((a, b) => a.key.localeCompare(b.key)),
  ],
});

export const withoutWalkTalk = operation({
  label: "stage.withoutWalkTalk",
  input: z.custom<Readonly<Record<string, FrameTalk>>>(),
  run: (_, { input }) =>
    Object.fromEntries(Object.entries(input).filter(([id]) => id !== walkTalkId)),
});

export const startStageWalk = operation({
  label: "stage.startWalk",
  input: rowShape,
  depends: {
    walk: stageWalk.controller,
    talk: stageTalk.controller,
    pinFor: stagePinFor.controller,
    withoutWalkTalk,
    askAnswer,
  },
  run: async ({ walk, talk, pinFor, withoutWalkTalk, askAnswer }, { input: row }) => {
    walk.set({ trail: [row.key], told: noTold, compare: false, run: 0 });
    talk.set(withoutWalkTalk.run({ input: talk.get() }));
    pinFor.set(null);
    await askAnswer.run({ input: row });
    return { kind: "started" } as const;
  },
});

const walkPost = z.discriminatedUnion("kind", [stageGoPost, stageStatePost]);

const walkNow = z.custom<StageWalk>((value) => typeof value === "object" && value !== null);

export const walkTargetOf = operation({
  label: "stage.walkTargetOf",
  input: z.object({ post: walkPost, rows: rowsShape, from: rowShape }),
  depends: { walkTarget, stateTarget },
  run: ({ walkTarget, stateTarget }, { input: { post, rows, from } }) =>
    post.kind === "go"
      ? walkTarget.run({ input: { rows, from, href: post.href } })
      : stateTarget.run({ input: { rows, from, state: post.state } }),
});

export const walkNoFrame = operation({
  label: "stage.walkNoFrame",
  input: z.object({ now: walkNow, post: walkPost }),
  depends: { walk: stageWalk.controller, pinFor: stagePinFor.controller },
  run: ({ walk, pinFor }, { input: { now, post } }) => {
    if (post.kind === "go") {
      walk.set({ ...now, told: { kind: "noFrame", href: post.href } });
      return { kind: "noFrame" } as const;
    }

    walk.set({ ...now, told: { kind: "offStage", state: post.state } });
    pinFor.set(null);
    return { kind: "offStage" } as const;
  },
});

export const walkStep = operation({
  label: "stage.walkStep",
  input: z.object({ now: walkNow, post: walkPost, rows: rowsShape, shown: rowShape }),
  depends: {
    walk: stageWalk.controller,
    talk: stageTalk.controller,
    walkTargetOf,
    walkNoFrame,
    withoutWalkTalk,
    askAnswer,
  },
  run: async (deps, { input: { now, post, rows, shown } }) => {
    const target = deps.walkTargetOf.run({ input: { post, rows, from: shown } });
    if (target === null) return deps.walkNoFrame.run({ input: { now, post } });
    if (target.key === shown.key) return { kind: "same" } as const;

    const trail = [...now.trail, target.key].slice(-walkTrailCap);
    deps.walk.set({ ...now, trail, told: noTold });
    deps.talk.set(deps.withoutWalkTalk.run({ input: deps.talk.get() }));
    await deps.askAnswer.run({ input: target });
    return { kind: "moved" } as const;
  },
});

export const walkHeard = operation({
  label: "stage.walkHeard",
  input: z.object({ post: stagePost, rows: rowsShape }),
  depends: {
    walk: stageWalk.controller,
    talk: stageTalk.controller,
    draft: stagePinDraft.controller,
    walkStep,
  },
  run: async ({ walk, talk, draft, walkStep }, { input: { post, rows } }) => {
    const now = walk.get();
    const shown = rows.find((row) => row.key === now?.trail.at(-1));
    if (!now || !shown) return { kind: "notWalking" } as const;

    if (post.kind === "waits") {
      talk.set({ ...talk.get(), [walkTalkId]: { waits: post.calls, states: [], run: 0 } });
      return { kind: "waits" } as const;
    }
    if (draft.get() !== null || now.compare) return { kind: "held" } as const;
    return walkStep.run({ input: { now, post, rows, shown } });
  },
});

const heldWalk = operation({
  label: "stage.heldWalk",
  input: z.custom<StageWalk | null>(),
  depends: { draft: stagePinDraft.controller },
  run: ({ draft }, { input: now }) => now !== null && (draft.get() !== null || now.compare),
});

export const walkBack = operation({
  label: "stage.walkBack",
  depends: { walk: stageWalk.controller, talk: stageTalk.controller, heldWalk, withoutWalkTalk },
  run: ({ walk, talk, heldWalk, withoutWalkTalk }) => {
    const now = walk.get();
    if (!now) return { kind: "notWalking" } as const;
    if (heldWalk.run({ input: now })) return { kind: "held" } as const;
    if (now.trail.length < 2 && now.told.kind === "none") return { kind: "first" } as const;

    const trail = now.trail.length > 1 ? now.trail.slice(0, -1) : now.trail;
    walk.set({ ...now, trail, told: noTold, run: now.run + 1 });
    talk.set(withoutWalkTalk.run({ input: talk.get() }));
    return { kind: now.trail.length > 1 ? "back" : "again" } as const;
  },
});

export const walkCompare = operation({
  label: "stage.walkCompare",
  input: z.object({ rows: rowsShape }),
  depends: { walk: stageWalk.controller, draft: stagePinDraft.controller, variantsOf, askAnswer },
  run: async ({ walk, draft, variantsOf, askAnswer }, { input: { rows } }) => {
    const now = walk.get();
    if (!now) return { kind: "notWalking" } as const;
    if (draft.get() !== null) return { kind: "held" } as const;
    if (now.compare) {
      walk.set({ ...now, compare: false });
      return { kind: "off" } as const;
    }

    walk.set({ ...now, compare: true });
    const shown = rows.find((row) => row.key === now.trail.at(-1));
    const variants = shown ? variantsOf.run({ input: { rows, of: shown } }) : [];
    await Promise.all(variants.map((row) => askAnswer.run({ input: row })));
    return { kind: "on" } as const;
  },
});

export const walkClose = operation({
  label: "stage.walkClose",
  depends: {
    walk: stageWalk.controller,
    talk: stageTalk.controller,
    draft: stagePinDraft.controller,
    pinFor: stagePinFor.controller,
    withoutWalkTalk,
  },
  run: ({ walk, talk, draft, pinFor, withoutWalkTalk }) => {
    if (draft.get() !== null) return { kind: "held" } as const;

    walk.set(null);
    pinFor.set(null);
    talk.set(withoutWalkTalk.run({ input: talk.get() }));
    return { kind: "closed" } as const;
  },
});

export const walkEscape = operation({
  label: "stage.walkEscape",
  depends: {
    walk: stageWalk.controller,
    draft: stagePinDraft.controller,
    pinFor: stagePinFor.controller,
    cancel: cancelStagePin,
    walkClose,
  },
  run: ({ walk, draft, pinFor, cancel, walkClose }) => {
    const now = walk.get();
    if (!now) return { kind: "notWalking" } as const;
    if (draft.get() !== null || pinFor.get() !== null) {
      cancel.run();
      return { kind: "pinClosed" } as const;
    }
    if (now.compare) {
      walk.set({ ...now, compare: false });
      return { kind: "compareOff" } as const;
    }

    walkClose.run();
    return { kind: "closed" } as const;
  },
});

export const walkFit = data({ label: "stage.walkFit", initial: 1 });

export const walkPort = resource({
  label: "stage.walkPort",
  target: "scope",
  depends: { fit: walkFit.controller },
  factory: ({ fit }, ctx) => {
    const now: { element: HTMLElement | null; w: number; h: number } = {
      element: null,
      w: 1,
      h: 1,
    };
    const fitNow = () => {
      if (!now.element) return;

      const style = getComputedStyle(now.element);
      const across =
        now.element.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const down =
        now.element.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
      const room = Math.min(across / now.w, down / now.h);
      const next = room > 0 ? Math.min(1, room) : 1;
      if (Math.abs(next - fit.get()) > 0.001) fit.set(next);
    };
    const observer = new ResizeObserver(fitNow);
    ctx.defer(() => observer.disconnect());

    return {
      measure: (element: HTMLElement | null, w: number, h: number) => {
        now.w = w;
        now.h = h;
        if (element !== now.element) {
          if (now.element) observer.unobserve(now.element);
          now.element = element;
          if (element) observer.observe(element);
        }
        fitNow();
      },
    };
  },
});

const walkKey = tag<string>({ label: "stage.walkKey" });

export const walkVariants = resource({
  label: "stage.walkVariants",
  config: { canvas: layerCanvas.required, key: walkKey.required },
  depends: (c) => ({ rows: stage.board.stageFrames.where({ canvas: c.canvas }), variantsOf }),
  factory: ({ rows, variantsOf }, { config: { key } }) => {
    const all = rows.get();
    const of = all.find((row) => row.key === key);
    return of ? variantsOf.run({ input: { rows: all, of } }) : [];
  },
});

export function WalkMark({ row }: { row: BoardFrame }) {
  const start = useRun(startStageWalk);

  return (
    <button
      type="button"
      className="e-stage-walk-mark"
      aria-label={`Walk from ${row.key}`}
      onClick={() => start.run({ input: row })}
    >
      Walk
    </button>
  );
}

function WalkToldLine({ told }: { told: WalkTold }) {
  switch (told.kind) {
    case "none":
      return null;
    case "noFrame":
      return (
        <p className="e-stage-walk-told" role="status">
          No frame has {told.href}. The step stays.
        </p>
      );
    case "offStage":
      return (
        <p className="e-stage-walk-told" role="status">
          The screen shows the state {told.state}, and no frame has it. Request is off. Back shows
          the frame again.
        </p>
      );
  }
}

type BarProps = {
  walk: StageWalk;
  rows: readonly BoardFrame[];
  shown: BoardFrame | null;
  pins: StagePinViews;
};

function WalkActs({ walk, rows }: { walk: StageWalk; rows: readonly BoardFrame[] }) {
  const back = useRun(walkBack);
  const compare = useRun(walkCompare);
  const close = useRun(walkClose);
  const held = useData(stagePinDraft, (pin) => pin !== null);
  const atFirst = walk.trail.length < 2 && walk.told.kind === "none";

  return (
    <p className="e-stage-walk-acts">
      <button type="button" disabled={held || walk.compare || atFirst} onClick={() => back.run()}>
        Back
      </button>
      <button
        type="button"
        aria-pressed={walk.compare}
        disabled={held}
        onClick={() => compare.run({ input: { rows } })}
      >
        Compare
      </button>
      <button type="button" disabled={held} onClick={() => close.run()}>
        Close
      </button>
    </p>
  );
}

function WalkAsks({
  walk,
  shown,
  pins,
}: {
  walk: StageWalk;
  shown: BoardFrame;
  pins: StagePinViews;
}) {
  const talk = useData(stageTalk, (all) => all[walkTalkId]);
  const held = useData(stagePinDraft, (pin) => pin !== null);
  if (walk.compare || walk.told.kind === "offStage") return null;

  return (
    <>
      {talk && !held ? (
        <div className="e-stage-walk-wait" aria-label="Answers">
          <WaitPicks id={walkTalkId} waits={talk.waits} />
        </div>
      ) : null}
      <div className="e-stage-walk-ask">
        <pins.Under row={shown} />
      </div>
    </>
  );
}

function WalkBar({ walk, rows, shown, pins }: BarProps) {
  const steps = walk.trail.map((key) => {
    const row = rows.find((one) => one.key === key);
    return { key, text: row ? `${row.screen} · ${row.state}` : key };
  });

  return (
    <header className="e-stage-walk-bar">
      <p className="e-stage-walk-title">
        {shown ? `${shown.screen} · ${shown.state} as ${shown.role}` : "Walk"}
      </p>
      <ol className="e-stage-walk-trail" aria-label="Steps">
        {steps.map((step, at) => (
          <li key={`${at}-${step.key}`} aria-current={at === steps.length - 1 ? "step" : undefined}>
            {step.text}
          </li>
        ))}
      </ol>
      <WalkActs walk={walk} rows={rows} />
      <WalkToldLine told={walk.told} />
      {shown ? <WalkAsks walk={walk} shown={shown} pins={pins} /> : null}
    </header>
  );
}

type ScreenProps = {
  walk: StageWalk;
  rows: readonly BoardFrame[];
  shown: BoardFrame;
  pins: StagePinViews;
};

function WalkScreen({ walk, rows, shown, pins }: ScreenProps) {
  const ears = useResource(stageEars);
  const port = useResource(walkPort);
  const heard = useRun(walkHeard);
  const fit = useData(walkFit);
  const doc = useData(stageFrameDoc({ module: shown.module, hash: shown.hash }));
  const size: CSSProperties & Record<"--w" | "--h" | "--fit", number> = {
    "--w": shown.width,
    "--h": shown.height,
    "--fit": fit,
  };
  const name = `${shown.screen} ${shown.state} as ${shown.role}`;
  const listen = (post: StagePost) => heard.run({ input: { post, rows } });

  return (
    <div
      className="e-stage-walk-stage"
      ref={(element) => port.measure(element, shown.width, shown.height)}
    >
      <figure className="e-stage-walk-frame" data-key={shown.key} style={size}>
        <div className="e-stage-walk-box">
          {doc ? (
            <iframe
              key={`${shown.key}:${shown.hash}:${walk.run}`}
              ref={ears.hold(shown, walkTalkId, listen)}
              title={`${name} in the walk`}
              sandbox={stageSandbox}
              srcDoc={doc}
            />
          ) : (
            <p className="e-stage-card">{name}</p>
          )}
          <pins.Over row={shown} />
        </div>
      </figure>
    </div>
  );
}

function CompareCell({ row }: { row: BoardFrame }) {
  const doc = useData(stageFrameDoc({ module: row.module, hash: row.hash }));
  const size: CSSProperties & Record<"--w" | "--h" | "--s", number> = {
    "--w": row.width,
    "--h": row.height,
    "--s": Math.min(1, compareHeight / row.height),
  };
  const label = `${row.variant ?? row.key} · ${row.width}x${row.height}`;

  return (
    <figure className="e-stage-walk-cell" data-key={row.key} style={size}>
      <figcaption>{label}</figcaption>
      <div className="e-stage-walk-cellbox">
        {doc ? (
          <iframe title={`${label} in the compare`} sandbox={stageSandbox} srcDoc={doc} />
        ) : (
          <p className="e-stage-card">{row.key}</p>
        )}
      </div>
    </figure>
  );
}

function WalkCompare({ canvas, shown }: { canvas: string; shown: BoardFrame }) {
  const variants = useData(walkVariants({ canvas, key: shown.key }));

  return (
    <div className="e-stage-walk-compare" aria-label={`Compare ${shown.key}`}>
      {variants.map((row) => (
        <CompareCell key={row.key} row={row} />
      ))}
    </div>
  );
}

export function StageWalkPlayer({ canvas, pins }: { canvas: string; pins: StagePinViews }) {
  const walk = useData(stageWalk);
  const rows = useData(stage.board.stageFrames.where({ canvas }));
  const escape = useRun(walkEscape);
  if (!walk) return null;

  const key = walk.trail.at(-1) ?? "";
  const shown = rows.find((row) => row.key === key) ?? null;
  return (
    <section
      className="e-stage-walk"
      aria-label="Walk"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          escape.run();
        }
      }}
    >
      <WalkBar walk={walk} rows={rows} shown={shown} pins={pins} />
      {shown === null ? (
        <p className="e-stage-walk-note" role="status">
          No frame {key} on this stage. Close the walk.
        </p>
      ) : walk.compare ? (
        <WalkCompare canvas={canvas} shown={shown} />
      ) : (
        <WalkScreen walk={walk} rows={rows} shown={shown} pins={pins} />
      )}
    </section>
  );
}
