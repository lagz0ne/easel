import type { Database } from "bun:sqlite";

import { bunSqlite } from "@tinkered/bun/sqlite";
import { operation } from "@tinkered/core";
import { z } from "zod";

import {
  applyInput,
  boardFrame,
  moduleName,
  stageContracts,
  stageFrames,
  stageMember,
  stagePages,
} from "./contract";
import type { ApplyInput, ApplyOutput, BoardPage, StageMember } from "./contract";
import { memberHashOf, sha256Of } from "./hash";
import { canvasExists, knownModules, stagePagesOf, stageRev, stageStored } from "./store.server";
import type { StoredFrame } from "./store.server";

const db = z.custom<Database>();

const stored = z.custom<Map<string, StoredFrame>>();

const heads = operation({
  label: "stage.heads.do",
  input: stageContracts["stage.heads"].input,
  depends: { connection: bunSqlite.connection, stageRev, stageStored },
  run: async ({ connection, stageRev, stageStored }, { input }) => {
    const base = connection.db.$client;
    return base.transaction(() => {
      const rev = stageRev.run({ input: { canvas: input.canvas, db: base } });
      const frames = stageStored.run({ input: { canvas: input.canvas, db: base } });
      return { rev, hashes: Object.fromEntries([...frames].map(([key, one]) => [key, one.hash])) };
    })();
  },
});

const missing = operation({
  label: "stage.missing.do",
  input: stageContracts["stage.missing"].input,
  depends: { connection: bunSqlite.connection, knownModules },
  run: async ({ connection, knownModules }, { input }) => {
    const known = knownModules.run({ input: { names: input.names, db: connection.db.$client } });
    return { missing: input.names.filter((name) => !known.has(name)) };
  },
});

const answerRow = z.object({ hash: z.string(), body: z.string() }).nullable();

const answer = operation({
  label: "stage.answer.do",
  input: stageContracts["stage.answer"].input,
  depends: { connection: bunSqlite.connection },
  run: async ({ connection }, { input }) => {
    const ask = connection.db.$client.query(
      "SELECT hash, body FROM stage_members WHERE canvas = ? AND key = ?",
    );
    const row = answerRow.parse(ask.get(input.canvas, input.key));
    if (row === null) return { kind: "gone" } as const;

    const { value, replies } = stageMember
      .pick({ value: true, replies: true })
      .parse(JSON.parse(row.body));
    return { kind: "found", hash: row.hash, value, replies } as const;
  },
});

export const missingModules = operation({
  label: "stage.missingModules",
  input: z.object({ write: applyInput, db }),
  depends: { knownModules },
  run: ({ knownModules }, { input: { write, db } }) => {
    const sent = new Set(write.modules.map((one) => one.name));
    const wanted = [...new Set(write.set.map((one) => one.module))].filter(
      (name) => !sent.has(name),
    );
    const known = knownModules.run({ input: { names: wanted, db } });
    return wanted.filter((name) => !known.has(name));
  },
});

export const refusalOf = operation({
  label: "stage.refusalOf",
  input: z.object({ write: applyInput, db, rev: z.number(), stored }),
  depends: { canvasExists, sha256Of, missingModules },
  run: ({ canvasExists, sha256Of, missingModules }, { input: { write, db, rev, stored } }) => {
    if (!canvasExists.run({ input: { canvas: write.canvas, db } })) {
      return { kind: "noCanvas", canvas: write.canvas } as const;
    }
    if (write.base !== rev) return { kind: "changed", rev } as const;

    const bad = write.modules.filter((one) => sha256Of.run({ input: one.code }) !== one.name);
    if (bad.length > 0) return { kind: "badModule", names: bad.map((one) => one.name) } as const;

    const gone = write.drop.filter((key) => stored.has(key));
    if (gone.length > 0 && !write.allowDrop) return { kind: "keyGone", keys: gone } as const;

    const lost = missingModules.run({ input: { write, db } });
    return lost.length > 0 ? ({ kind: "noModule", names: lost } as const) : null;
  },
});

type Row = StageMember & { canvas: string; hash: string };

type Away = { page: string; key: string };

export const writeStage = operation({
  label: "stage.write",
  input: z.object({
    write: applyInput,
    db,
    rev: z.number(),
    rows: z.custom<Row[]>(),
    gone: z.custom<Away[]>(),
  }),
  run: (_, { input: { write, db, rev, rows, gone } }) => {
    const addModule = db.query("INSERT OR IGNORE INTO stage_modules (name, code) VALUES (?, ?)");
    for (const one of write.modules) addModule.run(one.name, one.code);

    const keep = db.query(
      "INSERT OR REPLACE INTO stage_members (canvas, key, page, page_order, hash, body) VALUES (?, ?, ?, ?, ?, ?)",
    );
    for (const row of rows) {
      keep.run(row.canvas, row.key, row.page, row.pageOrder, row.hash, JSON.stringify(row));
    }

    const drop = db.query("DELETE FROM stage_members WHERE canvas = ? AND key = ?");
    for (const one of gone) drop.run(write.canvas, one.key);

    db.query("INSERT OR REPLACE INTO stage_heads (canvas, rev) VALUES (?, ?)").run(
      write.canvas,
      rev + 1,
    );
  },
});

