# Handoff: stage

Written 2026-11-30 by paseo 565c9bb0 (m: stage). Repo: `~/dev/easel`. Mission page: `tasks/stage.md`.
Spec: `SPEC-stage.md`. Leads so far: 565c9bb0. Do not resume it.

## Goal

Userland Tinker code in the product repo gives the IA (pages, sections, frames), the world and the
roles. easel checks that code and shows it on the stage pages of a canvas (T5, one canvas).

## Done

- T0: `SPEC-stage.md`, glossary section "Stage" (1a3e1dd).
- T1: the stage server, the lazy load rule W9 with 4 levels, the model `stage-write` (3fb1ce9).
- T2a, T2b: `stage.check`, members and delta, one module for each screen, the frame mount (799d503).
- T2 fixes for red main #32: browser test of the frame (8536303), effects lines (9b9f1ca).
- T2c: the runner `src/stage/run.ts`, the record `src/stage/record.server.ts`, the CLI
  `easel stage check | put <canvas> [--allow-drop]` (4aa3db8, live build 527).
- T3: the stage layer `/c/<canvas>?layer=stage` (68ad98f, live build 530). T5c removed it: the
  stage pages of the canvas viewer (`src/stage/canvas-frames.tsx`) replace it. `?layer=stage` opens
  the first stage page. Its rules (W7, W9, decision 28, SR1, SR2, the walk) are proven in
  `tests/browser/stage-canvas.test.tsx`, `stage-pin.test.tsx` and `stage-walk.test.tsx`.
- T4: the stage app of easel, `src/ia/` and `cmds/stage.ts`; the canvas `easel-ia` (4755234). Forms in
  frames (d354ebb), frames fit a narrow window (a02aa0f), the 24 frames last in view keep their
  document (6b97b6b). W6 proven live on build 555.
- T4b: a click shows the decision (SPEC decision 28, deb4310, live build 555).
- T5 fixes after the first review: `easel stage check [<canvas>]` runs `tinker check` first and
  gives the stage app the keys of the last stage write, so `stage/key-gone` fires (b2ffcff, build
  557). A plain screen gets its answer kinds from the contracts that it names; Approve on home
  shows the decision live (b1b4295, build 558, easel-ia rev 7).

- T6: a frame within half a window of the view loads before a scroll, with the margin of the canvas
  viewer (`viewer.showMargin`) and the document as root (5fbb18c, live build 561).

## In flight

In the ledger: `mission ledger easel/stage --verify`. Nothing open in code.

## Next steps

1. The mission is done (T5: second review proven, the person confirmed on 2026-12-01). The
   person runs `mission retire easel/stage`.
2. Open gaps: no `--base` flag for `easel stage put` (`changed` is proven by tests only); no live
   run of `easel stage check` (it runs `tinker check`, which must go through `offload`, and offload
   does not copy the agent login); the throwaway canvas `stage-review-xo0gwg` is deleted (2026-12-01).

## Waiting on the human

- none (the throwaway canvas `stage-review-xo0gwg` was deleted on 2026-12-01 with the person's OK)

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
- `tests/ops.test.ts` refuses the word `sight` (and other sink op names) as a whole word outside
  `src/ops/`. A label such as `stage.sight` fails it.
- The ship formatter can split a short `for` or `if` body onto its own line, then lint asks for
  braces. Write braces from the start.
- A sandboxed stage iframe has an opaque origin: `/api/fonts` may need CORS for it (open).
- Start JS has a budget (`speed.json` startJs, 237 KB on 2026-11-30). Measure it on a build of a
  clean copy before a ship that adds client code. A lazy chunk of the stage layer made a chunk
  cycle with the rolldown runtime (35bfa16): the page did not boot. Run the smoke before such a
  ship.
- An offload check run does not bring `tinker.graph` back unless you give `--pull tinker.graph`.
  6b97b6b shipped with no graph lines and made main red (#35).
- An IntersectionObserver with no root ignores `rootMargin` for a frame below the fold of an iframe
  (the vitest browser page is an iframe). Give `root: document`.
- `ship.sh` adds the named paths first, then applies each patch. Do not name a path that is in
  the patch. `ship.sh` does not format the files of a patch: ship your own files by path and
  only `tinker.graph` by patch. End a patch file with a newline.
- After `ship.sh -p`, the index can keep the staged graph lines. Check `git diff --cached`
  before the next `git apply --cached --check`.

## Start here

1. Read this file and the mission page.
2. Run `mission ledger easel/stage --verify`. A FAIL or DO line is your first job.
3. Run `git log --oneline -10` and `git status --short`.
4. Run `mission road easel/stage`.
