# Handoff: m: fast open (make the app run really fast)

Written 2026-11-30 by lead ae25d4d (paseo). Repo: `~/dev/easel`. Mission page: `tasks/fast-open.md`.
Leads so far: paseo-531533d8 (easel-5c), ae25d4d. Do not resume them.

## Goal

A person opens a canvas page in a new browser and sees each frame in view in 2 s, also on the first
open after a put or a new look (Q1, S8).

## Done

- T1 d9fb0cc (picture store), T1b 6f3e769 (theme), T7 3d8d542 (console).
- T2 bd15442: draw ahead (D4, D5 tries, D6 theme per frame). Live build 511, CI green.
- D7 5961be9: after a new look, only the frames asked in 24 h, newest ask first. Live build 514.
- T6 b4f64ff: the speed gate measures a cold open at 20 and 200 frames. CI: 811 ms, 1389 ms.
- T5: live socket has permessage-deflate (Tinker 0.36.4, 48f50ab).
- Cut: T3 (a move keeps the version), T4 (the card has a background), T3b (see Traps).
- Live verify (build 514): 5 cold opens at load below 8, p50 1406 ms, route max 5 ms, no 503, no draw;
  the first open after the deploy drew nothing; a put was drawn ahead 4.3 s later.
  Evidence: `~/work/tmp/2026-11-30-fast-open-verify/NOTES.md`, `~/work/tmp/2026-11-30-fast-open-t2-verify/NOTES.md`.

## In flight

In the ledger: `mission ledger easel/fast-open --verify`. Take the road leg `newlook` first: it waits on
the person.

## Next steps

1. When the person answers `newlook`: A = change one look token with `easel look set`, then
   `easel look undo` at once, wait for the draw ahead, then 1 cold open of map-sign-in and its spans.
2. Read the verdicts of the final reviewer subagent; close the gaps it names.
3. Report to the person: each success check with its evidence. Empty "Touching", fill "Done".

## Waiting on the human

- `newlook`: may the lead make a live look version and undo it (pick A)? B: wait for a real look
  change. C: prove it in the speed gate only.
- The browser session of vibea-claude that a verify subagent used: its cookie showed in a tool
  output. Pick: end it (`easel users end <session>`, owner).

## Traps

- Run vitest and check:* only on offload, one run at a time. `ship.sh --full` runs check:plain on
  vibea: instead, build the exact tree (temp index, `git archive`) and run
  `offload --dir <tree> -- bun run check:plain`; `tinker check --write` there writes `tinker.effects`.
- tinker.graph has dirty texts-speed lines: ship your lines with a patch built from `git diff -U0`.
- tests: no fixed sleep or short poll (`tests/waits-static.test.ts`); use `tests/support/wait.ts`.
- A cold open on vibea above load 10 is client-bound (p50 4.1 s at load 15): measure below load 8.
- T3b parked (`~/work/tmp/2026-11-30-fast-open-t3b-parked.patch`): a hash of the kit row misses the
  design parts of `fillAt`/`designAt` (wrong pixels risk), and two equal looks hashed differently.
- A look set with the same values answers `unchanged`: no new kit version.
- Clean room: do not open the source of upstream doop (AGPL-3.0).

## Start here

1. Read this file and the mission page.
2. Run `mission ledger easel/fast-open --verify` and `mission road easel/fast-open`.
3. Run `git log --oneline -10` and `git status --short`.
4. Run `curl -s https://easel.vibea.dev/api/version`.
