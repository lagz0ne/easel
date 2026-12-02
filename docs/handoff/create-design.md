# Handoff: create-design

Written 2026-12-02 by lead 51fa4bc. Repo: `~/dev/easel` and `~/dev/create-design` (local git, no remote, D8).
Mission page: `tasks/create-design.md` (top v4, accepted 2026-12-02 with D1, D2, D4, D7, D8). Leads so far:
easel-48 (proposal), 51fa4bc. Do not resume them.

## Goal

easel governs the design of create: an accepted model of each screen, stage frames from cases on the
real views of create, drift in both directions at each live commit, and a gate for new designs.

## Done

- L0 (create-design 90bfeff): `bun run smoke:l0` shows `lead.assets.shown` on a test easel, from a copy
  of create at d961ac92 with the stage runner of easel (ca863e3, 21 files) and `app/` added. No easel change.
- L1 (create-design 54a83c1): `bun run understand --check` OK. `records/README.md` is the readable report:
  22 records, 371 Doop fates, 656 conflicts by kind.
- L3 (easel 2eadb9c, 083c558, bdf7423, 8eb6dd9; build 580; create-design 72b07e5): requests and pins on
  stage frames (`SPEC-stage-requests.md`, model `stage-pin`). `bun run smoke:l3` proves it on a test easel.
- L4a cut (create-design 5f996fd): base-choice cases, 29,510 states give 127 cases.
- L4b, L4d (create-design c626e70, e8bede2): cases as stage frames from one module; each conflict group is a
  raised request with options on its frame (`scripts/understand/raises.ts`).
- L4c (easel 867fd98, build 582): `request.raise`; only an owner answers or closes a raised request.
- L4e so far (create-design abed35b): areas assets, projects, entry. `bun run smoke:l4`: 31 cases, 28
  frames, 3 skips, 48 requests for 201 conflicts, 0 wait.

## In flight

`mission ledger easel/create-design --verify`. L2 waits on the person (hubq for a second easel server).
L4e: prompts, bugs, shell, studio are not on the stage yet.

## Next steps

1. L4e, one area at a time. For a record: add it to `stageRecords` (`app/src/design/case-screens.ts`), its
   calls to `recordCalls` (`app.server.ts`), its role and search if needed, world data in
   `world.server.ts` (pin each id in `people.ts`), and a setter in `case-cells.ts` for each axis cell.
   Pieces (shell, bug-*) need a host path and a base per record. Bugs read a copy of GitHub issues: use
   the GitHub fake of the tests of create. Prompts and studio need model calls: use the mock model of
   `tests/prompts/board-api.test.ts`.
2. After the person says yes to L2: `hubq` (skill `hub-request`), then check `/api/version` of the new host.

## Waiting on the human

- L2: the hubq request for `easel-create.vibea.dev` (D1). Pick: yes.
- D4 (member `easel-observer` on create) at L4. `SPEC-extension.md` read at the STOP, before L5.

## Traps

- Never change `~/dev/create`. `bun run copy` makes the copy under `~/work/tmp/2026-12-02-create-design-copy/`
  with `bun install --ignore-scripts`.
- The `easel` in `~/.local/bin` is from 2026-11-26 and has no `stage`. The build 582 binary (with
  `raise`) is in `~/work/tmp/2026-12-02-create-design-copy/bin/easel`.
- A stage frame replays recorded replies by call name, in order. A call with no reply waits for ever, so the
  frame shows its loading state. The router entry is the search of the case path.
- better-auth makes a new device code each run: the world pins it in the table `device_code`.
- The map of easel gives `MissingConfig` on most cells of create. Do not change it (Nono); read types instead.
- A mission check that runs over 30 s must look like a behavior check (`smoke`, `bun run test`), or it times out.
- Doop is read only. Product design changes while we work (276 frames on 2026-12-02 08:28, 269 before).
- `agent-browser snapshot` does not show the stage pins: wait with `wait --text "#1"`.
- The dirty `src/words/*` and `tinker.*` files belong to texts-speed. Do not touch them.

## Start here

1. Read this file and `tasks/create-design.md`.
2. Run `mission ledger easel/create-design --verify`. A FAIL or DO line is your first job.
3. Run `git log --oneline -10` and `git status --short`, here and in `~/dev/create-design`.
4. Run `cd ~/dev/create-design && bun run understand --check`.
