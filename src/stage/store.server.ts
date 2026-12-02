import type { Database } from "bun:sqlite";

import { bunSqlite } from "@tinkered/bun/sqlite";
import { capsule, operation } from "@tinkered/core";
import { z } from "zod";

import { boardFrame, stageFrames, stagePages } from "./contract";

const tables = `
CREATE TABLE IF NOT EXISTS stage_members (
  canvas TEXT NOT NULL,
  key TEXT NOT NULL,
  page TEXT NOT NULL,
  page_order INTEGER NOT NULL,
  hash TEXT NOT NULL,
  body TEXT NOT NULL,
  PRIMARY KEY (canvas, key)
);
CREATE TABLE IF NOT EXISTS stage_heads (
  canvas TEXT PRIMARY KEY NOT NULL,
  rev INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS stage_modules (
  name TEXT PRIMARY KEY NOT NULL,
  code TEXT NOT NULL
);`;

const db = z.custom<Database>();

const revRow = z.object({ rev: z.number() }).nullable();

const storedRows = z.array(z.object({ key: z.string(), hash: z.string(), page: z.string() }));

const bodyRows = z.array(z.object({ body: z.string() }));

const nameRows = z.array(z.object({ name: z.string() }));

const pageRows = z.array(
  z.object({ canvas: z.string(), page: z.string(), order: z.number(), frames: z.number() }),
);

export const storedFrame = z.object({ hash: z.string(), page: z.string() });

export type StoredFrame = z.infer<typeof storedFrame>;

export const stageRev = operation({
  label: "stage.rev",
  input: z.object({ canvas: z.string(), db }),
  run: (_, { input }) =>
    revRow.parse(input.db.query("SELECT rev FROM stage_heads WHERE canvas = ?").get(input.canvas))
      ?.rev ?? 0,
});

export const stageStored = operation({
  label: "stage.stored",
  input: z.object({ canvas: z.string(), db }),
  run: (_, { input }) => {
    const ask = input.db.query("SELECT key, hash, page FROM stage_members WHERE canvas = ?");
    const rows = storedRows.parse(ask.all(input.canvas));
    return new Map(
      rows.map((row): [string, StoredFrame] => [row.key, { hash: row.hash, page: row.page }]),
    );
  },
});

export const stagePagesOf = operation({
  label: "stage.pagesOf",
  input: z.object({ canvas: z.string().nullable(), db }),
  run: (_, { input }) => {
    const ask = input.db.query(
      "SELECT canvas, page, MIN(page_order) AS 'order', SUM(instr(key, '@') = 0) AS frames FROM stage_members WHERE ?1 IS NULL OR canvas = ?1 GROUP BY canvas, page",
    );
    return pageRows.parse(ask.all(input.canvas));
  },
});

export const knownModules = operation({
  label: "stage.knownModules",
  input: z.object({ names: z.array(z.string()), db }),
  run: (_, { input }) => {
    const ask = input.db.query("SELECT name FROM stage_modules WHERE name = ?");
    return new Set(input.names.filter((name) => nameRows.parse(ask.all(name)).length > 0));
  },
});

export const canvasExists = operation({
  label: "stage.canvasExists",
  input: z.object({ canvas: z.string(), db }),
  run: (_, { input }) =>
    input.db.query("SELECT 1 FROM frames_canvases WHERE key = ?").get(input.canvas) !== null,
});

export const stageRestore = operation({
  label: "stage.restore",
  depends: {
    connection: bunSqlite.connection,
    frameCells: stageFrames.atScope.controller,
    pageCells: stagePages.atScope.controller,
    stagePagesOf,
  },
  run: async ({ connection, frameCells, pageCells, stagePagesOf }) => {
    const base = connection.db.$client;
    base.exec(tables);

    const rows = bodyRows.parse(base.query("SELECT body FROM stage_members").all());
    for (const row of rows) frameCells.set(boardFrame.parse(JSON.parse(row.body)));
    for (const page of stagePagesOf.run({ input: { canvas: null, db: base } })) pageCells.set(page);

    return rows.length;
  },
});

export const stageServer = capsule({
  label: "stageServer",
  hooks: {
    async start({ run, next }) {
      await run(stageRestore, {}, { role: "setup", explain: "Reads the stage of each canvas" });
      await next();
    },
  },
});
