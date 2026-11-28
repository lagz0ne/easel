# Handoff: queue-moves

Written 2026-11-28 by easel-85 (paseo lead 4ecd827). Repo: `~/dev/easel`. Mission page: `tasks/queue-moves.md`.
Leads so far: 4ecd827. Do not resume them.

## Goal

One typed table of the request moves in `src/queue/moves.ts`. The SQL and `Request.tla` both come from it (E13, tinkered#91).

## Done

- Facts of the moves today, with file:line: `~/work/tmp/2026-11-28-queue-moves-facts/facts.md` (looker worker).
- Mission page top accepted by the person (2026-11-28). The generated `Request.tla` replaces the hand file.

## In flight when it stopped

- T1 (table and SQL) is with a builder.

## Next steps

1. Review the T1 diff, run its verify, ship it.
2. T1 was given to a builder (opus/high: shared file, contract).
3. T2 to a builder: the TLA+ generator and the drift test. Then T3 checker and live proof.

## Waiting on the human

- none

## Traps

- The working-tree `tinker.graph` is dirty in the OLD format, from another agent. Do not ship it whole; use `-p` for `queue.*` lines.
- A request on the live easel starts a request agent. Do not make one as a test.
- `tests/queue-pages.test.ts` belongs to tests-under-load (T4b). `charts.tsv` is shared with cases-ship-2.

## Start here

1. Read this file and `tasks/queue-moves.md`.
2. Run `git log --oneline -10` and `git status --short`.
3. Read `~/work/tmp/2026-11-28-queue-moves-facts/facts.md`.
