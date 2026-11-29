# Handoff: queue-moves

Written 2026-11-29 by easel-85 (paseo lead 4ecd827). Repo: `~/dev/easel`. Mission page: `tasks/queue-moves.md`.
Leads so far: 4ecd827. Do not resume them. The mission is done and retired.

## Goal

One typed table of the request moves in `src/queue/moves.ts`. The SQL and `Request.tla` both come from it (E13, tinkered#91).

## Done

- c361565: the mission page. d85356b: T1, the moves table and the SQL from it. a9a8891: T2, `Request.tla` generated from the table, with a drift test. edb23c2: T2b, the explicit TLA+ side of each set word and the header note on `agreed`.
- T3: a new reviewer gave SHIP. `/api/version` showed edb23c2 (build 447), and CI gates was green. TLC: 17 distinct states, 48 generated, depth 7, no error; `request-life ok`.
- The person read the generated `Request.tla` and confirmed the mission on 2026-11-29.

## In flight when it stopped

- none

## Next steps

1. Backlog item QM-1 (`tasks/backlog.md`): `src/queue/moves-tla.ts:178` finds the kept variables by the start of the conjunct text. Take them from the side data.
2. The next E13 step is in `docs/handoff/northstar-as-designed.md`.

## Waiting on the human

- none

## Traps

- `agreed` is not in the model. The liveness property assumes that each request is agreed (the header of `Request.tla` says so).
- `ship.sh --full` was red 2 times in browser tests outside `src/queue` at load 10 to 14 (`viewer-kit.test.tsx:809`, `viewer-cases.test.tsx` decision 4).
- `bunx vitest` cannot load `bun:sqlite`; use `bun --bun vp test run <files>` through offload.
- Run `bun scripts/request-tla.ts --write` after a change to the moves table, then `scripts/statecharts.sh --check request-life`.

## Start here

1. Read this file and `tasks/queue-moves.md`.
2. Read `src/queue/moves.ts` and `src/queue/moves-tla.ts`.
