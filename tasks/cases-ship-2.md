# Mission: cases ship 2

Lead: easel-21 (took over from easel-95 on 2026-11-29; `m: cases ship 2`). Accepted: 2026-11-29, "A" (the reply to: accept the top, and pick A or B). Done: 2026-11-30, the person: "release and accept".

## Resumed (2026-11-29)

The hub paused this mission on 2026-11-26 05:43Z. easel-21 resumed it on 2026-11-29. The person
accepted the top and picked A on 2026-11-29.

## Mission

A person changes a case group between the spread view and the stack view with one click. In the
stack view, the section `Cases` of Controls picks the case, and a request goes on the case on the
screen. (E10.3: X13, X14; SPEC-cases decisions 6 to 8, ship 2.)

## Success

- On the page `regroup-the-controller`, the head of the section `users list · cases` has
  `Spread | Stack`. A click on `Stack` hides the 4 case frames. The source frame shows 2 edges
  behind it and `<case> · <n> of 4`. No frame of the page moves, and the section keeps its box.
- The address then has `cases.02dc75f14fbf=stack`. A second browser that opens it shows the stack
  view. A second browser that is open on the page with no such address stays in the spread view.
- In the stack view, Controls of the source frame has the section `Cases` at the top: 4 rows,
  each with the count of the open requests of its case frame. A click on `many` shows the fixture
  `many`, and the row `many` is marked. A value that no case has marks no row.
- In the stack view with `many` on the screen, a new request on the source frame goes on the case
  frame `many`, at the same point. It shows on `many` in the spread view, and the count of the
  row `many` goes up by 1. With values that are no case, the request goes on the source frame,
  and the form says `These values are not a case. Keep them as a case to comment on that case.`
- The open items of ship 1: `cases.set` with no `base` refuses. A move and a mark (ready,
  exploring) of a case frame refuse with `CaseFrame`. The States menu of a case frame marks
  `Use the board` only when the tab has no pick of its own. A case frame does not show the data
  of its source frame before its own data.

## Nono

- Not in: the answers of calls in a case (ship 3, X15), and `Keep as a case` (ship 4, X16).
  Back when the person starts that ship.
- Not in: a stack view that gives its space back (SPEC-cases, Out of scope). Back when the empty
  box of a stacked group is a problem on a real page.
- Not in: a request that keeps values that are no case. Back when a person asks for it.
- Not in: a fixture only of a cell of the source frame, and the `easel kit check` finding for
  `fixtures` beside a function `View` (ship 1 report). Back when a case meets one of them.
- Must not: change the request record (`frameId`, `version`, `x`, `y`), the places of the
  server (SPEC-arrange rule 11), the matrix (X11), or the board value and the frame value (X6, X7).
- Must not: let the view of one tab change the view of another tab or another person.

## Verify

- The chart `viewer-cases` (the view of each group, the case on the screen, the request form):
  `scripts/statecharts.sh --check` prints that it holds, and a conformance review of the model.
- `offload -- bun --bun vp test tests/cases.test.ts tests/cli-cases.test.ts tests/viewer-cases.test.ts tests/browser/viewer-cases.test.tsx`
  passes. The browser test proves: `Stack` hides the case frames and no box moves; the address
  has `cases.<id>=stack`; a second browser opens it in the stack view; a click on `many`, then a
  request, puts the request on the case frame `many`.
- `bun run check:plain` prints `tinker check: OK`, and `bun run smoke` passes.
- A look with `agent-browser` at the live page `regroup-the-controller`: each success line,
  with a screenshot in `~/work/tmp/`.
- A new reviewer subagent that did not build the work gives `proven` for each success line.
- Live: `/api/version` shows the ship. Confirms: the person, on the page `regroup-the-controller`.

## Choice of the person (A, 2026-11-29)

The stack view shows the source frame. Its values on the screen can be no case (for example, its
own data). SPEC-cases does not say what `Stack` shows then.

- A (pick): `Stack` gives the source frame the values of the first case, as a click on its row
  does. Reason: the stack view always shows a case, so a request in it always goes on a case.
- B: `Stack` keeps the values on the screen, and the head says `not a case · 4 cases`. A request
  goes on the source frame until the person picks a row.

