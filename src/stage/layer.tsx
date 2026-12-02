import { data, operation, resource, tag } from "@tinkered/core";
import { useController, useData, useResource, useRun } from "@tinkered/react";
import { memo } from "react";
import type { ComponentType, CSSProperties } from "react";
import { z } from "zod";

import { showMargin } from "@/viewer/settings";

import { layoutKey, stageModulePath } from "./contract";
import type { BoardFrame } from "./contract";
import { stage } from "./index";
import { layerCanvas, stagePageList } from "./pages";
import { stageAnswer, stageDataId, stageMark, stagePost } from "./reply";
import type { StageAnswer, StagePost, StageWait } from "./reply";
import { stageWalk } from "./walking";

import "./layer.css";

export const stageLiveCap = 24;

export const stageSandbox = "allow-scripts allow-forms";

export const stageFormPolicy = "form-action 'none'";

export const stageOpenPage = data<string | null>({ label: "stage.openPage", initial: null });

export const stageNear = data<readonly string[]>({ label: "stage.near", initial: [] });

export const stageKept = data<readonly string[]>({ label: "stage.kept", initial: [] });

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

export const stageSaw = operation({
  label: "stage.saw",
  input: z.array(z.object({ row: z.custom<BoardFrame>(), near: z.boolean() })),
  depends: { seen: stageNear.controller, kept: stageKept.controller, askAnswer },
  run: ({ seen, kept, askAnswer }, { input }) => {
    const now = new Set(seen.get());
    for (const { row, near } of input) {
      if (near) {
        now.add(row.key);
      } else {
        now.delete(row.key);
      }
    }
    seen.set([...now]);

    const asks = input.filter((one) => one.near);
    const fresh = asks.map(({ row }) => row.key);
    const stillNear = [...now].filter((key) => !fresh.includes(key));
    const older = kept.get().filter((key) => !now.has(key));
    kept.set([...fresh, ...stillNear, ...older].slice(0, Math.max(stageLiveCap, now.size)));
    return Promise.all(asks.map(({ row }) => askAnswer.run({ input: row })));
  },
});

export const stageSight = resource({
  label: "stage.watcher",
  target: "scope",
  depends: { seen: stageNear.controller, stageSaw, showMargin },
  factory: ({ seen, stageSaw, showMargin }, ctx) => {
    const rows = new WeakMap<Element, BoardFrame>();
    const watchers = new Map<string, (element: HTMLElement | null) => (() => void) | undefined>();
    const observer = new IntersectionObserver(
      (entries) => {
        const input = entries.flatMap((entry) => {
          const row = rows.get(entry.target);
          return row ? [{ row, near: entry.isIntersecting }] : [];
        });
        void stageSaw.run({ input });
      },
      { root: document, rootMargin: `${showMargin * 100}% 0px` },
    );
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
  depends: { talk: stageTalk.controller, marked: stageMarked.controller },
  run: ({ talk, marked }, { input: { row, post } }) => {
    const was = talk.get()[row.key] ?? { waits: [], states: [], run: 0 };
    switch (post.kind) {
      case "waits":
        talk.set({ ...talk.get(), [row.key]: { ...was, waits: post.calls } });
        return { kind: "waits" } as const;
      case "state":
        talk.set({ ...talk.get(), [row.key]: { ...was, states: [...was.states, post.state] } });
        marked.set({ screen: row.screen, role: row.role, state: post.state });
        [...document.querySelectorAll<HTMLElement>(".e-stage-frame")]
          .find(
            (one) =>
              one.dataset.screen === row.screen &&
              one.dataset.role === row.role &&
              one.dataset.state === post.state,
          )
          ?.scrollIntoView({ block: "nearest", inline: "nearest" });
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

function StageDecision({ row, talk }: { row: BoardFrame; talk: FrameTalk }) {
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

export type StagePinViews = {
  Over: ComponentType<{ row: BoardFrame }>;
  Under: ComponentType<{ row: BoardFrame }>;
  Gone: ComponentType<{ canvas: string }>;
};

function NoFramePin() {
  return <></>;
}

function NoGonePins() {
  return <></>;
}

const noPinViews: StagePinViews = { Over: NoFramePin, Under: NoFramePin, Gone: NoGonePins };

export type StageWalkViews = {
  Mark: ComponentType<{ row: BoardFrame }>;
  Player: ComponentType<{ canvas: string; pins: StagePinViews }>;
};

function NoWalkPlayer() {
  return <></>;
}

const noWalkViews: StageWalkViews = { Mark: NoFramePin, Player: NoWalkPlayer };

const StageFrame = memo(function StageFrame({
  row,
  pins,
  walk,
}: {
  row: BoardFrame;
  pins: StagePinViews;
  walk: StageWalkViews;
}) {
  const watch = useResource(stageSight);
  const live = useData(stageKept, (keys) => keys.includes(row.key));
  const ears = useResource(stageEars);
  const talk = useData(stageTalk, (all) => all[row.key]);
  const marked = useData(
    stageMarked,
    (one) => one?.screen === row.screen && one.role === row.role && one.state === row.state,
  );
  const doc = useData(stageFrameDoc({ module: row.module, hash: row.hash }));
  const size: CSSProperties & Record<"--w" | "--h", number> = {
    "--w": row.width,
    "--h": row.height,
  };
  const name = `${row.screen} ${row.state} as ${row.role}`;

  return (
    <figure
      className="e-stage-frame"
      ref={watch(row)}
      data-key={row.key}
      data-screen={row.screen}
      data-role={row.role}
      data-state={row.state}
      data-marked={marked ? "" : undefined}
      style={size}
    >
      <figcaption>
        {row.role} · {row.state} <walk.Mark row={row} />
      </figcaption>
      <div className="e-stage-box">
        {live && doc ? (
          <iframe
            key={`${row.key}:${row.hash}:${talk?.run ?? 0}`}
            ref={ears.hold(row)}
            title={name}
            sandbox={stageSandbox}
            data-key={row.key}
            srcDoc={doc}
          />
        ) : (
          <p className="e-stage-card">{name}</p>
        )}
        <pins.Over row={row} />
      </div>
      <pins.Under row={row} />
      {talk ? <StageDecision row={row} talk={talk} /> : null}
    </figure>
  );
});

type PageProps = { canvas: string; page: string; pins: StagePinViews; walk: StageWalkViews };

function StagePage({ canvas, page, pins, walk }: PageProps) {
  const sections = useData(stageSections({ canvas, page }));
  return (
    <div className="e-stage-page">
      {sections.map((section) => (
        <section key={section.name} className="e-stage-section" aria-label={section.name}>
          <h2>{section.name}</h2>
          <div className="e-stage-row">
            {section.frames.map((row) => (
              <StageFrame key={row.key} row={row} pins={pins} walk={walk} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

export function StageLayer({
  canvas,
  pins = noPinViews,
  walk = noWalkViews,
}: {
  canvas: string;
  pins?: StagePinViews;
  walk?: StageWalkViews;
}) {
  const walking = useData(stageWalk, (one) => one !== null);
  if (walking) return <walk.Player canvas={canvas} pins={pins} />;

  return <StageMap canvas={canvas} pins={pins} walk={walk} />;
}

function StageMap({
  canvas,
  pins,
  walk,
}: {
  canvas: string;
  pins: StagePinViews;
  walk: StageWalkViews;
}) {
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
      <pins.Gone canvas={canvas} />
      {open === null ? (
        <p role="status">This canvas has no stage. Run easel stage put {canvas}.</p>
      ) : (
        <StagePage canvas={canvas} page={open} pins={pins} walk={walk} />
      )}
    </main>
  );
}
