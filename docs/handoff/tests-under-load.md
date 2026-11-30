# Handoff: m: tests under load

Written 2026-11-29 21:45 UTC. Repo: `~/dev/easel`. Lead: paseo 5774702 (lead name `m: tests under load`).
Mission page: `tasks/tests-under-load.md`. Ledger: `mission ledger easel/tests-under-load`.

## State

Released 2026-11-30 00:00 UTC. The person: "Whatever improvement has done, can just go release". Live build 497 (d02b4cb).
`tinker check: OK` on a clean copy of origin/main f7d8a98 on vibea2. #10, #15 and #17 are closed. All legs are done.
Not run: the quiet slack run of t5 (the person stopped the load tests at 21:42 UTC). The steps below stay for a later round.
2026-11-30: the person asked for "Up to tinker latest and then let's releease". 48f50ab bumps Tinker to 0.36.4 (live build 506, gates green). It also sets the pan of speed-run back to 200 ms, because a 50 ms pan under load can get no sample.

## Done today

- 6aa8d90: time limits for the server risk rows (telemetry-export 20 s; cli-starts, map-check, queue-dispatch,
  queue-nats 10 s); the speed gate gets a `settleMs` tag (default 500 ms); speed-run sets 0. 93/93 on vibea2.
- d02b4cb: kit-control-fold waits for the right column; a forced-order test proves the old read fails. 29/29.
- 439adeb: browser limits (viewer-canvas, viewer-gate, viewer-act, viewer-signed-in, home).
- A new code-reviewer read 6aa8d90 and d02b4cb: no "Must not" violation. Open: the slack times of the new limits.
- CI gates green on 6aa8d90 and d02b4cb.

## Left in t5 (Verify)

1. One quiet full-suite slack run on a clean copy of origin/main. It must list no test under 8x.
   Command (from a `git archive` copy): `offload --dir <copy> --rm --timeout 30min --pull slack-quiet.json --
env SLACK_OUT=slack-quiet.json bun --bun vp test run --reporter=default --reporter=./tests/support/slack-reporter.ts`.
   The run of 21:33 UTC was stopped mid-suite; it has no result. Stream: `t5.slack`.
2. `offload -- bun run check:plain` on HEAD: it must print `tinker check: OK`.
3. CI `gates` green on the last commit.
4. Close #10, #15 and #17 with their commits (`GH_TOKEN="$(gh auth token --user lagz0ne)"`).

## Notes

- cases-ship-2 found a race class: `page.elementLocator(host)` on a plain div builds a text filter, and a text
  change makes it stale. They use `data-testid` in viewer-cases (their T9). It can be a rule of waits-static.
- Harness: `~/work/tmp/2026-11-26-tests-under-load/` (quota.sh, risk and slack reports, verify-5c9309b.md).

## Traps

- Never raise a timeout or budget as a fix, and never delete, skip or weaken a test (Nono).
- Run one offload at a time. easel is low priority.
- Never `pkill`. Kill by explicit PID.

## Start here

1. Read this file, then run `mission ledger easel/tests-under-load --verify`.
2. Run `offload slots`, then do step 1 of "Left in t5".
