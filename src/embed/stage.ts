import { capsule, operation, resource, tag } from "@tinkered/core";
import { z } from "zod";

import { actStep } from "./layers";
import type { ActStep } from "./layers";

export type StageRun = { label: string };

export const phoneWidth = 768;

export const stageSteps = tag<readonly ActStep[]>({ label: "embed.stageSteps", default: [] });

export const stageMarks = tag<readonly string[]>({ label: "embed.stageMarks", default: [] });

export const stageCase = tag<string>({ label: "embed.stageCase", default: "" });

export const markColor = "#f59e0b";

export type SnapshotPost = {
  case: string;
  size: string;
  html: string;
  boxes: { id: string; x: number; y: number; w: number; h: number }[];
};

export const snapshotEvent = "easel:snapshot";

export const snapshotPost = tag<(body: SnapshotPost) => Promise<boolean>>({
  label: "embed.snapshotPost",
  default: async (body) => {
    const hot: unknown = import.meta.hot;
    const send = typeof hot === "object" && hot !== null ? Reflect.get(hot, "send") : null;
    if (typeof send !== "function") {
      return false;
    }

    Reflect.apply(send, hot, [snapshotEvent, body]);
    return true;
  },
});

export const snapshotQuietMs = 800;

export const snapshotMaxMs = 3000;

const pageChanges = { subtree: true, childList: true, attributes: true, characterData: true };

export const snapshotRounds = 500;

const easelId = /^[0-9a-f]{8}$/;

export const stageLog = resource({
  label: "embed.stageLog",
  factory: () => ({ runs: new Array<StageRun>() }),
});

const keptRuns = { role: "state", explain: "Each run that the easel stage saw, in order" } as const;

const caseClicks = { role: "worker", explain: "Clicks the steps of the case after start" } as const;

const canvasKept = {
  role: "worker",
  explain: "Keeps the scroll of the canvas when the frame focuses or shows an element",
} as const;

export const holdCanvas = operation({
  label: "embed.holdCanvas",
  input: z.custom<Window & typeof globalThis>(
    (value) => typeof value === "object" && value !== null,
  ),
  run: (_, { input: frame }) => {
    const outer = frame.parent;
    if (Reflect.get(frame, "parent") === undefined || outer === frame) {
      return { kind: "alone" as const };
    }

    const focus = frame.HTMLElement.prototype.focus;
    const show = frame.Element.prototype.scrollIntoView;

    Object.defineProperty(frame.HTMLElement.prototype, "focus", {
      configurable: true,
      writable: true,
      value(this: HTMLElement, options?: FocusOptions) {
        const { scrollX, scrollY } = outer;
        Reflect.apply(focus, this, [options]);
        outer.scrollTo(scrollX, scrollY);
      },
    });
    Object.defineProperty(frame.Element.prototype, "scrollIntoView", {
      configurable: true,
      writable: true,
      value(this: Element, place?: boolean | ScrollIntoViewOptions) {
        const { scrollX, scrollY } = outer;
        Reflect.apply(show, this, [place]);
        outer.scrollTo(scrollX, scrollY);
      },
    });

    return { kind: "held" as const };
  },
});

const frameSnapshots = {
  role: "worker",
  explain:
    "Saves a snapshot of the frame and the boxes of its easel ids each time the page is quiet",
} as const;

const annotationMarks = {
  role: "worker",
  explain: "Draws an outline on each element that an annotation names",
} as const;

const labelled = z.object({ label: z.string() });

export const stageList = operation({
  label: "embed.stageList",
  depends: { stageLog },
  run: ({ stageLog }) => [...stageLog.runs],
});

