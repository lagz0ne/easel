import { bunSqlite } from "@tinkered/bun/sqlite";
import { exits } from "@tinkered/cli/test";
import { createScope, operation } from "@tinkered/core";
import type { Operation } from "@tinkered/core";
import { makeTestClock, memory, preset } from "@tinkered/core/testing";
import { afterEach, expect, test } from "vite-plus/test";
import { z } from "zod";

import { routes } from "~/components/requests/index.server";

import { frames } from "@/frames";
import { frames as frameCells } from "@/frames/contract";
import {
  drawAheadAdd,
  drawAheadDraw,
  drawAheadQueue,
  drawAheadServer,
  drawAheadTick,
} from "@/frames/draw-ahead.server";
import { createCanvas, framesLoads, putFrame } from "@/frames/ops.server";
import { drawPage, drawSlots, pictureRoute, picturesServer } from "@/frames/pictures.server";
import { framesDefaults } from "@/frames/settings";
import { framesServer } from "@/frames/store.server";
import { lookSet } from "@/kit/ops.server";
import { frameKit } from "@/kit/store.server";
import { queueServer } from "@/queue/store.server";

import { until } from "./support/wait";

const closers: Array<() => unknown> = [];

afterEach(async () => {
  for (const close of closers.splice(0).reverse()) await close();
});

type DrawInput = Operation.Ctx<z.infer<typeof drawInput>>;

const drawInput = z.object({
  html: z.string(),
  w: z.number(),
  h: z.number(),
  scale: z.number(),
  region: z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() }),
  runtime: z.object({ prefix: z.string(), files: z.record(z.string(), z.string()) }).nullable(),
  theme: z.enum(["light", "dark"]),
});

function testDraws() {
  const seen: Array<{
    input: DrawInput["input"];
    go: () => void;
    stopped: boolean;
  }> = [];
  const state = { held: false };
  return {
    seen,
    hold: () => (state.held = true),
    free: () => (state.held = false),
    run: async (ctx: DrawInput) => {
      const gate = Promise.withResolvers<void>();
      const draw = { input: ctx.input, go: gate.resolve, stopped: false };
      seen.push(draw);

      ctx.signal.addEventListener("abort", () => {
        draw.stopped = true;
        gate.reject(new Error("stopped"));
      });

      if (!state.held) gate.resolve();
      await gate.promise;

      return new TextEncoder().encode(`drawn:${ctx.input.html}`);
    },
  };
}

const boardMember = operation({
  label: "test.drawAheadMember",
  input: z.object({ canvas: z.string(), id: z.string() }),
  depends: { cells: frameCells.atScope.controller },
  run: ({ cells }, { input }) => cells.where(input).get()[0],
});

const srgb = (hex: string) => ({
  colorSpace: "srgb" as const,
  components: [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255),
});

