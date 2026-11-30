# Handoff: design loop requests product#27, #29, #30, #31

Written 2026-11-27 from the session logs (weekly limit hit). Repo: `~/dev/easel`.
Old agents (all idle, last active 2026-11-25, all resolved their request): paseo-c7c99002 (#27, session 5f020cba), paseo-0995a675 (#29, session 2414e481), paseo-04eda189 (#30, session ad762b2b), paseo-23ac05a4 (#31, session 3b6e0847). Do not resume them.
Mission page: none (rule source: `SPEC-design-loop.md` rule 6, `AGENTS.md` "Request agent").

## Goal

Each agent did one request of the person on the live easel: claim it with `easel next --canvas product --n <N>`, change the frame or code, ship, resolve with the build name. Nothing is left to resume except the loose ends below.

## Done

- #27 (frame 7f16dbeae010, page live): States menu moved out of the dock into its own bar "Switches", top right. Commit f0e442e, live in build 401 (checked at 404). Resolved. Specs updated: SPEC-pieces rule 11, SPEC-words rules 10 and 13. Chart viewer-overlays has rule TheStickIsFree.
- #29 (frame 908f00ab1622 v66): no code needed. The selection mark was already live from 88907db (product#28) in build 394 (82d93ce). Resolved.
- #30 (page 0-read-me): page script split into `index-*.js` and `vendor-*.js` in `vite.config.ts`; `speed.json` and `tests/speed.test.ts` updated. Commit c1786b9, build 400. Revisit visit loads about 73 KB, not 280 KB. Resolved.
- #31 (page 0-read-me): Send button turns at once and shows "Sending..." until easel answers. Commit 26837b1, build 402. Resolved. Slowness then was machine load (about 70 on 8 cores), not the code.

## In flight when it stopped

- Nothing running.
- #30: CI `gates` for c1786b9 was cancelled (a newer push started its own run). No green run for that commit was seen.
- #27: `bun run check:plain` failed on one blank-line rule in `tests/browser/viewer-request.test.tsx` (another agent's uncommitted file).
- #31: `tinker check` graph stage gave 225 findings in `src/build/` (another mission's work, not touched).

## Next steps

1. Check that the later main commits have green CI: `GH_TOKEN="$(gh auth token --user lagz0ne)" gh run list -R lagz0ne/easel`.
2. #30: an empty-cache visit still loads the full 280 KB. Further cuts of the first-load size are unknown; see `tasks/fast-open.md`.
3. Nothing else to do for these four. For a new request, follow the "Request agent" rule: check the live build first with `git merge-base --is-ancestor <sha> <live>`.

## Waiting on the human

- none

## Traps

- Docs-only commits do not deploy. Check `/api/version` for the build.
- A shared file with another agent's edits (`src/viewer/canvas.css`, `canvas.tsx`): ship only your hunk with `ship.sh -p`. Never name the whole file.
- Kill by explicit PID, after reading `/proc/<pid>/cmdline`. Never `pkill`.
- Run waits in the foreground as a shell loop, not as a background task.
- Login must be member vibea-claude: `easel whoami`.

## Start here

1. Read this file.
2. Run `git -C ~/dev/easel log --oneline -10` and `git status --short`.
3. Run `curl -s https://easel.vibea.dev/api/version` and `easel next --canvas product`.