export const actClick = operation({
  label: "embed.actClick",
  input: z.object({ selector: z.string(), waitMs: z.number() }),
  run: async (_, { input: { selector, waitMs } }) => {
    for (let waited = 0; waited <= waitMs; waited += 50) {
      const found = globalThis.document?.querySelector<HTMLElement>(selector);
      if (found !== null && found !== undefined) {
        found.click();
        return { kind: "clicked" as const, selector };
      }

      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return { kind: "missing" as const, selector };
  },
});

export const markStyle = operation({
  label: "embed.markStyle",
  input: z.array(z.string()),
  run: (_, { input }) => {
    const ids = input.filter((id) => easelId.test(id));
    const head = globalThis.document?.head;
    if (head === undefined || head === null || ids.length === 0) {
      return { kind: "unmarked" as const };
    }

    const style = document.createElement("style");
    style.dataset.easelMarks = "";
    const targets = ids.map((id) => `[data-easel-id="${id}"]`).join(", ");
    style.textContent = `${targets} { outline: 2px solid ${markColor} !important; outline-offset: 2px !important; }`;
    head.append(style);
    return { kind: "marked" as const, count: ids.length };
  },
});

export const pageHtml = operation({
  label: "embed.pageHtml",
  run: () => {
    const root = document.documentElement.cloneNode(true);
    if (!(root instanceof HTMLElement)) {
      return "";
    }

    const dropped =
      "script, link[rel=modulepreload], link[rel=preload], style[data-easel-marks], aside[data-easel-unnamed]";
    for (const node of root.querySelectorAll(dropped)) {
      node.remove();
    }
    for (const node of root.querySelectorAll("[data-vite-dev-id]")) {
      node.removeAttribute("data-vite-dev-id");
    }

    const sheets = [...document.styleSheets].filter(
      (sheet) => sheet.href !== null && new URL(sheet.href).origin === location.origin,
    );
    for (const link of root.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')) {
      const sheet = sheets.find((one) => one.href === link.href);
      if (sheet !== undefined) {
        const style = document.createElement("style");
        style.textContent = [...sheet.cssRules].map((rule) => rule.cssText).join("\n");
        link.replaceWith(style);
      }
    }

    return `<!doctype html>\n${root.outerHTML}`;
  },
});

export const pageBoxes = operation({
  label: "embed.pageBoxes",
  run: () =>
    [...document.querySelectorAll<HTMLElement>("[data-easel-id]")].flatMap((element) => {
      const box = element.getBoundingClientRect();
      const id = element.dataset.easelId ?? "";
      if (!easelId.test(id) || box.width === 0 || box.height === 0) {
        return [];
      }

      const x = Math.round(box.left + scrollX);
      const y = Math.round(box.top + scrollY);
      return [{ id, x, y, w: Math.round(box.width), h: Math.round(box.height) }];
    }),
});

export const snapshotSend = operation({
  label: "embed.snapshotSend",
  input: z.object({ case: z.string() }),
  depends: { pageHtml, pageBoxes, snapshotPost },
  run: async ({ pageHtml, pageBoxes, snapshotPost }, { input }) => {
    if (input.case === "" || globalThis.document === undefined) {
      return { kind: "skipped" as const };
    }

    const size = `${innerWidth}x${innerHeight}`;
    const boxes = pageBoxes.run();
    const body = { case: input.case, size, html: pageHtml.run(), boxes };
    const saved = await snapshotPost(body);
    return saved ? { kind: "sent" as const, boxes: boxes.length } : { kind: "refused" as const };
  },
});

export const pageQuiet = operation({
  label: "embed.pageQuiet",
  input: z.object({ quietMs: z.number(), maxMs: z.number(), change: z.boolean() }),
  run: async (_, { input: { quietMs, maxMs, change } }) => {
    const quiet = Promise.withResolvers<void>();
    const state = {
      timer: change ? undefined : setTimeout(quiet.resolve, quietMs),
      cap: change ? undefined : setTimeout(quiet.resolve, maxMs),
    };
    const observer = new MutationObserver(() => {
      clearTimeout(state.timer);
      state.timer = setTimeout(quiet.resolve, quietMs);
      state.cap ??= setTimeout(quiet.resolve, maxMs);
    });

    observer.observe(document.documentElement, pageChanges);
    await quiet.promise;

    observer.disconnect();
    clearTimeout(state.timer);
    clearTimeout(state.cap);
    return { kind: "quiet" as const };
  },
});

export const snapshotWatch = operation({
  label: "embed.snapshotWatch",
  input: z.object({
    caseName: z.string(),
    quietMs: z.number(),
    maxMs: z.number(),
    rounds: z.number(),
  }),
  depends: { pageQuiet, snapshotSend },
  run: async ({ pageQuiet, snapshotSend }, { input: { caseName, quietMs, maxMs, rounds } }) => {
    const one = { case: caseName };
    if (one.case === "") {
      return { kind: "off" as const, sent: 0 };
    }

    const seen = { changes: 0, sentAt: -1, sent: 0 };
    const counter = new MutationObserver(() => {
      seen.changes += 1;
    });
    counter.observe(document.documentElement, pageChanges);

    for (let round = 0; round < rounds; round += 1) {
      await pageQuiet.run({ input: { quietMs, maxMs, change: seen.changes === seen.sentAt } });

      const mark = seen.changes;
      const ready = document.querySelector("[data-easel-id]") !== null;
      const out = ready ? await snapshotSend.run({ input: one }) : { kind: "waiting" as const };

      seen.sentAt = mark;
      seen.sent += out.kind === "sent" ? 1 : 0;
    }

    counter.disconnect();
    return { kind: "done" as const, sent: seen.sent };
  },
});

export const stageAct = operation({
  label: "embed.stageAct",
  input: z.object({ steps: z.array(actStep), width: z.number(), waitMs: z.number() }),
  depends: { actClick },
  run: async ({ actClick }, { input: { steps, width, waitMs } }) => {
    const place = width < phoneWidth ? "phone" : "wide";
    const done = [];
    for (const step of steps.filter((one) => (one.on ?? place) === place)) {
      done.push(await actClick.run({ input: { selector: step.click, waitMs } }));
    }
    return done;
  },
});

export const easelStage = capsule({
  label: "easel.stage",
  config: { act: stageSteps.optional, marks: stageMarks.optional, shown: stageCase.optional },
  exports: { stageLog, stageList, stageAct, markStyle, snapshotSend, snapshotWatch },
  governance: true,
  hooks: {
    async start(event) {
      await event.next();
      const marks = event.config.marks;
      const ids = marks.present ? [...marks.value] : [];
      if (ids.length > 0) {
        await event.run(markStyle, { input: ids }, annotationMarks);
      }

      const shown = event.config.shown;
      const caseName = shown.present ? shown.value : "";
      if (caseName !== "") {
        await event.run(holdCanvas, { input: globalThis }, canvasKept);
        const watch = {
          caseName,
          quietMs: snapshotQuietMs,
          maxMs: snapshotMaxMs,
          rounds: snapshotRounds,
        };
        void event.run(snapshotWatch, { input: watch }, frameSnapshots);
      }

      const act = event.config.act;
      const steps = act.present ? [...act.value] : [];
      if (steps.length === 0) return;

      const width = globalThis.innerWidth ?? 0;
      void event.run(stageAct, { input: { steps, width, waitMs: 5000 } }, caseClicks);
    },
    run(event) {
      const unit = labelled.safeParse(Reflect.get(event, "target") ?? Reflect.get(event, "op"));
      const label = unit.success ? unit.data.label : "inline";
      void event.load(stageLog, keptRuns).then((log) => log.runs.push({ label }));
      return event.next();
    },
  },
});