The look is agreed: the mocks `users list · Stack` (c303ce3ce92e) and `users list · Spread`
(1e5d8de2996e), groups 4 and 5 of the page. So no new design is necessary.

## Touching

- `tasks/cases-ship-2.md`, `SPEC-cases.md` (decisions 6 to 8, and the usage line of `easel cases set`)
- `docs/statecharts/models/cases/` (new), `docs/statecharts/charts.tsv` (one row),
  `docs/statecharts/viewer-cases*.md` (generated), `docs/statecharts/README.md` (one row of its Charts table)
- `src/viewer/canvas.tsx` (`SectionNames`, `ControlsPanel`, the hide of case frames; not
  `viewer.frameScheme` or the picture card props of fast open)
- `src/viewer/cases.ts`, `src/viewer/switches.ts` (the address key `cases.<id>`),
  `src/viewer/switch-pick.tsx` (`Use the board` of a case frame), `src/viewer/draft.ts`,
  `src/viewer/request.tsx` (the frame of a new request, and the form text)
- `src/frames/cases.ts`, `src/frames/cases.server.ts`, `src/frames/contract.ts`,
  `src/frames/store.server.ts` (refuse a move), `src/frames/ops.server.ts` (refuse a mark; agree
  with fast open first, its T2 adds a call in `savePut`), `src/cli/cases.ts` (`--base` required),
  `src/cli/pages.ts` (the case `CaseFrame` of `moveText` only), `src/cli/frames.ts` (a case `CaseFrame` of a mark),
  `tests/canvas-delete.test.ts` and `tests/cases-parts.test.ts` (`base` in a call of `cases.set`),
  `src/mcp/tools.ts` (the text of `cases.set` only), `cmds/easel.ts` (the help line of `cases set` only)
- `tests/cases.test.ts`, `tests/cli-cases.test.ts`, `tests/viewer-cases.test.ts`,
  `tests/browser/viewer-cases.test.tsx`
- `src/viewer/settings.ts` (new tags only), `src/viewer/case-group.tsx` (new), `src/viewer/cases-section.tsx` (new), `tests/browser/viewer-settings.test.tsx` (the defaults of the new tags only)
- `tinker.graph` (the lines `viewer.case*`, `cases.*`, `frame.move.do`, `frame.ready.do`, `frame.explore.do`,
  `frames.move*`, `frames.mark*`, `viewer.pickView`, `viewer.searchWithStacks`, `viewer.stacksOf` and the
  case-group view lines only, ship with `-p`)

## Plan

Each task lands green with `scripts/ship.sh`. One worker writes one task, on its paths. A new
constant of the viewer is a tag with its default in `src/viewer/settings.ts`, in the depends of
the unit that reads it (tinker-packages 7f, 82d93ce). A new constant of `src/frames` goes the same
way in `src/frames/settings.ts`, after a message to fast open. Each test or check runs only
through `offload`, one run at a time, with `--timeout` for a short check and a wait of 600 s or
more (the hub, 2026-11-26). Each worker gets this rule.

- [x] **T0 · The model.** Shipped 623571d (model: opus/high, tries: 3; 2 checker passes at high, 14 mutants). A TLA+ model and its chart `viewer-cases`: the view of each group for
      each tab, the case on the screen, and the frame of a new request. Invariants: no box moves;
      a request in the stack view with a case on the screen is on that case frame; one tab does
      not change the view of another.
  - Verify: `scripts/statecharts.sh --check`.
- [ ] **T1 · Ship 1 fixes on the server.** T1a (`CaseFrame` for a move; model: opus/medium, tries: 2,
      checker opus/high ok). Shipped f6500e1. T1b (`base` required) and T1c (a mark) shipped 3002609 (model: opus/medium, tries: 5;
      checker opus/high fix, then ok by the full check:plain on HEAD with the patch). `base` required on `cases.set` and `easel cases set`;
      `CaseFrame` for a move and a mark of a case frame.
  - Verify: `offload -- bun --bun vp test tests/cases.test.ts tests/cli-cases.test.ts`, then
    `check:plain`.
