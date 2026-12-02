# Handoff: create-design

Written 2026-12-02 by easel-48 (the session that wrote the proposal). Repo: `~/dev/easel`. Mission page:
`tasks/create-design.md` (top v4, accepted 2026-12-02 with D1, D2, D4, D7, D8). Leads so far: none.

## Goal

easel governs the design of create: an accepted model of each screen, stage frames from cases on the
real views of create, drift in both directions at each live commit, and a gate for new designs.

## Done

- The proposal, reviewed two times by a fresh agent, and the top accepted.
- Research in `~/work/tmp/2026-12-02-create-design-move/`: `practice.md`, `doop.md`, `code.md`, `easel.md`,
  Doop and live pictures, and `probe-map/` (a clone of create and `probe.ts`).
- `SPEC-extension.md`: the SDK base (draft), and "Refinement: the lessons of a publish harness" (X13 to X21).
- lagz0ne/easel#38: the data mark, the addressee on requests, and a guide by topic (X13, X15, X17).

## In flight when it stopped

- Nothing runs. No ledger and no road yet.

## Next steps

1. Write the road from the plan: `mission leg easel/create-design L0 now "..."`, and the legs L1 to L8 and STOP.
2. L0: make `~/dev/create-design` (D8: local, a git repo, no remote). Make a copy of create at the live
   pin (`curl -s https://create.vibea.dev/api/health` gives the commit) under `work new`. Add the stage
   files to the copy only. Prove one state of `/projects/$id/assets` as a stage frame on a test easel.
3. L1 beside L0: the records from `apps/app/tinker.graph`, `routes.tsx` and the cells that each page reads.
4. L2 (D1) is a gate: a second easel server, `EASEL_PROJECT=create`, through `hubq`.

## Waiting on the human

- D4: the member `easel-observer` on create (no spend) is a secret and a gate. Ask at L4, not before.
- `tasks/no-texts.md` is untracked and not accepted. D2 puts its SDK base in this mission. The person
  reads `SPEC-extension.md` at the STOP, before L5.

## Traps

- Never change `~/dev/create`. Read it, or use a copy under `~/work/tmp`.
- A `bun install` in a copy under `~/work` runs `prepare` and sets `core.hooksPath` on `~/work`: use
  `--ignore-scripts`.
- The map probe needs easel's `node_modules` linked into the probe folder, and an absolute import of
  `src/map/source.server.ts`. It gave 1 empty state for `runs.runs` and `bugs.news`, and crashed on
  `accounts.session` (`shown.watch is not a function`, `src/map/trial.ts:90`): likely two copies of Tinker.
- Doop is read only. All product pages of create need a sign-in.
- The dirty `src/words/*`, `tests/texts-uses.test.ts`, `tests/browser/texts-page.test.tsx`, `tinker.effects`
  and `tinker.graph` belong to texts-speed. Do not touch them.

## Start here

1. Read this file and `tasks/create-design.md`.
2. Run `git log --oneline -10` and `git status --short`.
3. Run `mission road easel/create-design`.
