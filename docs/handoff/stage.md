# Handoff: stage

Written 2026-11-30 by paseo 565c9bb0 (m: stage). Repo: `~/dev/easel`. Mission page: `tasks/stage.md`.
Spec: `SPEC-stage.md`. Leads so far: 565c9bb0. Do not resume it.

## Goal

Userland Tinker code in the product repo gives the IA (pages, sections, frames), the world and the
roles. easel checks that code and shows it on a stage layer of a canvas.

## Done

- T0: `SPEC-stage.md`, glossary section "Stage" (1a3e1dd).
- T1: the stage server, the lazy load rule W9 with 4 levels, the model `stage-write` (3fb1ce9).
- T2a, T2b: `stage.check`, members and delta, one module for each screen, the frame mount (799d503).
- T2 fixes for red main #32: browser test of the frame (8536303), effects lines (9b9f1ca).
- T2c: the runner `src/stage/run.ts`, the record `src/stage/record.server.ts`, the CLI
  `easel stage check | put <canvas> [--allow-drop]` (4aa3db8, live build 527).

## In flight

In the ledger: `mission ledger easel/stage --verify`. Nothing open in code.

## Next steps

1. T3: the stage layer. A view of the canvas reads `stagePages`, then the light `stageFrames` rows
   of the open page, then `stage.answer` for each frame in view only. Each frame is a sandboxed
   iframe that loads `/api/stage/m/<name>` and the answer as JSON in `#easel-stage`.
2. The browser test of the load counts (success 4 and 6), then `bun run smoke`.
3. T4: `src/ia/` and `cmds/stage.ts`. The home page `/` has no cell: the runner needs a cell for
   each screen now (`stage/no-cell`). Decide a cell for it, or a screen with no cell.

## Waiting on the human

- none

## Traps

- `tinker check --write` stops at the first red stage. A red tests stage hides the exits and the
  effects stages. Before a ship, run `tinker check` (no --write) on a clean copy: a clone under
  `~/work/tmp` with HEAD and only the stage paths, then `offload` from that clone.
- The dirty `src/words/*` and `tests/browser/texts-page.test.tsx` of texts-speed fail `tinker check`
  in the shared checkout. They are not stage files.
- Ship only the stage lines of `tinker.graph` and `tinker.effects` with `-p <patch>`. A changed
  line of a shared op (such as `cli.run`) must replace its old line.
- `createScope()` with no capsules gives the scope at once; `.ready` is not the scope.
- The memory client sends the role headers as call meta; `headers` alone does not sign in.

## Start here

1. Read this file and the mission page.
2. Run `mission ledger easel/stage --verify`. A FAIL or DO line is your first job.
3. Run `git log --oneline -10` and `git status --short`.
4. Run `mission road easel/stage`.
