import { resource, tag } from "@tinkered/core";
import { useData, useResource } from "@tinkered/react";
import { Fragment, memo } from "react";

import { arrangeGap } from "@/frames/arrange";
import { requestMode } from "@/viewer/draft";
import { liveSet, painted, paintScript, stage as viewerStage } from "@/viewer/stage";

import type { BoardFrame } from "./contract";
import { stage } from "./index";
import {
  askAnswer,
  StageDecision,
  stageEars,
  stageFrameDoc,
  stageMarked,
  stageSandbox,
  stageSections,
  stageTalk,
} from "./layer";
import { layerCanvas } from "./pages";
import { StageGonePins, StagePinDraft, StagePins } from "./pins";
import { StageWalkPlayer, WalkMark } from "./walk";
import { stageWalk } from "./walking";

import "./canvas-frames.css";

export const stageRowGap = 160;

const framesPage = tag<string>({ label: "stage.framesPage" });

type Placed = BoardFrame & { x: number; y: number };

type PlacedSection = { name: string; x: number; y: number; frames: Placed[] };

export const stagePlaces = resource({
  label: "stage.places",
  config: { canvas: layerCanvas.required, page: framesPage.required },
  depends: (c) => ({
    sections: stageSections({ canvas: c.canvas, page: c.page }),
    at: viewerStage,
  }),
  factory: ({ sections, at }) => {
    const placed: PlacedSection[] = [];
    let top = 0;
    for (const section of sections.get()) {
      let left = 0;
      const frames: Placed[] = [];
      for (const row of section.frames) {
        frames.push({ ...row, x: left, y: top });
        left += row.width + arrangeGap;
      }
      placed.push({ name: section.name, x: 0, y: top, frames });
      top += Math.max(0, ...section.frames.map((row) => row.height)) + stageRowGap;
    }
    at.rebox(
      placed.flatMap((section) =>
        section.frames.map((f) => ({ id: f.key, x: f.x, y: f.y, w: f.width, h: f.height })),
      ),
    );
    return placed;
  },
});

export const stageLiveAsks = resource({
  label: "stage.liveAsks",
  config: { canvas: layerCanvas.required, page: framesPage.required },
  depends: (c) => ({
    rows: stage.board.stageFrames.where({ canvas: c.canvas, page: c.page }),
    live: liveSet,
    askAnswer,
  }),
  factory: ({ rows, live, askAnswer }) => {
    const asks = rows.get().filter((row) => live.includes(row.key));
    queueMicrotask(() => void Promise.all(asks.map((row) => askAnswer.run({ input: row }))));
    return asks.length;
  },
});

type DocRef = (element: HTMLIFrameElement | null) => (() => void) | undefined;

export const stageDocRefs = resource({
  label: "stage.docRefs",
  target: "scope",
  depends: { at: viewerStage, ears: stageEars },
  factory: ({ at, ears }) => {
    const refs = new Map<string, DocRef>();
    return (row: BoardFrame, run: number) => {
      const id = [row.key, row.hash, run].join(" ");
      if (!refs.has(id)) {
        const hold = ears.hold(row);
        refs.set(id, (element: HTMLIFrameElement | null) => {
          if (!element) return undefined;

          const dropDoc = at.doc(element);
          const dropEar = hold(element);
          return () => {
            refs.delete(id);
            dropDoc?.();
            dropEar?.();
          };
        });
      }
      return refs.get(id);
    };
  },
});

type DocProps = { row: Placed; version: number; name: string; run: number };

function StageLiveDoc({ row, version, name, run }: DocProps) {
  const refOf = useResource(stageDocRefs);
  const doc = useData(stageFrameDoc({ module: row.module, hash: row.hash }));
  if (doc === null) return null;

  return (
    <iframe
      ref={refOf(row, run)}
      className="e-doc"
      title={name}
      sandbox={stageSandbox}
      data-id={row.key}
      data-version={version}
      srcDoc={doc + paintScript.replace("__V__", String(version))}
    />
  );
}

const StageShell = memo(function StageShell({ row }: { row: Placed }) {
  const at = useResource(viewerStage);
  const live = useData(liveSet, (ids) => ids.includes(row.key));
  const shown = useData(painted, (p) => p[row.key]);
  const talk = useData(stageTalk, (all) => all[row.key]);
  const marked = useData(
    stageMarked,
    (one) => one?.screen === row.screen && one.role === row.role && one.state === row.state,
  );
  const version = Number.parseInt(row.hash.slice(0, 12), 16);
  const name = `${row.screen} ${row.state} as ${row.role}`;
  const run = talk?.run ?? 0;

  return (
    <div
      className="e-shell"
      ref={at.shell}
      role="group"
      aria-label={name}
      data-id={row.key}
      data-x={row.x}
      data-y={row.y}
      data-w={row.width}
      data-h={row.height}
      data-locked=""
      data-screen={row.screen}
      data-role={row.role}
      data-state={row.state}
      data-marked={marked ? "" : undefined}
      style={{ left: row.x, top: row.y, width: row.width, height: row.height }}
    >
      <div className="e-label" data-label>
        <span className="e-label-name">
          {row.role} · {row.state}
        </span>
        <WalkMark row={row} />
      </div>
      {live ? (
        <StageLiveDoc
          key={`${row.hash}:${run}`}
          row={row}
          version={version}
          name={name}
          run={run}
        />
      ) : null}
      <div className="e-card" hidden={live && shown === version}>
        <p className="e-stage-card">{name}</p>
      </div>
      <StageAsks row={row} />
    </div>
  );
});

function StageAsks({ row }: { row: Placed }) {
  const asking = useData(requestMode);
  const walking = useData(stageWalk, (one) => one !== null);
  const talk = useData(stageTalk, (all) => all[row.key]);

  return (
    <>
      <StagePins row={row} picking={asking && !walking} />
      <div className="e-stage-under" data-own-pointer="">
        {walking ? null : <StagePinDraft row={row} />}
        {talk ? <StageDecision row={row} talk={talk} /> : null}
      </div>
    </>
  );
}

export default function StageFrames({ canvas, page }: { canvas: string; page: string }) {
  const part = stage.board.stageFrames.where({ canvas, page });
  useData(part);
  const state = useData(stage.board.status(part));
  if ((state?.status ?? "pending") === "pending") return null;

  return <StagePageFrames canvas={canvas} page={page} />;
}

function StagePageFrames({ canvas, page }: { canvas: string; page: string }) {
  const sections = useData(stagePlaces({ canvas, page }));
  useData(stageLiveAsks({ canvas, page }));

  return (
    <>
      {sections.map((section) => (
        <Fragment key={section.name}>
          <div
            className="e-section"
            data-section={section.name}
            style={{ left: section.x, top: section.y }}
          >
            <p className="e-section-name">{section.name}</p>
          </div>
          {section.frames.map((row) => (
            <StageShell key={row.key} row={row} />
          ))}
        </Fragment>
      ))}
    </>
  );
}

export function StageOver({ canvas }: { canvas: string }) {
  const walking = useData(stageWalk, (one) => one !== null);

  return (
    <>
      <StageGonePins canvas={canvas} />
      {walking ? <StageWalkPlayer canvas={canvas} /> : null}
    </>
  );
}
