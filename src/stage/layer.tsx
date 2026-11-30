import { data, operation, resource, tag } from "@tinkered/core";
import { useController, useData, useResource } from "@tinkered/react";
import { memo } from "react";
import type { CSSProperties } from "react";
import { z } from "zod";

import { stageModulePath } from "./contract";
import type { BoardFrame, BoardPage } from "./contract";
import { stage } from "./index";
import { stageAnswer, stageDataId } from "./reply";
import type { StageAnswer } from "./reply";

import "./layer.css";

export const stageLiveCap = 24;

export const stageSandbox = "allow-scripts allow-forms";

export const stageFormPolicy = "form-action 'none'";

export const stageOpenPage = data<string | null>({ label: "stage.openPage", initial: null });

export const stageInView = data<readonly string[]>({ label: "stage.inView", initial: [] });

export const stageKept = data<readonly string[]>({ label: "stage.kept", initial: [] });

export const stageAnswers = data<Readonly<Record<string, StageAnswer>>>({
  label: "stage.answers",
  initial: {},
});

const layerCanvas = tag<string>({ label: "stage.layerCanvas" });

const layerPage = tag<string>({ label: "stage.layerPage" });

const docModule = tag<string>({ label: "stage.docModule" });

const docHash = tag<string>({ label: "stage.docHash" });

export const stageDoc = operation({
  label: "stage.doc",
  input: z.object({ module: z.string(), answer: stageAnswer }),
  run: (_, { input: { module, answer } }) => {
    const json = JSON.stringify(answer).replaceAll("<", "\\u003c");
    return [
      '<!doctype html><html><head><meta charset="utf-8">',
      `<meta http-equiv="Content-Security-Policy" content="${stageFormPolicy}">`,
      `<script type="application/json" id="${stageDataId}">${json}</script>`,
      '</head><body><div id="app"></div>',
      `<script type="module" src="${stageModulePath}${module}"></script>`,
      "</body></html>",
    ].join("");
  },
});

export const stagePageList = resource({
  label: "stage.pageList",
  config: { canvas: layerCanvas.required },
  depends: (c) => ({ pages: stage.board.stagePages.where({ canvas: c.canvas }) }),
  factory: ({ pages }): BoardPage[] => [...pages.get()].sort((a, b) => a.order - b.order),
});

export const stageSections = resource({
  label: "stage.sections",
  config: { canvas: layerCanvas.required, page: layerPage.required },
  depends: (c) => ({
    rows: stage.board.stageFrames.where({ canvas: c.canvas, page: c.page }),
  }),
  factory: ({ rows }) => {
    const sorted = [...rows.get()].sort(
      (a, b) => a.sectionOrder - b.sectionOrder || a.order - b.order,
    );
    const sections = new Map<string, BoardFrame[]>();
    for (const row of sorted) {
      sections.set(row.section, [...(sections.get(row.section) ?? []), row]);
    }
    return [...sections].map(([name, frames]) => ({ name, frames }));
  },
});

export const stageFrameDoc = resource({
  label: "stage.frameDoc",
  config: { module: docModule.required, hash: docHash.required },
  depends: { answers: stageAnswers, stageDoc },
  factory: ({ answers, stageDoc }, ctx) => {
    const answer = answers[ctx.config.hash];
    return answer ? stageDoc.run({ input: { module: ctx.config.module, answer } }) : null;
  },
});

export const stageAsking = data<readonly string[]>({ label: "stage.asking", initial: [] });

export const askAnswer = operation({
  label: "stage.askAnswer",
  input: z.custom<BoardFrame>(),
  depends: {
    answers: stageAnswers.controller,
    asking: stageAsking.controller,
    answer: stage.api["stage.answer"],
  },
  run: async ({ answers, asking, answer }, { input: row }) => {
    if (asking.get().includes(row.hash) || answers.get()[row.hash]) {
      return { kind: "skipped" } as const;
    }

    asking.set([...asking.get(), row.hash]);
    const got = await answer.run({ input: { canvas: row.canvas, key: row.key } }).then(
      (one) =>
        one.kind === "found"
          ? {
              hash: one.hash,
              kept: stageAnswer.safeParse({ value: one.value, replies: one.replies }),
            }
          : null,
      () => null,
    );
    asking.set(asking.get().filter((hash) => hash !== row.hash));

    if (!got?.kept.success) return { kind: "skipped" } as const;
    answers.set({ ...answers.get(), [got.hash]: got.kept.data });
    return { kind: "kept" } as const;
  },
});