async function boot(
  options: { chromium?: string | null; drawsAtOnce?: number; loop?: boolean } = {},
) {
  const clock = makeTestClock({ now: 1_800_000_000_000 });
  const draws = testDraws();
  const stdout = { write: () => undefined };
  const stop = new AbortController();
  const server = await createScope({
    clock,
    presets: [preset(drawPage, (_, ctx) => draws.run(ctx))],
    capsules: [
      exits({ file: process.env.TINKER_EXITS }),
      bunSqlite({ file: ":memory:" }),
      picturesServer({
        chromium: options.chromium === undefined ? process.execPath : options.chromium,
        database: ":memory:",
        drawsAtOnce: options.drawsAtOnce ?? framesDefaults.drawsAtOnce,
      }),
      framesServer({ stdout }),
      queueServer({ stdout }),
      frames.board({ serve: true, load: framesLoads }),
      memory.server({ services: [frames.board] }),
      ...(options.loop === true ? [drawAheadServer] : []),
      routes({
        stop: stop.signal,
        table: { "GET /api/pictures/{canvas}/{id}/{version}": pictureRoute },
      }),
    ],
  }).ready;
  closers.push(() => (stop.abort(), server.close()));
  const fetch = server.resolve(routes).fetch;
  const queue = server.resolve(drawAheadQueue);

  const srv = {
    server,
    clock,
    draws,
    queue,
    pass: (ms: number) => clock.advance(ms),
    tick: () => server.run(drawAheadTick),
    seen: (count: number) =>
      until(
        `${String(count)} draws`,
        () => draws.seen.length === count,
        () => draws.seen.length,
      ),
    idle: () =>
      until(
        "an empty draw ahead queue and free draw slots",
        () =>
          queue.due.length === 0 &&
          server.resolve(drawSlots).free === (options.drawsAtOnce ?? framesDefaults.drawsAtOnce),
        () => ({ due: queue.due.length, free: server.resolve(drawSlots).free }),
      ),
    canvas: (name: string) => server.run(createCanvas, { input: { name } }),
    put: async (canvas: string, html: string) => {
      const made = await server.run(putFrame, {
        input: { canvas, html, size: { w: 400, h: 300 } },
      });
      if (made.kind !== "created") throw new Error(made.kind);
      return made.id;
    },
    write: async (canvas: string, id: string, html: string) => {
      const base = server.run(boardMember, { input: { canvas, id } })?.version ?? 0;
      const made = await server.run(putFrame, { input: { canvas, id, base, html } });
      if (made.kind !== "updated") throw new Error(made.kind);
    },
    address: async (canvas: string, id: string, theme = "light") => {
      const got = server.run(boardMember, { input: { canvas, id } });
      const kit = (await server.run(frameKit)).version;
      const dark = theme === "dark" ? "&theme=dark" : "";
      return `/api/pictures/${canvas}/${id}/${got?.version}?s=0.5&k=${got?.k}${dark}&kit=${kit}`;
    },
    get: async (path: string) => {
      const answer = await fetch(new Request(`http://easel.test${path}`), server);
      if (!answer) throw new Error(`no route answers ${path}`);
      return answer;
    },
    ask: async (canvas: string, id: string, theme = "light") => {
      const answer = await srv.get(await srv.address(canvas, id, theme));
      expect(answer.status).toBe(200);
      return new TextDecoder().decode(await answer.arrayBuffer());
    },
  };
  return srv;
}

const { drawAheadDelayMs, drawAheadQuietMs, drawAheadTickMs, drawAheadAskedMs } = framesDefaults;

test("after a put, no draw before 4 s; then one background draw, and the route answers it from the store with no draw", async () => {
  const srv = await boot();
  await srv.canvas("Flow");
  const id = await srv.put("flow", "<p>1</p>");

  srv.pass(drawAheadDelayMs - 1);
  await srv.tick();
  expect(srv.draws.seen).toHaveLength(0);

  srv.pass(1);
  await srv.tick();
  await srv.idle();
  expect(srv.draws.seen).toHaveLength(1);
  expect(srv.draws.seen[0]?.input).toMatchObject({ scale: 0.5, theme: "light", w: 400, h: 300 });

  expect(await srv.ask("flow", id)).toContain("<p>1</p>");
  expect(srv.draws.seen).toHaveLength(1);
});

test("the loop of drawAheadServer draws a put frame after 4 s, with no tick from the test", async () => {
  const srv = await boot({ loop: true });
  await srv.canvas("Flow");
  const id = await srv.put("flow", "<p>1</p>");

  await until(
    "a draw of the loop",
    () => srv.draws.seen.length === 1,
    () => ({ draws: srv.draws.seen.length, due: srv.queue.due.length }),
    async () => {
      srv.pass(drawAheadTickMs);
      await new Promise((done) => setImmediate(done));
    },
  );
  await srv.idle();

  expect(await srv.ask("flow", id)).toContain("<p>1</p>");
  expect(srv.draws.seen).toHaveLength(1);
});

