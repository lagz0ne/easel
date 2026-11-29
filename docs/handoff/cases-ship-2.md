# Handoff: cases-ship-2

Written 2026-11-29 21:45Z by the lead paseo-a6a8457. Repo: `~/dev/easel`. Mission page: `tasks/cases-ship-2.md`.
Leads so far: paseo-a639d46b, paseo-a44befd, paseo-d62004f, paseo-a6a8457. Do not resume them.

## Goal

One click changes a case group between spread and stack. In stack, the section `Cases` picks the case. A request goes on the case on screen (SPEC-cases decisions 6 to 8, X13, X14).

## Done

- The person accepted the top of the mission file, with pick A.
- T0 to T9 and D4 shipped. The last one is T9 ee87d77, live in build 496. CI `gates` is green on d02b4cb, which contains ee87d77.
- Reviewer opus/high on d02b4cb: S1, S2, S3 and S5 are proven. S4 is proven by tests, not live. No Nono item is broken.
- Verify run in a clean clone through offload: 79 of 79 tests pass. `scripts/statecharts.sh --check` is ok.
- Live look 4 on build 496: the stack address shows `empty · 1 of 4`, and the row `empty` is marked. Shot: `~/work/tmp/cases-ship-2-live4/`.

## Waiting on the human

- Leg `confirm`: on the live page `regroup-the-controller`, the person sends a request in the stack view with `many` on the screen. The count of the row `many` must go up by 1. Agents send no request on the live page, because a send writes live data.

## Open, minor (in the report, no work planned)

- The model leaves out 4 rules of the code. The reviewer listed them: the clicked case wins (cases.ts:98), the load order of the first case (switches.ts:186), the clicks out of the group (draft.ts:261), and pickBoard (switches.ts:238). Gap 2 does not show: caseGroups and openPicks read the same sections and frames.
- caseFirstAxes ignores the board fixture. draft.ts:296 is stricter than the model, and safe.
- The dirty `tinker.graph` in the checkout has format 1, and no mission owns it.

## Traps

- Never run `tinker graph --write` on the checkout. Make graph lines in a clean clone.
- In a browser test, `page.elementLocator(host)` on a plain div matches the text of the host. Give the host a test id.
- The ship waits for a load below 10, at most 10 min. Run it again when it prints "load stays at".

## Start here

1. Read this file and the mission page.
2. Run `mission ledger easel/cases-ship-2 --verify`. A FAIL or DO line is your first job.
3. Run `mission road easel/cases-ship-2`. If the person confirmed, close the mission with the report.
