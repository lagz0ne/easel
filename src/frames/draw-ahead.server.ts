import { capsule, namespace, operation, resource } from "@tinkered/core";
import { z } from "zod";

import { quiet } from "~/components/telemetry/records";

import { readKit } from "@/kit/store.server";

import { frames, maxPicturePixels } from "./contract";
import { pictureState } from "./keys.server";
import { pictureTheme } from "./picture-store.server";
import { drawAsks, drawPicture, findPicture, kitNow, slotsIdle } from "./pictures.server";
import { drawAheadAskedMs, drawAheadDelayMs, drawAheadTickMs, drawAheadTries } from "./settings";

const frameAt = z.object({ canvas: z.string(), id: z.string() });

const dueItem = frameAt.extend({ theme: pictureTheme });

type DueItem = z.infer<typeof dueItem>;

type Due = DueItem & { tries: number };

export const drawAheadQueue = resource({
  label: "pictures.drawAhead.queue",
  target: "scope",
  factory: (): {
    changed: Map<string, { canvas: string; id: string; at: number }>;
    due: Due[];
    keys: Set<string>;
    kit: number | null;
  } => ({ changed: new Map(), due: [], keys: new Set(), kit: null }),
});

const dropDue = operation({
  label: "pictures.drawAhead.drop",
  input: dueItem,
  depends: { queue: drawAheadQueue },
  run: ({ queue }, { input }) => {
    const { canvas, id, theme } = input;
    const at = queue.due.findIndex(
      (one) => one.canvas === canvas && one.id === id && one.theme === theme,
    );
    if (at === -1) return false;

    queue.due.splice(at, 1);
    queue.keys.delete(JSON.stringify([canvas, id, theme]));
    return true;
  },
});

export const drawAheadAdd = operation({
  label: "pictures.drawAhead.add",
  input: z.object({ canvas: z.string(), ids: z.array(z.string()) }),
  depends: { queue: drawAheadQueue, state: pictureState, dropDue },
  run: ({ queue, state, dropDue }, { input, clock }) => {
    if (state.current.chromium === null) return 0;

    const at = clock.currentTimeMillis();
    const { canvas, ids } = input;
    for (const id of ids) {
      const key = JSON.stringify([canvas, id]);
      queue.changed.delete(key);
      queue.changed.set(key, { canvas, id, at });
    }
    const stale = queue.due.filter((one) => one.canvas === canvas && ids.includes(one.id));
    for (const { id, theme } of stale) dropDue.run({ input: { canvas, id, theme } });
    return ids.length;
  },
});

const aheadFrame = operation({
  label: "pictures.drawAhead.frame",
  input: frameAt,
  depends: { cells: frames.atScope.controller },
  run: ({ cells }, { input }) => {
    const [frame] = cells.where({ canvas: input.canvas, id: input.id }).get();
    if (frame?.k === undefined) return null;

    const area = frame.w * frame.h;
    const scale = area / 4 <= maxPicturePixels ? 0.5 : area / 16 <= maxPicturePixels ? 0.25 : null;
    return scale === null ? null : { version: frame.version, k: frame.k, scale };
  },
});

export const drawAheadDraw = operation({
  label: "pictures.drawAhead.draw",
  input: dueItem,
  depends: { state: pictureState, aheadFrame, kitNow, findPicture, drawPicture },
  run: async (units, { input }) => {
    const { state, aheadFrame, kitNow, findPicture, drawPicture } = units;
    if (state.current.chromium === null) return { kind: "off" as const };

    const frame = aheadFrame.run({ input: { canvas: input.canvas, id: input.id } });
    if (frame === null) return { kind: "skipped" as const };

    const kit = (await kitNow.run()).version;
    const { scale, k } = frame;
    const at = { canvas: input.canvas, id: input.id, scale, region: null, theme: input.theme };
    const address = { version: `${frame.version}`, s: `${scale}`, k, kit: `${kit}` };
    const found = await findPicture.run({ input: { ...at, ...address } });
    if (found instanceof Response) {
      return found.status === 200 ? { kind: "stored" as const } : { kind: "skipped" as const };
    }

    const drawn = await drawPicture.run({ input: { ...found, ...at, ahead: true } });
    if (drawn.status === 200) return { kind: "drawn" as const };
    return drawn.status === 503 ? { kind: "busy" as const } : { kind: "skipped" as const };
  },
});

const newLookFrames = operation({
  label: "pictures.drawAhead.newLook",
  depends: { queue: drawAheadQueue, asks: drawAsks, readKit, drawAheadAskedMs },
  run: async ({ queue, asks, readKit, drawAheadAskedMs }, { clock }) => {
    const newest = await readKit.run();
    const seen = queue.kit;
    if (newest === null) return [];

    queue.kit = newest.version;
    if (seen === null || newest.version <= seen) return [];

    const since = clock.currentTimeMillis() - drawAheadAskedMs;
    return [...asks.canvases]
      .flatMap(([canvas, onCanvas]) =>
        [...onCanvas.frames].map(([id, times]) => ({
          canvas,
          id,
          at: Math.max(times.light ?? 0, times.dark ?? 0),
        })),
      )
      .filter(
        ({ canvas, id, at }) => at >= since && !queue.changed.has(JSON.stringify([canvas, id])),
      )
      .toSorted((a, b) => b.at - a.at)
      .map(({ canvas, id }) => ({ canvas, id }));
  },
});

