# Handoff: site

Written 2026-12-08 by easel-10 (a session of the person, not a lead). Repo: `~/dev/easel`. Mission page:
`tasks/site.md` (top accepted 2026-12-08, the option checks too). Leads so far: none.

## Goal

An agent in a Tinker app writes pages in `design/pages/`, and easel serves them as a site where each frame
shows `src`, or `src` with one option. The base and its reasons: `docs/base.md`. Exploration comes first.

## Done

- `docs/base.md` and the mission top: cbd935a. T0: f0786a7. T0b: caa4822. T0c: this ship.
- T0, T0b, T0c are proofs only, under `~/work/tmp`. No code of easel changed. No file of `~/dev/create` changed.
- The model for T1b is `~/work/tmp/2026-12-08-easel-option-create/create/apps/app/design/`: `overlay.ts`
  (the option in Vite), `ids.ts` (element ids at the transform), `option-show.ts` (changes by class),
  `vite.config.ts`, `options/` (4 options), and `NOTES.md` one level above `create/`.

## In flight

Nothing. The ledger is empty: write the road first (`mission leg easel/site ...`), one leg for each plan task.

## Next steps

1. T1: write `SPEC-site.md` from `docs/base.md` and the T0c lines of `tasks/site.md`. Change the glossary
   in the same ship (frame, canvas, case, page, option, behavior record).
2. T1b: build the option in `src/embed/` (test first): `design` apart from `copy` in `vite.server.ts`, the
   overlay, the id at the transform, the answers module for each option, then the CLI `easel option`.
3. Run the proof again on the real code: `scripts/embed-check.sh` must pass, and the 4 options of the model
   must show as in `NOTES.md`.
4. Then T2 to T7 of the plan.

## Waiting on the human

- None. Each pick of 2026-12-08 is in `docs/base.md`, "Decisions".

## Traps

- The alias plugin of Vite runs first: `resolveId` gets `@/admin/audit` as an absolute path with no extension.
- A file added to an option does not show until the modules of that option are invalidated (watch add, unlink).
- The answers module of the embed is one module. An option with a changed contract needs its own, or the
  old fixture answers with `missing`.
- `tinker check` prints only its first stage that fails. With owed type errors it never reaches the rules:
  run the lint on the option files apart.
- The spike files in `design/` fail the rules of the app. Keep `design/` out of the lint (the embed guide, step 3).
- `offload --dir <tree>` sends a merged tree that is not a git repo. Use `--no-install` and run
  `bun install --frozen-lockfile --ignore-scripts` in the command. easel runs wait 30 min in the queue.
- `git clone --shared` under `~/work/tmp` is the way to work on create with no change in `~/dev/create`.
- `data-easel-view` of the embed needs `data-easel-id` in the source. On `src` there is none: use the id plugin.

## Start here

1. Read this file, `tasks/site.md` and `docs/base.md`.
2. Run `mission ledger easel/site --verify`. A FAIL or DO line is your first job.
3. Run `git log --oneline -10` and `git status --short`.
4. Read `~/work/tmp/2026-12-08-easel-option-create/NOTES.md`.