type Planned = {
  answer: ApplyOutput;
  rows: Row[];
  away: Away[];
  pagesBefore: BoardPage[];
  pagesAfter: BoardPage[];
};

export const changesOf = operation({
  label: "stage.changesOf",
  input: z.object({ write: z.custom<ApplyInput>(), stored }),
  depends: { memberHashOf },
  run: ({ memberHashOf }, { input: { write, stored } }) => {
    const rows = write.set
      .map((one) => ({ ...one, canvas: write.canvas, hash: memberHashOf.run({ input: one }) }))
      .filter((row) => stored.get(row.key)?.hash !== row.hash);
    const gone = write.drop.flatMap((key) => {
      const was = stored.get(key);
      return was ? [{ key, page: was.page }] : [];
    });
    const moved = rows.flatMap((row) => {
      const was = stored.get(row.key);
      return was && was.page !== row.page ? [{ key: row.key, page: was.page }] : [];
    });
    return { rows, gone, away: [...gone, ...moved] };
  },
});

export const planApply = operation({
  label: "stage.planApply",
  input: z.object({ write: z.custom<ApplyInput>(), db }),
  depends: { stageRev, stageStored, refusalOf, changesOf, writeStage, stagePagesOf },
  run: (deps, { input: { write, db } }): Planned => {
    const { stageRev, stageStored, refusalOf, changesOf, writeStage, stagePagesOf } = deps;
    const canvas = write.canvas;
    const rev = stageRev.run({ input: { canvas, db } });
    const stored = stageStored.run({ input: { canvas, db } });
    const none = { rows: [], away: [], pagesBefore: [], pagesAfter: [] };
    const refusal = refusalOf.run({ input: { write, db, rev, stored } });
    if (refusal) return { answer: refusal, ...none };

    const { rows, gone, away } = changesOf.run({ input: { write, stored } });
    if (rows.length === 0 && gone.length === 0) return { answer: { kind: "same", rev }, ...none };

    const pagesBefore = stagePagesOf.run({ input: { canvas, db } });
    writeStage.run({ input: { write, db, rev, rows, gone } });
    const pagesAfter = stagePagesOf.run({ input: { canvas, db } });
    const counts = { set: rows.length, dropped: gone.length, modules: write.modules.length };
    return {
      answer: { kind: "applied", rev: rev + 1, ...counts },
      rows,
      away,
      pagesBefore,
      pagesAfter,
    };
  },
});

const apply = operation({
  label: "stage.apply.do",
  input: stageContracts["stage.apply"].input,
  depends: {
    connection: bunSqlite.connection,
    frameCells: stageFrames.atScope.controller,
    pageCells: stagePages.atScope.controller,
    planApply,
  },
  run: async ({ connection, frameCells, pageCells, planApply }, { input }) => {
    const base = connection.db.$client;
    const planned = base.transaction(() => planApply.run({ input: { write: input, db: base } }))();
    const canvas = input.canvas;
    for (const one of planned.away) frameCells.delete({ canvas, page: one.page, key: one.key });
    for (const row of planned.rows) frameCells.set(boardFrame.parse(row));

    const kept = new Set(planned.pagesAfter.map((page) => page.page));
    for (const page of planned.pagesBefore.filter((one) => !kept.has(one.page))) {
      pageCells.delete({ canvas, page: page.page });
    }
    for (const page of planned.pagesAfter) pageCells.set(page);

    return planned.answer;
  },
});

export const stageOps = {
  "stage.heads": heads,
  "stage.missing": missing,
  "stage.apply": apply,
  "stage.answer": answer,
};

const codeRow = z.object({ code: z.string() }).nullable();

export const moduleCache = "public, max-age=31536000, immutable";

export const stageModuleRoute = operation({
  label: "stage.moduleRoute",
  input: z.object({ name: z.string() }),
  depends: { connection: bunSqlite.connection },
  run: async ({ connection }, { input }) => {
    const name = moduleName.safeParse(input.name);
    const ask = connection.db.$client.query("SELECT code FROM stage_modules WHERE name = ?");
    const row = name.success ? codeRow.parse(ask.get(name.data)) : null;
    if (row === null) {
      return new Response(null, {
        status: 404,
        headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
      });
    }

    return new Response(row.code, {
      status: 200,
      headers: {
        "Content-Type": "text/javascript; charset=utf-8",
        "Cache-Control": moduleCache,
        "Access-Control-Allow-Origin": "*",
        "X-Content-Type-Options": "nosniff",
      },
    });
  },
});