const settledFrames = operation({
  label: "pictures.drawAhead.settled",
  depends: { queue: drawAheadQueue, drawAheadDelayMs },
  run: ({ queue, drawAheadDelayMs }, { clock }) => {
    const now = clock.currentTimeMillis();
    const settled = [...queue.changed].filter(([, one]) => now - one.at >= drawAheadDelayMs);
    for (const [key] of settled) queue.changed.delete(key);

    return settled.map(([, { canvas, id }]) => ({ canvas, id }));
  },
});

const bothThemes = ["light", "dark"] as const;

const aheadThemes = operation({
  label: "pictures.drawAhead.themes",
  input: frameAt,
  depends: { asks: drawAsks, drawAheadAskedMs },
  run: ({ asks, drawAheadAskedMs }, { input, clock }) => {
    const canvas = asks.canvases.get(input.canvas);
    const asked = canvas?.frames.get(input.id);
    const since = clock.currentTimeMillis() - drawAheadAskedMs;
    const recent = bothThemes.filter(
      (theme) => (asked?.[theme] ?? Number.NEGATIVE_INFINITY) >= since,
    );

    return recent.length > 0 ? recent : [canvas?.theme ?? "light"];
  },
});

const enqueue = operation({
  label: "pictures.drawAhead.enqueue",
  input: z.array(frameAt),
  depends: { queue: drawAheadQueue, aheadThemes },
  run: ({ queue, aheadThemes }, { input }) => {
    for (const { canvas, id } of input) {
      for (const theme of aheadThemes.run({ input: { canvas, id } })) {
        const key = JSON.stringify([canvas, id, theme]);
        if (queue.keys.has(key)) continue;

        queue.keys.add(key);
        queue.due.push({ canvas, id, theme, tries: 0 });
      }
    }
    return queue.due.length;
  },
});

const traced = namespace({});

const drainDue = operation({
  label: "pictures.drawAhead.drain",
  depends: {
    queue: drawAheadQueue,
    slotsIdle,
    draw: drawAheadDraw.controller,
    dropDue,
    drawAheadTries,
  },
  run: async ({ queue, slotsIdle, draw, dropDue, drawAheadTries }, { signal }) => {
    let drawn = 0;
    for (let next = queue.due[0]; next && !signal.aborted && slotsIdle.run(); next = queue.due[0]) {
      const item = next;
      const { canvas, id, theme } = item;
      const done = await draw
        .run({ input: { canvas, id, theme }, signal, ns: traced })
        .catch(() => ({ kind: "failed" as const }));
      if (done.kind === "busy") {
        item.tries += 1;
        if (item.tries >= drawAheadTries) dropDue.run({ input: { canvas, id, theme } });
        break;
      }

      dropDue.run({ input: { canvas, id, theme } });
      if (done.kind === "drawn") drawn += 1;
    }
    return drawn;
  },
});

export const drawAheadTick = operation({
  label: "pictures.drawAhead.tick",
  depends: {
    state: pictureState,
    asks: drawAsks,
    newLookFrames,
    settledFrames,
    enqueue,
    drainDue,
    drawAheadAskedMs,
  },
  run: async (units, { clock, signal }) => {
    const { state, asks, newLookFrames, settledFrames, enqueue, drainDue } = units;
    if (state.current.chromium === null) return 0;

    const now = clock.currentTimeMillis();
    for (const [canvas, asked] of asks.canvases) {
      if (now - asked.at > units.drawAheadAskedMs) asks.canvases.delete(canvas);
    }

    const looked = await newLookFrames.run();
    enqueue.run({ input: [...settledFrames.run(), ...looked] });
    return drainDue.run({ signal });
  },
});

const drawAheadEvery = operation({
  label: "pictures.drawAhead.every",
  depends: { tick: drawAheadTick, drawAheadTickMs },
  run: async ({ tick, drawAheadTickMs }, { clock, signal }) => {
    await tick.run({ signal }).catch(() => 0);
    while (!signal.aborted) {
      const slept = await clock.sleep(drawAheadTickMs, signal).then(
        () => true,
        () => false,
      );
      if (!slept) return;

      await tick.run({ signal }).catch(() => 0);
    }
  },
});

const drawAheadLoop = resource({
  label: "pictures.drawAhead.loop",
  target: "scope",
  depends: { every: drawAheadEvery.controller },
  factory: ({ every }, ctx) => {
    void every.run({ signal: ctx.closing, ns: quiet }).catch(() => undefined);

    return { started: true };
  },
});

export const drawAheadServer = capsule({
  label: "drawAheadServer",
  hooks: {
    async start({ load, next }) {
      await load(drawAheadLoop, {
        role: "worker",
        explain: "Draws a changed picture before a person asks for it",
      });
      await next();
    },
  },
});
