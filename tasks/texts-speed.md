# Mission: texts speed

Lead: easel-fd (paseo fa0e0570, `m: texts speed`). Accepted: 2026-11-26, "Accept the top of tasks/texts-speed.md with TanStack Virtual". Done: not done. Retired 2026-12-03 by the person ("settlte th eno texts, whatever left, clean those up"). The texts feature goes out of easel (`tasks/no-texts.md`, D2 of `tasks/create-design.md`). Its uncommitted work was removed from the checkout; a copy is in `~/work/tmp/2026-12-03-tinkered-037/texts-speed-leftovers.patch`.

## Mission

A person opens the page Texts and finds a text with no wait, with the 2,000 texts of today and
with 10 times more. (The person, 2026-11-26: "The current texts load very slowly".)

## Evidence (2026-11-26, live build, page `/texts`, agent-browser)

- The answer of `texts.uses` is 1.08 MB: 3 team texts, 7 unknown keys, 1,981 own texts, 7,335
  uses. 281 frames, 37 of them image frames.
- A click on "Texts" shows "Frames read" after 4.4 s. The page then has 36,967 elements, 1,992
  table rows and 7,336 links. Each row and each use list is in the page, also when it is closed.
- The server reads and parses all 281 frames again at each open: `easel texts uses` takes 2.8 s,
  and `easel whoami` takes 0.6 to 1.8 s.
- One key in the find box takes 245 ms to paint. "Group by: Canvas" takes 1.1 s.

## Success

- On the live easel, a click on "Texts" shows the first rows in 1 s or less (p50 of 5 runs).
- The page has 150 table rows or less, and 5,000 elements or less, at the top and after a scroll
  to the end. The scroll shows each row, the last row too.
- One key in the find box paints in 50 ms or less. A change of "Show" or "Group by" paints in
  150 ms or less.
- `easel texts uses` takes 300 ms or less more than `easel whoami` when no frame changed
  (p50 of 5 runs). After a `put_frame`, the next answer has the new texts of that frame.
- `easel texts uses --json` gives the same JSON before and after the ship, with no frame change.
- A use list opens and shows each frame with its link, as today.

## Nono

- Not in: pages of the answer on the server, or a smaller answer. Back when the answer passes
  5 MB, or the transfer passes 500 ms.
- Not in: the speed of other pages (home, canvas). The mission "fast open" has the canvas.
- Not in: the browser find (Ctrl+F) on rows out of view. The find box of the page finds them.
  Back when a person asks for it.
- Must not: change the contract of `texts.uses` (the CLI and MCP use it), or a text, a frame
  or the kit.
- Must not: edit `tests/texts-live.test.ts` (mission "tests under load", T4b).

## Verify

- `offload -- bun --bun vp test tests/texts-uses.test.ts` and the browser test
  `tests/browser/texts-page.test.tsx` pass. A new browser test proves the count of rows with
  20,000 texts, and that the last row shows after a scroll.
- `bun run check:plain` prints `tinker check: OK`.
- agent-browser on the live `/texts`: the time to the first rows, the count of rows and
  elements, the time of a key in the find box (the script of Evidence, 5 runs).
- A diff of `easel texts uses --json` before and after the ship is empty.
- A new reviewer subagent that did not build the work.
- Live: `/api/version` shows the ship. Confirms: the person opens `/texts`.

## Paused (2026-11-26 05:44Z, the hub: "pause all easel work")

- Shipped: `dc2ca86` adds `@tanstack/react-virtual` 3.14.28 (no code uses it yet). easel-ac ships
  its @tinkered 0.34.11 bump on top of it.
- T2 is done in the checkout, reviewed, not shipped: `src/words/ops.server.ts`,
  `src/words/read.server.ts`, `tests/texts-uses.test.ts`, and 4 lines of `tinker.graph` (patch
  `~/work/tmp/2026-11-26-texts-speed/t2-graph.patch`; ship it with `-p`). The worker saw
  6 of 6 tests pass and `tinker check: OK` on a HEAD copy. My own run of the test was stopped by
  the pause. To resume: run it again, save `easel texts uses --json` before the ship, ship, then diff.
- T1 was stopped in the middle by the pause. Its dirty files are not reviewed and not checked:
  `src/words/texts.tsx`, `src/words/texts.css`, `src/words/view.ts`,
  `tests/browser/texts-page.test.tsx`. To resume: read the diff, then give it to a new worker to
  finish, or start it again from HEAD.
- Rules of the hub for the resume: tests and checks only through `offload`, one at a time, with a
  short `--timeout` for a short check; tell the workers the same.

## Touching

- `tasks/texts-speed.md`
- `src/words/texts.tsx`, `src/words/texts.css`, `src/words/view.ts`
- `src/words/ops.server.ts`, `src/words/read.server.ts` (a store of the texts of each frame)
- `tests/texts-uses.test.ts`, `tests/browser/texts-page.test.tsx`
- `package.json`, `bun.lock` (one dependency: `@tanstack/react-virtual`, on top of the @tinkered
  0.34.11 bump of easel-ac; agreed 2026-11-26)

## Plan

- [ ] **T1 · The rows in view only.** Render only the rows near the view, with
      `@tanstack/react-virtual` (window scroll, rows of different heights). Compute the lines one
      time for each answer, and the find with `useDeferredValue`. Render a use list only when it
      is open.
  - Verify: the browser test with 20,000 texts: 150 rows or less; the last row after a scroll.
- [ ] **T2 · The texts of a frame are read one time.** Keep the texts of each frame by its id
      and a hash of its document. Read again only a new or changed frame.
  - Verify: `tests/texts-uses.test.ts`: a second call parses no frame; a put changes the answer.
- [ ] **T3 · Live proof.** The Evidence script on the live build, 5 runs; the JSON diff.