- [x] **T2 · The two views.** Shipped 5ad6568 (model: opus/high, tries: 3; checker opus/high fix, then
      check:plain OK). It also fixed the fake frame of the dark tests (the root cause of the flake). Choice A (Stack gives the values of the first case) moves to T3, with the value click. `Spread | Stack` on the head of a case group; the address key
      `cases.<id>=stack`; the hide of the case frames; the 2 edges and `<case> · <n> of <count>`.
  - Verify: the browser test of the views, then `bun run smoke`.
- [x] **T3 · The section `Cases`.** Shipped aab14a2 (model: opus/medium, tries: 2; checker opus/high fix, then a new checker opus/high ok, 3 mutants). The rows, the counts of open requests, the click that gives
      the frame values, the marked row. Also `Use the board` and the first draw of a case frame.
  - Verify: the browser test of the section, then `check:plain`. The 2 dark tests of
    `tests/browser/viewer-cases.test.tsx` fail under load now (tests under load, 3 of 3 at load
    30 to 43); after T3, tell its lead to run them under load again.
- [x] **T4 · A request in the stack view.** Shipped 78498b4 (model: opus/high, tries: 1; checker opus/high ok, 3 mutants; one red gate from the viewer-kit load flake, now with tests under load). T4b: a browser test of the count +1 after a send, and a test or a narrower block at switches.ts:141,152. The draft goes on the case frame of the case on the
      screen; the form text for values that are no case. The model blocks each change of the view and the
      values while a request textbox is open (`NoTextbox`); `draft.ts` must block them the same way. From the T3 check: under the board theme `dark`, `empty` and `dark-empty` give the same values, so a click on `empty` marks `dark-empty`; the clicked case must win, so that the marked row and the frame of the request agree.
  - Verify: the browser test of the request, then `bun run smoke`.
- [x] **T4b · Tests.** Shipped e49a613: the count +1 after a send; NoTextbox blocks each frame (as the model).
- [x] **T5 · Look fixes from the live look.** Shipped 89eb224 (model: opus/high, tries: 1; 4 ship runs for load): the count on each row (no count for 0, as the mock), the head bar no longer covers the frame chips, Controls no longer covers Spread | Stack.
- [x] **T6 · Model gap.** Shipped 9f7c259. The model has the move of the pin of an open request to the clicked case frame (AMoveOfThePin). The new chart `viewer-cases-pin-on-the-clicked-frame` breaks in 3 steps. draft.ts does not change.
- [x] **D4 · Decision 4 under load.** Shipped 5c4a690. `useTheBoardText` waits until the States menu is open before it reads the item.
- [x] **T7 · A test for S4 in the spread view.** Shipped fde020b. A request sent in the stack view with `many` on the screen shows on the case frame `many` in the spread view, at the same point.
- [x] **T8 · A frame with no values of its own.** Shipped 2c04954. The row Cases marks the first case with the values on the screen.
- [x] **T9 · A stack view from the address.** Shipped ee87d77, live in build 496. With no pick of its own, it shows the first case (choice A), as a click on `Stack` does. The browser test gives each tab a test id, so that its locator does not read the text of the tab.
- [x] **Review and live proof.** Reviewer opus/high on d02b4cb: S1, S2, S3, S5 proven; S4 proven by tests, not live. Verify run: 79 of 79 tests pass, statecharts ok. Live look 4 on build 496: `~/work/tmp/cases-ship-2-live4/`.
- [x] **Confirm by the person.** On the live page, a request sent in the stack view with `many` on the screen, and the count of the row `many` goes up by 1. Confirmed by the person on 2026-11-29: "Confirmed".
- [x] **T10 · The head at a far zoom.** From the person on 2026-11-29: the head of a case group "is not ratio to the frame, it's very big from far and overlapping others. Zoom in, is ok". The head keeps its size on the screen only down to a zoom of 25%; at a farther zoom it gets smaller with the frames. It never goes out of the box of its section.

## Risks

- `src/viewer/canvas.tsx` is large (1045 lines) and fast open may need one hunk in it.
  Mitigation: small named components in `src/viewer/cases.ts` or a new `case-group.tsx`, and
  `ship.sh -p` for each hunk.
- A required `base` breaks a caller with no base. Mitigation: `easel cases ls` gives the
  base, and the refusal line says the fix.