test("three puts of one frame within 4 s give one draw, of the last version", async () => {
  const srv = await boot();
  await srv.canvas("Flow");
  const id = await srv.put("flow", "<p>1</p>");
  srv.pass(1_500);
  await srv.write("flow", id, "<p>2</p>");
  srv.pass(1_500);
  await srv.write("flow", id, "<p>3</p>");

  srv.pass(drawAheadDelayMs - 1);
  await srv.tick();
  expect(srv.draws.seen).toHaveLength(0);

  srv.pass(1);
  await srv.tick();
  await srv.idle();
  srv.pass(drawAheadDelayMs * 2);
  await srv.tick();
  expect(srv.draws.seen).toHaveLength(1);
  expect(srv.draws.seen[0]?.input.html).toContain("<p>3</p>");
  expect(await srv.ask("flow", id)).toContain("<p>3</p>");
  expect(srv.draws.seen).toHaveLength(1);
});

test("a person's ask while a background draw runs stops it, and the person gets the slot", async () => {
  const srv = await boot({ drawsAtOnce: 1 });
  await srv.canvas("Flow");
  const id = await srv.put("flow", "<p>1</p>");
  srv.draws.hold();
  srv.pass(drawAheadDelayMs);
  const ticking = srv.tick();
  await srv.seen(1);

  const asked = srv.ask("flow", id);
  await srv.seen(2);
  expect(srv.draws.seen[0]?.stopped).toBe(true);
  srv.draws.seen[1]?.go();
  expect(await asked).toContain("<p>1</p>");
  await ticking;

  srv.pass(drawAheadQuietMs);
  await srv.tick();
  await srv.idle();
  expect(srv.draws.seen).toHaveLength(2);
});

test("no background draw while a person drew in the last 2 s, and never two background draws at once", async () => {
  const srv = await boot();
  await srv.canvas("Flow");
  const first = await srv.put("flow", "<p>a</p>");
  await srv.put("flow", "<p>b</p>");
  await srv.put("flow", "<p>c</p>");
  srv.pass(drawAheadDelayMs - drawAheadQuietMs / 2);
  await srv.ask("flow", first);
  expect(srv.draws.seen).toHaveLength(1);

  srv.draws.hold();
  srv.pass(drawAheadQuietMs / 2);
  await srv.tick();
  expect(srv.draws.seen).toHaveLength(1);

  srv.pass(drawAheadQuietMs);
  const ticking = srv.tick();
  await srv.seen(2);
  await srv.tick();
  expect(srv.draws.seen).toHaveLength(2);
  expect(srv.draws.seen[1]?.input.html).toContain("<p>b</p>");

  srv.draws.free();
  srv.draws.seen[1]?.go();
  await ticking;
  await srv.idle();
  expect(srv.draws.seen).toHaveLength(3);
  expect(srv.draws.seen[2]?.input.html).toContain("<p>c</p>");
});

test("a new kit version makes each frame of a recently asked canvas due, the newest ask first; a canvas with no ask in 24 h is not drawn", async () => {
  const srv = await boot();
  for (const name of ["Old", "First", "Second"]) await srv.canvas(name);
  const old = await srv.put("old", "<p>old</p>");
  const first = await srv.put("first", "<p>first-1</p>");
  await srv.put("first", "<p>first-2</p>");
  const second = await srv.put("second", "<p>second-1</p>");
  srv.pass(drawAheadDelayMs);
  await srv.tick();
  await srv.idle();
  expect(srv.draws.seen).toHaveLength(4);

  await srv.ask("old", old);
  srv.pass(drawAheadAskedMs + drawAheadTickMs);
  await srv.ask("first", first);
  srv.pass(drawAheadTickMs);
  await srv.ask("second", second);
  expect(srv.draws.seen).toHaveLength(4);

  const look = { color: { primary: { $value: srgb("#3b2fc9") } } };
  const base = (await srv.server.run(frameKit)).version;
  expect(await srv.server.run(lookSet, { input: { look, base } })).toMatchObject({
    kind: "updated",
  });
  srv.pass(drawAheadTickMs);
  await srv.tick();
  await srv.idle();
  srv.pass(drawAheadDelayMs);
  await srv.tick();

  const drawn = srv.draws.seen.slice(4).map((one) => /<p>([\w-]+)<\/p>/.exec(one.input.html)?.[1]);
  expect(drawn).toEqual(["second-1", "first-1", "first-2"]);
  expect(await srv.ask("first", first)).toContain("first-1");
  expect(srv.draws.seen).toHaveLength(7);
});

