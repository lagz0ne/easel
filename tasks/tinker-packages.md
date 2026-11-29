# Mission: each package of easel runs on Tinker

Lead: 7234a67 (gen 2, took over on 2026-11-29; before: b7c400ba, f45e95a8). Accepted: 2026-11-25, "Accept the top of tasks/tinker-packages.md." The person approved the
7 steps on 2026-11-25 ("Go ahead with the plan."). Done: open.

## Mission

Each script, adapter and setting of easel is a Tinker unit, so each step is a span and
`tinker check` covers it, and an install can change each constant through its tag. (The ask of
the person, 2026-11-25: packages to primitives, constants to tags, scripts to cmds.)

## Success

- `scripts/` has no Bun script that a job or a person runs: each one is a cmd in `cmds/` with
  `defineMain`. Only the shell scripts and the Vite plugin `scripts/client-meta.ts` stay.
- Each cmd that the deploy runs (`live-screens`, `map-screens`, `speed`, `build-binary`) prints
  the same last line as before, and the job is green.
- Each constant in the lists of the plan is a tag with its old default. A test changes the tag
  in a scope and sees the new value.
- `bun run check:plain` prints `tinker check: OK`, with each exit of the new operations reached.

## Nono

- Not in: the 23 limits of the wire (sizes and counts in the contracts). Back when a spec for
  them is accepted, because a change there changes the contract of the clients.
- Not in: a change of what a script does. Back when the person asks for it.
- Must not: change a default value, a flag, an exit code or an output line of a script.
- Must not: edit the uncommitted "dark look B" files (`scripts/design-proof.ts`, `src/kit/*`,
  `src/cli/look.ts`, `tinker.graph` hunks and their tests). The lead of dark look B (2e4e4b8a, easel-d7)
  owns them.

## Verify

- `bun run check:plain`, `bun run check:style` and the tests of each step on `offload`: all
  green.
- The real path of each cmd once, with telemetry (a dry run on `offload`): exit 0. A caught
  throw fails a cmd under telemetry, and the tests do not show it.
- After the ship: the deploy job `screens` and the CI `gates` are green on the commit.
- A new reviewer subagent that did not build the work reads the diff and this file.
- Live: `/api/version` shows the ship. Confirms: the green deploy job, and the person.

## Touching

- Step 6: `cmds/design-proof.ts` (new), `scripts/design-proof.ts` (moved), `src/design-proof/` (new),
  `tests/design-proof*.test.ts` (new), `package.json` (the line `design:proof` only, ship with `-p`),
  the lines that name `scripts/design-proof.ts` in `docs/method.md`, `docs/design-canvas.md`,
  `docs/decisions/design-canvases.md`, `docs/decisions/design-system-look.md`,
  `SPEC-live-screens.md` and `.claude/skills/epic-flow/SKILL.md`, `tinker.graph` (its new lines only).
- Step 7b: `src/cli/exit.ts`, `src/cli/frames.ts`, `src/cli/texts.ts`, `src/cli/look.ts`,
  `src/cli/starts.ts`, `src/cli/cases.ts` (told easel-95), `src/cli/queue.ts`, `src/cli/parts.ts`,
  `src/cli/index.ts` (the capsule config only), `src/cli/settings.ts` (new), `tests/cli-settings.test.ts` (new),
  `tests/cli-shot.test.ts`.
- Step 7e: the files of `src/kit/` and `src/mcp/` with a setting, `src/kit/settings.ts` and
  `src/mcp/settings.ts` (new), `tests/kit-settings.test.ts` and `tests/mcp-settings.test.ts` (new),
  `tinker.graph` (the lines `kit.*` and `mcp.*` only). Dark look B freed them (a0503ae).

## Resumed (2026-11-29)

The pause of 2026-11-26 ended. The new lead resumed 6, 7b and 7e from the clones in
`~/work/tmp/2026-11-26-tp-6-7b/`. `tests/browser/viewer-cases.test.tsx` ("SPEC-cases decision 4") is a known
flaky test of cases ship 2 (its T3 fixes the cause). A red `check:plain` from that test only is not a fault of this mission.

## Plan

- [x] 1. The Paseo adapter is a capsule. `src/paseo-adapter/`, `cmds/paseo-adapter.ts`. 09dea46.
- [x] 2. The small scripts are cmds (build scripts). 62f955a.
- [x] 3. `map` and `map-check` are cmds. e0e9b7a.
- [x] 4. `build-binary` is a cmd. 62f955a.
- [x] 5. `speed`, `map-screens` and `live-screens` are cmds. 3e06548, 0bb8566, f271fb4.
- [ ] 6. `design-proof` is a cmd: `scripts/design-proof.ts` to `cmds/design-proof.ts`,
      `package.json` (`design:proof`). Waits: the lead of dark look B (2e4e4b8a, easel-d7) tells me when its `design-proof.ts` ships.
- [x] 7a. Tags: sign-in (524f731), share links, passwords and pictures (c7b50ee), error sink
      and dispatch (1d60d43).
- [ ] 7b. Tags: the CLI `shotTries` and `callDeadline`. `src/cli/`. Check: a test in a scope.
      Waits: `src/cli/look.ts` reads `callDeadline`, and it has uncommitted work of dark look B.
      Both values go in one ship after that work ships.
- [x] 7c. Tags: `silentAfterMs`, `perPass` and `perAddress` of `src/queue/`. The limits in the
      contracts (`maxRunningLimit`, `maxPerDayLimit`, `maxCause`, `maxChannelCanvases`) are wire
      limits: Not in. 3c82c33.
- [x] 7d. Tags: `frameGap` and the arrange values. `src/frames/`. The cases lead agreed after
      T2 (dd65db7). Tags: `frameGap`, `sectionSpace`, `clearance`, `touchSpace`. Left as they are:
      `sectionHead` (the viewer draws with it too, so the client and the server must agree),
      `arrangeGap` (it is the stored default of a column), and the wire limit `maxLayoutFindings`.
      f52936d (build 408, gates and deploy green).
- [ ] 7e. Tags: the values of `src/kit` and `src/mcp`. Dark look B freed the files (a0503ae).
- [x] 7f. Tags: 28 values of the viewer, in `src/viewer/settings.ts`. Left as they are: the
      1500 ms font wait in the iframe script of `paintScript` (it is not a unit), the chunk size of
      `draft.ts`, the steps of the zoom label, the wire limit `maxImageBytes`, and `drop.ts` (it
      has uncommitted work of another mission). `viewer.noAnswerDays` is also read on the server
      (the home inbox): an install sets it in both scopes. 82d93ce.
- [x] 8. A small noise limit for the pixel compare of `live-screens` (8 of 255, as `map-screens`),
      so raster noise does not give a false `differs`. `src/live/takes.server.ts`. 3c82c33.
