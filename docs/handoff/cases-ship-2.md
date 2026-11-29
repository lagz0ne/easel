# Handoff: cases-ship-2

Written 2026-11-29 10:55Z for the lead paseo-a44befd. Repo: `~/dev/easel`. Mission page: `tasks/cases-ship-2.md`.
Leads so far: paseo-a639d46b, paseo-a44befd. Do not resume them.

## Goal

One click changes a case group between spread and stack. In stack, the section `Cases` picks the case. A request goes on the case on screen (SPEC-cases decisions 6 to 8, X13, X14).

## Done

- The person accepted the top of the mission file, with pick A.
- T0 623571d, T1 f6500e1 and 3002609, T2 5ad6568, T3 aab14a2, T4 78498b4, T4b e49a613, T5 89eb224.
- T0 to T5 are live: 89eb224 is build 476. CI `gates` is green on 89eb224.
- The final reviewer on origin/main: ok. No Nono item is broken. The charts viewer-cases and viewer-cases-packed hold. 65 tests pass.
- Live look 2 on build 476: Stack ok, Controls ok, Cases ok. Shots: `~/work/tmp/cases-ship-2-live2/`.

## In flight

In the ledger: `mission ledger easel/cases-ship-2 --verify`. Take stream `t6` first: its build worker is done, and only a check and a ship stay.

- `t6`: patch `/home/rocky/work/tmp/cases-ship-2-t6.patch` (against 89eb224 or later). It models draft.ts:272 (a canvas click moves an open draft) as AMoveOfThePin. A new cfg `ViewerCasesPinOnTheClickedFrame` breaks in 3 steps. draft.ts does not change.
- `d4`: a build worker opus/high still ran at handoff. It finds the root cause of a decision 4 failure of `tests/browser/viewer-cases.test.tsx` at load 33 to 35. Patch: `/home/rocky/work/tmp/cases-ship-2-d4.patch`. Report: `/home/rocky/work/tmp/cases-ship-2-d4.md`.
- `review`: after T6 and D4, a new reviewer, then the report to the person.

## Next steps

1. T6: start a new review worker opus/high (risk yes) on the T6 patch.
2. T6: add the `docs/statecharts/charts.tsv` row from `tasks/cases-ship-2.md` T6. The build worker could not: the file is not in its paths.
3. T6: ship with `scripts/ship.sh --full -p <patch>` (statecharts). Ship only by the patch: the checkout has dirty model files from the build worker.
4. D4: if neither D4 file exists, start a new build worker opus/high with the same task. Then a review worker, then ship.
5. D4: after the ship, tell the lead of tests-under-load (`mission send easel/tests-under-load`).
6. Start a new reviewer subagent. Then send the report to the person.

## Waiting on the human

- The person must confirm on the live page regroup-the-controller: a live send of a request in the stack view with many on the screen, and the count +1 on the row many. Agents send no request on the live page, because a send writes live data.
- Success 2 (a second browser) has proof only from the browser test and the live shots 2a and 2b. Tell this in the report.
- For the report, minor: caseFirstAxes ignores the board fixture. A case with no fixture under `?fixture=many` draws the first fixture of the source, then many.
- For the report, minor: draft.ts:296 is stricter than the model, and safe.
- For the person: the dirty `tinker.graph` in the checkout is in format 1, and no mission owns it. HEAD has format 3.

## Traps

- Never run `tinker graph --write` on the checkout.
- The ship waits for a load below 10, at most 10 min. Under load from other projects it prints "load stays at". Run it again (ship19 shipped on try 4).
- Never use an agent id from a file.
- Budget used: 2 compactions.

## Start here

1. Read this file and the mission page.
2. Run `mission ledger easel/cases-ship-2 --verify`. A FAIL or DO line is your first job.
3. Run `git log --oneline -10` and `git status --short`.
4. Run `mission road easel/cases-ship-2`, and `ls /home/rocky/work/tmp/cases-ship-2-t6.patch /home/rocky/work/tmp/cases-ship-2-d4.*`.
