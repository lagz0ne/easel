import { data, operation, resource, tag } from "@tinkered/core";
import { useRun } from "@tinkered/react";
import { z } from "zod";

import { stage as viewerStage } from "@/viewer/stage";

import { layoutKey, stageModulePath } from "./contract";
import type { BoardFrame } from "./contract";
import { stage } from "./index";
import { layerCanvas } from "./pages";
import { stageAnswer, stageDataId, stageMark, stagePost } from "./reply";
import type { StageAnswer, StagePost, StageWait } from "./reply";

import "./layer.css";

export const stageSandbox = "allow-scripts allow-forms";

export const stageFormPolicy = "form-action 'none'";

export const stageAnswers = data<Readonly<Record<string, StageAnswer>>>({
  label: "stage.answers",
  initial: {},
});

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

export const stageSections = resource({
  label: "stage.sections",
  config: { canvas: layerCanvas.required, page: layerPage.required },
  depends: (c) => ({
    rows: stage.board.stageFrames.where({ canvas: c.canvas, page: c.page }),
  }),
  factory: ({ rows }) => {
    const sorted = [...rows.get()]
      .filter((row) => layoutKey.safeParse(row.key).success)
      .sort((a, b) => a.sectionOrder - b.sectionOrder || a.order - b.order);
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

export type FrameTalk = { waits: StageWait[]; states: string[]; run: number };

type Listen = (post: StagePost) => void;

export const stageTalk = data<Readonly<Record<string, FrameTalk>>>({
  label: "stage.talk",
  initial: {},
});

type Marked = { screen: string; role: string; state: string };

export const stageMarked = data<Marked | null>({ label: "stage.marked", initial: null });

export const stageHeard = operation({
  label: "stage.heard",
  input: z.object({ row: z.custom<BoardFrame>(), post: stagePost }),
  depends: { talk: stageTalk.controller, marked: stageMarked.controller, at: viewerStage },
  run: ({ talk, marked, at }, { input: { row, post } }) => {
    const was = talk.get()[row.key] ?? { waits: [], states: [], run: 0 };
    switch (post.kind) {
      case "waits":
        talk.set({ ...talk.get(), [row.key]: { ...was, waits: post.calls } });
        return { kind: "waits" } as const;
      case "state":
        talk.set({ ...talk.get(), [row.key]: { ...was, states: [...was.states, post.state] } });
        marked.set({ screen: row.screen, role: row.role, state: post.state });
        const target = [...document.querySelectorAll<HTMLElement>(".e-shell[data-locked]")].find(
          (one) =>
            one.dataset.screen === row.screen &&
            one.dataset.role === row.role &&
            one.dataset.state === post.state,
        )?.dataset.id;
        if (target !== undefined) at.showFrame(target);
        return { kind: "state" } as const;
      case "go":
        return { kind: "go" } as const;
    }
  },
});

export const stageEars = resource({
  label: "stage.ears",
  target: "scope",
  depends: { stageHeard },
  factory: ({ stageHeard }, ctx) => {
    type Held = { element: HTMLIFrameElement; row: BoardFrame; listen: Listen | null };
    const frames = new Map<string, Held>();

    const ears = {
      hear: (event: MessageEvent) => {
        const post = stagePost.safeParse(event.data);
        const from = [...frames.values()].find((one) => one.element.contentWindow === event.source);
        if (!post.success || !from) return;

        if (from.listen) {
          from.listen(post.data);
        } else {
          void stageHeard.run({ input: { row: from.row, post: post.data } });
        }
      },

      hold:
        (row: BoardFrame, id = row.key, listen: Listen | null = null) =>
        (element: HTMLIFrameElement | null) => {
          if (!element) return undefined;

          frames.set(id, { element, row, listen });
          return () => {
            if (frames.get(id)?.element === element) frames.delete(id);
          };
        },

      windowOf: (key: string) => frames.get(key)?.element.contentWindow ?? null,
    };

    addEventListener("message", ears.hear);
    ctx.defer(() => removeEventListener("message", ears.hear));
    return ears;
  },
});

export const stagePick = operation({
  label: "stage.pick",
  input: z.object({ key: z.string(), id: z.number(), answer: z.string() }),
  depends: { ears: stageEars },
  run: ({ ears }, { input: { key, id, answer } }) => {
    const to = ears.windowOf(key);
    if (!to) return { kind: "gone" } as const;

    to.postMessage({ easel: stageMark, kind: "answer", id, answer }, "*");
    return { kind: "sent" } as const;
  },
});

export const stageBack = operation({
  label: "stage.back",
  input: z.string(),
  depends: { talk: stageTalk.controller, marked: stageMarked.controller },
  run: ({ talk, marked }, { input: key }) => {
    const run = (talk.get()[key]?.run ?? 0) + 1;
    talk.set({ ...talk.get(), [key]: { waits: [], states: [], run } });
    marked.set(null);
  },
});

export function WaitPicks({ id, waits }: { id: string; waits: readonly StageWait[] }) {
  const pick = useRun(stagePick);

  return (
    <>
      {waits.map((wait) => (
        <p key={wait.id}>
          <code>{wait.call}</code>
          {wait.kinds.map((kind) => (
            <button
              key={kind}
              type="button"
              onClick={() => pick.run({ input: { key: id, id: wait.id, answer: kind } })}
            >
              {kind}
            </button>
          ))}
        </p>
      ))}
    </>
  );
}

export function StageDecision({ row, talk }: { row: BoardFrame; talk: FrameTalk }) {
  const back = useRun(stageBack);
  if (talk.waits.length === 0 && talk.states.length === 0) return null;

  return (
    <div className="e-stage-decide" aria-label={`Decision of ${row.key}`}>
      {talk.states.length > 0 ? <p>{talk.states.map((state) => `→ ${state}`).join(" ")}</p> : null}
      <WaitPicks id={row.key} waits={talk.waits} />
      <button type="button" onClick={() => back.run({ input: row.key })}>
        Back
      </button>
    </div>
  );
}
