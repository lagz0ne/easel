# Mission: tests under load

Lead: easel-e4 (paseo 009665e7, `m: tests under load`); new lead 2026-11-29. Accepted: 2026-11-26 02:29 UTC, "Accept the top of tasks/tests-under-load.md." Changed: 2026-11-29 ~08:00 UTC, the person asked for "a different analytical method rather than just using brute force testing" and wrote "Accept" to the analytic method (slack, CPU quota, static wait check, forced order), the load gate of the speed budget, and parallel CLI calls in `src/live/run.server.ts`. Released: 2026-11-29 ~23:55 UTC, the person: "Whatever improvement has done, can just go release" (live build 497, d02b4cb). Not run: the quiet slack run of Verify (the person stopped the load tests at 21:42 UTC).

## Mission

A gate gives the same result at a load of 25 as at a load of 2, so a red gate always names a
fault of the code. (Issues #10, #15, #17.)

## Evidence (2026-11-26)

- #10 and #17 are open since 2026-11-23. Fixed before: kit-make, kit-tsx, frames-app speed,
  kit-runtime `kit.check` and share-password (192b60c, ff6b4bf, e9a9058).
- Not fixed: `share.test.ts` "a link keeps its 1000 newest passes" (30 s at load 23); the restart
  tests of kit-texts and pictures "key names" (now 30 s, cause not found); `share-cli.test.ts:262`
  and `shutdown.test.ts:207` (#10); `viewer-act.test.tsx` did not start in 60 s at load 12.
- #15: in 7 speed runs, pan at 200 frames had p50 17 ms and p95 18 ms, but `max` gave
  `slowerThanBase` 5 times (max 22 to 42 ms, budget 100 ms). The last run (1130da7) gives
  `change` at 200 frames a p50 of 257 ms against a base of 191 ms.
- `runs.jsonl` (from 1046a7d): 2 of 19 ships stopped because the load was above 10.

## Success

- Each test has a slack of 8x or more: its time limit divided by its time in one quiet run
  (the slack report). The tests of Evidence are in it.
- A static check of waits is green: no fixed sleep that waits for a state, no poll limit below
  the test timeout, no wait with no name, no test on the 5 s default that boots a server or
  starts a process.
- Each fake with an order of messages has a test of a forced order (twice, out of order).
- The full suite passes 3 of 3 runs under a CPU quota of 25% (a fixed 4x slowdown).
- No test in `tests/` has a timeout above 30 s. A test that waits for a server or a browser
  waits for a signal (a ready line, an event), not for the wall clock.
- Two speed runs on one commit give the same verdict for each step. A `max` of pan under its
  budget does not give `slowerThanBase`.
- #10, #15 and #17 are closed, each with the commit that closes it.

## Nono

- Not in: a faster host or new job slots for `offload`. Back when a test is green under load and
  the gate is still too slow.
- Not in: the speed of `open` cold. The mission "fast open" has it.
- Must not: delete a test, skip it, or lower what it proves, to make it pass.
- Must not: raise a budget of the speed gate, or a timeout, as a fix.
- Must not: change the code of the app only to make a test pass.

## Verify

- The slack report of one quiet run lists no test under 8x.
- The static wait check runs in the suite and passes; a planted bad wait makes it fail.
- 3 full-suite runs under a CPU quota of 25% (systemd-run CPUQuota) pass, each in a new process.
- `offload -- bun run speed` two times on one commit: the verdicts are the same.
- `bun run check:plain` prints `tinker check: OK`.
- A new reviewer subagent that did not build the work reads each diff against "Must not".
- Live: CI `gates` is green on the last commit. Confirms: the next retro shows no red with the
  cause "load".

## Touching

- `tasks/tests-under-load.md`
- T2 (#15): `src/speed/verdict.ts`, `src/speed/steps.server.ts` (the base text of a row, and the
  pan samples of each run), `src/speed/settings.ts` (the default of `panRuns` only),
  `tests/speed.test.ts`, `tests/speed-run.test.ts`, `SPEC-speed.md` (the text of the alert only), `tinker.graph` (the lines
  `speed.*` only). The mission fast open has `src/speed/*` after this task (its T6).
- T4a: `tests/live-screens-run.test.ts`, `tests/map-screens.test.ts`, `tests/binary.test.ts`, `tests/kit-binary.test.ts`, `tests/build-binary.test.ts`, `tests/db-generate.test.ts`, `tests/build-checks.test.ts`, and `tests/speed-run.test.ts` (the timeouts only).
- T4b: `tests/body-limits.test.ts`, `tests/map-source.test.ts`, `tests/map-card.test.ts`, `tests/queue-pages.test.ts`, `tests/frames.test.ts`, `tests/pages.test.ts`, `tests/frames-ready.test.ts`, `tests/cli-frames.test.ts`, `tests/access-session-door.test.ts`, `tests/kit-lint.test.ts`, `tests/texts-live.test.ts`.
- T3: `tests/share.test.ts`, `tests/shutdown.test.ts` (shipped a940938).
- T3b: `vite.config.ts` (the server project: `setupFiles` only), `tests/support/tmpfs.setup.ts` (new).
- T3c1: `tests/install.test.ts`, `tests/mcp.test.ts`, `tests/mcp-queue.test.ts`, `tests/cli-cmd.test.ts`, `tests/single-cmd.test.ts`, `tests/telemetry-no-export.test.ts`, `tests/share-cli.test.ts`.
- T3c2: `tests/kit-check.test.ts`, `tests/map-check.test.ts`, `tests/queue-dispatch.test.ts`, `tests/share-password.test.ts`, `tests/share-name.test.ts`, `tests/paseo-adapter.test.ts`, `tests/drizzle.test.ts`.
- T4c: `tests/frames-app.test.ts`, `tests/kit-store.test.ts`, `tests/pictures.test.ts` (the timeouts
  only; dark look B and fast open agreed).
- T6 (the fake frame keeps only its first port; found by cases ship 2): `tests/browser/viewer-switches.test.tsx`, `tests/browser/viewer-words.test.tsx`, `tests/browser/viewer-kit.test.tsx`, `tests/browser/pane-scheme.test.tsx`.
- T7 (slow and failed tests of 2026-11-29, list in `~/work/tmp/2026-11-26-tests-under-load/slow-2026-11-29.md`): `tests/browser/viewer-canvas.test.tsx`, `tests/paseo-adapter.test.ts`, `tests/live-screens-run.test.ts`, `tests/map-screens.test.ts`, `tests/support/fake-easel-cli.ts`.
- T10 risk rows (server): `tests/mcp-queue.test.ts`, `tests/mcp-http.test.ts`, `tests/mcp.test.ts`, `tests/frames-ready.test.ts`, `tests/cli-queue.test.ts`, `tests/ship-preflight.test.ts`.
- T10 risk rows: `tests/browser/viewer-cases.test.tsx` (the slack of decision 4; cases ship 2 agreed 2026-11-29: keep its 25 tests and titles, send the sha).
- T10: `tests/support/slack-reporter.ts` (new), `tests/support/slack-hooks.setup.ts` (new), `tests/slack-reporter.test.ts` (new), `vite.config.ts` (the setupFiles arrays of the server and browser projects only). T11: `tests/waits-static.test.ts` (new). T14: `src/speed/*`, `tests/speed.test.ts`, `SPEC-speed.md`, and the label lines of the time assertions in `tests/arrange.test.ts`, `tests/kit-make.test.ts`, `tests/kit-tsx.test.ts`, `tests/frames-app.test.ts`, `tests/kit-store.test.ts`, `tests/pictures.test.ts`. T15: `src/live/run.server.ts`, `src/live/board.server.ts` (`easelAnswer` from `Bun.spawnSync` to an async `Bun.spawn`, and its callers), `src/live/settings.ts` (the bound only), `tests/support/fake-easel-cli.ts`, `tests/fake-easel-cli.test.ts` (new). T13: the test files that own fakes and `tests/support/*` fakes (no app code). T16 (risk rows of the quota runs on 5c9309b): `tests/queue-dispatch.test.ts`, `tests/telemetry-export.test.ts`, `tests/live-screens-run.test.ts`, `tests/cli-starts.test.ts`, `tests/speed-run.test.ts`, `tests/map-screens.test.ts`, `tests/queue-nats.test.ts`, `tests/map-check.test.ts`, `tests/browser/viewer-canvas.test.tsx`, `tests/browser/viewer-gate.test.tsx`, `tests/browser/home.test.tsx`, `tests/browser/viewer-act.test.tsx`, `tests/browser/viewer-signed-in.test.tsx` (time limits and test-side waste only). All: `tests/fixtures/waits/baseline.txt` (lower counts only).
- T9 (fails of the 10 Verify runs on 38ae352): `tests/queue-lease.test.ts`, `tests/queue-dispatch.test.ts`, `tests/frames-app.test.ts`, `tests/speed-run.test.ts`, `tests/browser/viewer-request.test.tsx`.
- T8 (clock waits, scan of 2026-11-29): `tests/cli-cmd.test.ts`, `tests/images.test.ts`, `tests/main-host.test.ts`, `tests/queue-starts.test.ts`, `tests/upload.test.ts`, `tests/paseo-adapter.test.ts`, `tests/support/nats.ts`, `tests/support/paseo-adapter.ts`, `tests/browser/viewer-drop.test.tsx`.
- Not mine: (fast open T1 has it; I change "key names" after T1 ships),
  `tests/frames-app.test.ts` (dark look B).

## Plan

- [x] T0: the load harness, outside the repo: `~/work/tmp/2026-11-26-tests-under-load/batch.sh`. It
      starts 26 busy loops in the job slot on vibea2, waits 60 s, then runs each test of a list 10
      times, each in a new process, and prints the load and the count of passes. Probe: vibea2 has
      8 cores and a load of 21 to 25 from other jobs before the loops; 36 tasks run with the loops.
- [x] T1: the baseline on 5e49e37: each test of Evidence, alone (`-t`), passed 10 of 10 runs at a load
      of 20 to 50. So each fails only beside the full suite. A full `check:plain` on vibea2 (load about
      30 from other jobs) failed `share-password` (argon2id cost, 5 s), `viewer-kit` kit-control-fold,
      and `viewer-cases` decision 4 (a poll of 5 s). T3 uses full-suite runs.
- [ ] T2 (#15): the verdict against the base uses a statistic that is stable, not `max`. Prior
      art: Chromium Pinpoint and Mozilla Perfherder compare the samples of two sides with a
      statistical test (Mann-Whitney U, t-test), and never with the maximum. Check: `tests/speed.test.ts`;
      two gate runs of one tree against itself give `inTime` for each step.
- [ ] T3: the cause on vibea is the disk: a server boot on a new SQLite file makes 30 to 71 commits,
      each with an fsync (`synchronous = FULL`), 128 to 700 ms each at load 16 to 28: a boot takes 4 to
      23 s. On vibea2 the cause is CPU (a test of 1 core-second takes 8 to 12 s at load 90). Fixed:
      share "1000 newest" (`:memory:`, 24 s to 0.1-2.6 s), shutdown "Reconnecting" (its file in
      `/dev/shm`, as 9f5c651 did, vibea 4-30 s to 0.7 s). Next: each test that boots a file database.
      Each test of Evidence that fails in T1: find the cause and fix it, one worker for each cause.
- [ ] T4: T4b (11 server files) to 30 s or less; the restart tests on a file database keep 30 s, because
      the disk of vibea is slow (#17). T4a, T4c open.
      Each test with a timeout above 30 s (body-limits, map-source, build-checks, map-card,
      queue-pages, db-generate, frames, oauth): find the slow step; wait for a signal, not the clock.
- [ ] T10: the slack report: one quiet run gives the wall time of each test and its limit; list each test under 8x.
- [ ] T11: the static wait check, as a test in the suite.
- [ ] T12: the CPU quota harness (outside the repo), 3 full-suite runs under 25%.
- [ ] T13: a forced-order test for each fake with an order of messages.
- [ ] T14: the speed gate checks a fixed budget only at a load below 10, else "inconclusive" (the person, 2026-11-29).
- [ ] T15: `src/live/run.server.ts` makes its CLI calls in parallel; the fake CLI locks its state (the person, 2026-11-29).
- [ ] T5: Verify, then close #10, #15 and #17 with their commits.

## Paused (2026-11-26 05:45 UTC)

The person paused all easel work (hub message: "let's pause all easel work for now so we can 100%
focus on create"). I stopped each worker. No job of this mission runs or waits on offload.

Shipped: 5bf6fe6 (T2, #15), 94a4e3d (T4b), a940938 (T3 share and shutdown).

Dirty and not verified (all mine, nothing shipped). Read each diff again before a ship:

- T3b, stopped mid-run: `vite.config.ts` (setupFiles of the server project),
  `tests/support/tmpfs.setup.ts` (new). Check that `vite.config.ts` has only that hunk.
- T4a round 2, stopped: `tests/binary.test.ts`, `tests/build-binary.test.ts`,
  `tests/build-checks.test.ts`, `tests/db-generate.test.ts`, `tests/kit-binary.test.ts`,
  `tests/live-screens-run.test.ts`, `tests/map-screens.test.ts`, `tests/speed-run.test.ts`. Round 1
  passed 3 of 3 under load. Round 2 (small tags in speed-run, shorter waits) was not finished.
- T4c, stopped: `tests/frames-app.test.ts`, `tests/kit-store.test.ts`, `tests/pictures.test.ts`.
- T3c1, stopped: `tests/cli-cmd.test.ts`, `tests/install.test.ts`, `tests/share-cli.test.ts`.
- T3c2, stopped: `tests/drizzle.test.ts`, `tests/map-check.test.ts`, `tests/share-name.test.ts`,
  `tests/share-password.test.ts`.

To resume:

1. Each lead lists its dirty files first (AGENTS.md, "Trunk"). Restart one worker at a time.
2. The new offload rules apply: easel is class "low". Use one batch at a time, fewer loops (the
   harness `batch2.sh` holds the load in [25, 32] itself), and a short `--timeout` for short checks.
3. Open: the 140 tests over 2.5 s at load 30 (`~/work/tmp/2026-11-26-tests-under-load/risk.ts`);
   viewer-cases decision 4 waits for the T3 of cases ship 2; an absolute speed budget under load
   (open 200 frames, 2444 ms at load 30) is a question for the person.