test("a frame asked only in dark gets only dark background draws, and a frame with no ask gets the last theme asked on its canvas", async () => {
  const srv = await boot();
  await srv.canvas("Flow");
  const id = await srv.put("flow", "<p>1</p>");
  expect(await srv.ask("flow", id, "dark")).toContain("<p>1</p>");
  expect(srv.draws.seen[0]?.input.theme).toBe("dark");

  await srv.write("flow", id, "<p>2</p>");
  const fresh = await srv.put("flow", "<p>new</p>");
  srv.pass(drawAheadDelayMs);
  await srv.tick();
  await srv.idle();
  expect(
    srv.draws.seen
      .slice(1)
      .map((one) => [one.input.theme, /<p>(\w+)<\/p>/.exec(one.input.html)?.[1]]),
  ).toEqual([
    ["dark", "2"],
    ["dark", "new"],
  ]);
  expect(await srv.ask("flow", id, "dark")).toContain("<p>2</p>");
  expect(await srv.ask("flow", fresh, "dark")).toContain("<p>new</p>");
  expect(srv.draws.seen).toHaveLength(3);
});

test("a frame whose background draw runs past the draw limit leaves the queue after its last try, and the next frame is drawn", async () => {
  const srv = await boot();
  await srv.canvas("Flow");
  await srv.put("flow", "<p>slow</p>");
  await srv.put("flow", "<p>next</p>");
  srv.draws.hold();
  srv.pass(drawAheadDelayMs);

  for (let tried = 1; tried <= framesDefaults.drawAheadTries; tried++) {
    const ticking = srv.tick();
    await srv.seen(tried);
    srv.pass(framesDefaults.drawLimitMs);
    await ticking;
  }
  srv.draws.free();
  await srv.tick();
  await srv.idle();

  const drawn = srv.draws.seen.map((one) => /<p>(\w+)<\/p>/.exec(one.input.html)?.[1]);
  const slow = Array.from({ length: framesDefaults.drawAheadTries }, () => "slow");
  expect(drawn).toEqual([...slow, "next"]);
  expect(srv.draws.seen.slice(0, -1).every((one) => one.stopped)).toBe(true);
});

test("pictures.drawAhead.draw answers off with no Chromium, skipped for no frame, stored, drawn, and busy while a person draws", async () => {
  const off = await boot({ chromium: null });
  const item = { canvas: "flow", id: "000000000000", theme: "light" as const };
  expect(await off.server.run(drawAheadDraw, { input: item })).toEqual({ kind: "off" });
  expect(off.server.run(drawAheadAdd, { input: { canvas: "flow", ids: [item.id] } })).toBe(0);
  expect(off.queue.changed.size).toBe(0);

  const srv = await boot();
  await srv.canvas("Flow");
  expect(await srv.server.run(drawAheadDraw, { input: item })).toEqual({ kind: "skipped" });

  const id = await srv.put("flow", "<p>1</p>");
  const own = { ...item, id };
  expect(await srv.server.run(drawAheadDraw, { input: own })).toEqual({ kind: "drawn" });
  expect(await srv.server.run(drawAheadDraw, { input: own })).toEqual({ kind: "stored" });

  srv.draws.hold();
  await srv.write("flow", id, "<p>2</p>");
  const asked = srv.ask("flow", id);
  await srv.seen(2);
  expect(await srv.server.run(drawAheadDraw, { input: own })).toEqual({ kind: "busy" });
  srv.draws.seen[1]?.go();
  await asked;
  srv.pass(drawAheadQuietMs - 1);
  expect(await srv.server.run(drawAheadDraw, { input: own })).toEqual({ kind: "stored" });
});
