# Handoff: queue-moves

Written 2026-11-28 by easel-85 (paseo lead 4ecd827). Repo: `~/dev/easel`. Mission page: `tasks/queue-moves.md`.
Leads so far: 4ecd827. Do not resume them.

## Goal

One typed table of the request moves in `src/queue/moves.ts`. The SQL and `Request.tla` both come from it (E13, tinkered#91).

## Done

- Facts of the moves today, with file:line: `~/work/tmp/2026-11-28-queue-moves-facts/facts.md` (looker worker).
- Mission page top accepted by the person (2026-11-28). The generated `Request.tla` replaces the hand file.
- c361565: the mission page. d85356b: T1, the moves table and the SQL from it (CI gates green). a9a8891: T2, `Request.tla` generated from the table, with a drift test.

## In flight when it stopped

- T2b reviewed (SHIP) and shipped with this file. Open nit: `src/queue/moves-tla.ts:178` finds the kept variables by the start of the conjunct text; take them from the side data.

## Next steps

1. Review the T2b diff with a new checker, run its verify, ship it.
2. T3: a new checker of all success lines; `/api/version` shows the last ship; CI gates green.
3. Report to the person; `mission retire easel/queue-moves`.

## Waiting on the human

- none

## Traps

- The working-tree `tinker.graph` is dirty in the OLD format, from another agent. Do not ship it whole; use `-p` for `queue.*` lines.
- A request on the live easel starts a request agent. Do not make one as a test.
- `ship.sh --full` was red 2 times in browser tests outside `src/queue` at load 10 to 14 (`viewer-kit.test.tsx:809`, `viewer-cases.test.tsx` decision 4). T1 and T2 shipped with the normal gate after the queue tests and TLC passed on offload.
- `bunx vitest` cannot load `bun:sqlite`; use `bun --bun vp test run <files>` through offload.
- `tests/queue-pages.test.ts` belongs to tests-under-load (T4b). `charts.tsv` is shared with cases-ship-2.

## Start here

1. Read this file and `tasks/queue-moves.md`.
2. Run `git log --oneline -10` and `git status --short`.
3. Read `~/work/tmp/2026-11-28-queue-moves-facts/facts.md`.