export const stageSaw = operation({
  label: "stage.saw",
  input: z.array(z.object({ row: z.custom<BoardFrame>(), inView: z.boolean() })),
  depends: { seen: stageInView.controller, kept: stageKept.controller, askAnswer },
  run: ({ seen, kept, askAnswer }, { input }) => {
    const now = new Set(seen.get());
    for (const { row, inView } of input) {
      if (inView) {
        now.add(row.key);
      } else {
        now.delete(row.key);
      }
    }
    seen.set([...now]);

    const asks = input.filter((one) => one.inView);
    const fresh = asks.map(({ row }) => row.key);
    const older = kept.get().filter((key) => !fresh.includes(key));
    kept.set([...fresh, ...older].slice(0, stageLiveCap));
    return Promise.all(asks.map(({ row }) => askAnswer.run({ input: row })));
  },
});

export const stageSight = resource({
  label: "stage.watcher",
  target: "scope",
  depends: { seen: stageInView.controller, stageSaw },
  factory: ({ seen, stageSaw }, ctx) => {
    const rows = new WeakMap<Element, BoardFrame>();
    const watchers = new Map<string, (element: HTMLElement | null) => (() => void) | undefined>();
    const observer = new IntersectionObserver((entries) => {
      const input = entries.flatMap((entry) => {
        const row = rows.get(entry.target);
        return row ? [{ row, inView: entry.isIntersecting }] : [];
      });
      void stageSaw.run({ input });
    });
    ctx.defer(() => observer.disconnect());

    return (row: BoardFrame) => {
      const at = `${row.key}\u0000${row.hash}`;
      if (!watchers.has(at)) {
        watchers.set(at, (element: HTMLElement | null) => {
          if (!element) return undefined;

          rows.set(element, row);
          observer.observe(element);
          return () => {
            observer.unobserve(element);
            watchers.delete(at);
            seen.set(seen.get().filter((key) => key !== row.key));
          };
        });
      }
      return watchers.get(at);
    };
  },
});

const StageFrame = memo(function StageFrame({ row }: { row: BoardFrame }) {
  const watch = useResource(stageSight);
  const live = useData(stageKept, (keys) => keys.includes(row.key));
  const doc = useData(stageFrameDoc({ module: row.module, hash: row.hash }));
  const size: CSSProperties & Record<"--w" | "--h", number> = {
    "--w": row.width,
    "--h": row.height,
  };
  const name = `${row.screen} ${row.state} as ${row.role}`;

  return (
    <figure className="e-stage-frame" ref={watch(row)} data-key={row.key}>
      <figcaption>
        {row.role} · {row.state}
      </figcaption>
      <div className="e-stage-box" style={size}>
        {live && doc ? (
          <iframe
            key={`${row.key}:${row.hash}`}
            title={name}
            sandbox={stageSandbox}
            data-key={row.key}
            srcDoc={doc}
          />
        ) : (
          <p className="e-stage-card">{name}</p>
        )}
      </div>
    </figure>
  );
});

function StagePage({ canvas, page }: { canvas: string; page: string }) {
  const sections = useData(stageSections({ canvas, page }));
  return (
    <div className="e-stage-page">
      {sections.map((section) => (
        <section key={section.name} className="e-stage-section" aria-label={section.name}>
          <h2>{section.name}</h2>
          <div className="e-stage-row">
            {section.frames.map((row) => (
              <StageFrame key={row.key} row={row} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

export function StageLayer({ canvas }: { canvas: string }) {
  const pages = useData(stagePageList({ canvas }));
  const picked = useData(stageOpenPage);
  const pick = useController(stageOpenPage);
  const open = pages.find((one) => one.page === picked)?.page ?? pages[0]?.page ?? null;

  return (
    <main className="e-stage">
      <nav className="e-stage-pages" aria-label="Stage pages">
        {pages.map((one) => (
          <button
            key={one.page}
            type="button"
            aria-current={one.page === open ? "page" : undefined}
            onClick={() => pick.set(one.page)}
          >
            {one.page} <span>{one.frames}</span>
          </button>
        ))}
      </nav>
      {open === null ? (
        <p role="status">This canvas has no stage. Run easel stage put {canvas}.</p>
      ) : (
        <StagePage canvas={canvas} page={open} />
      )}
    </main>
  );
}
