# Mission: stage

Lead: easel-10 (paseo 565c9bb0, `m: stage`). Accepted: 2026-11-30, "Chấp nhận phần đầu với các lựa chọn này" (frames on a layer of their own: "layer"; lead: "this"). Done: 5fbb18c, 2026-12-01 (T0 to T5: b1b4295 and fefd93e, the person clicked Approve on `easel-ia`: "done clicked on Approve"; T6: live build 561).

## Mission

An agent writes the IA of a product as Tinker code in the product repo, and `easel stage put`
shows it on the stage layer of a canvas of the live easel: each page, section and frame comes
from that code and its world, and a second stage write sends only what changed. (New requirement, added in T0. Proof of
the way: POC 2 of 2026-11-30, `~/work/tmp/2026-11-30-stage-e2e`, 5 of 5 checks.)

## Success

- The stage app of easel itself (`src/ia/` and `cmds/stage.ts` in this repo) gives the page `First visit` on the
  stage layer of the canvas `easel-ia`: a section for each screen of `/open` and `/`, and a frame for each
  state that the map finds (J6), for each role of the world. The world is made by the
  operations of easel (users, canvases, requests), not by literal fixtures.
- Each frame draws the real View of its screen with the answers of its state, and a click in a
  frame runs the real operation of the screen (for example, a new email in the sign-in). A click
  that calls an operation shows the decision: each answer of the call, and, after a pick, the
  frame of the state that the code goes to (the person, 2026-11-30).
- `easel stage check` runs `tinker check`, then the rules of the stage. A state with no frame,
  an answer that the state refuses, a key on two frames, and a key of the last stage write that is gone
  each print one line with its fix, and the exit is 1.
- After one change in the world, the next `easel stage put` sends only the changed members and
  no module that the server has. The CLI prints the counts and the bytes. In an open page, only
  the changed frames draw again, with no reload.
- The server refuses a put that drops a key with no `--allow-drop` (`keyGone`), and a put on an
  old rev (`changed`). A put with no change keeps the rev.
- The stage grows with no wait (the person, 2026-11-30: a lazy load rule). A canvas with 1000
  stage frames on 20 pages opens its first page as fast as one with 20. A page reads only its
  own frames, and a frame asks for its answers only in view.
- A deploy of easel keeps the stage version: the page shows the same frames, and the next put
  sends 0 members.

## Nono

- Not in: the controller as stage code (the dock as recipe 1). Back when this mission is live.
- Not in: a live backend for a stage frame (J10): a frame uses the answers of its state. Back
  when a person asks for a frame that talks to a server.
- Not in: `easel stage watch`. Back when a put is too slow for the loop of an agent.
- Not in: a recipe package for other products. Back when a second product uses the stage.
- Not in: requests, pins, the share link and pictures on a stage frame. Back when a person must
  comment on a stage frame (then a stage frame becomes a frame of the canvas).
- Must not: run userland code on the server outside a sandbox (the iframe, or the Chromium of
  the pictures).
- Must not: change the frames, pages, sections, versions or requests of a canvas. The stage
  layer keeps its own data.
- Must not: keep canvas content in git (the person, 2026-11-26).
- Must not: move the map or a check out of easel (the person, 2026-11-30).

## Verify

- `offload -- bun --bun vp test tests/stage*.test.ts tests/cli-stage.test.ts` passes (each
  exit of `stage.heads`, `stage.missing`, `stage.apply`), and `bun run check:plain` prints
  `tinker check: OK`.
- A browser test: two puts, then the load count of each iframe (1 frame drew again, 15 did not).
- `easel stage put easel-ia` on the live easel two times: the CLI lines of each put. A look with
  `agent-browser` at the canvas between the puts, with no reload.
- `easel stage put` with a dropped key, and with `--base` of an old rev: `keyGone`, `changed`.
- A new reviewer subagent that did not build the work gives `proven` for each success check.
- Live: `/api/version` shows the ship. Confirms: the person opens the stage layer of `easel-ia`.

## Touching

- none (the mission is done)

## Plan

- [x] T0 · SPEC-stage.md and the requirement: the contract (Layout, the key rules, the `show`
      operation of a screen), the data (keyed cells, key to frame id, stage version), the three
      rpc calls, the CLI. Glossary terms. Check: the person reads the spec; `check:style`.
- [x] T1 · The server: keyed cells, SQLite, `stage.heads`, `stage.missing`, `stage.apply`
      with `keyGone`, `changed`, `same`. Check: a test reaches each exit; `check:plain`.
- [x] T2 · The CLI: `easel stage check | put`, with the stage check, the map, the world in
      memory, the bundle by hash, and the delta. Check: `tests/cli-stage.test.ts`. Done: 799d503,
      8536303, 9b9f1ca, 4aa3db8 (live build 527).
- [x] T3 · The stage layer: a view of the canvas that draws the stage frames, and takes the
      delta live. Check: the browser test of
      the load counts; `bun run smoke`. Done: 68ad98f (live build 530).
- [x] T4 · The stage app of easel: `First visit`, its world and roles. Check: the live put to
      `easel-ia`, two times, with `agent-browser`. Done: 4755234, d354ebb, a02aa0f, 6b97b6b (live build
      555). W6 live: one world change gave "1 set, 0 dropped, 0 modules, 991 B", and of 9 live frames
      only `owner.home.shown` loaded again.
- [x] T4b · A click shows the decision (SPEC decision 28): the frame stops at a call, the stage
      shows its answers, a pick moves the cell, and the stage marks the frame of the new state.
      Check: the browser test of decision 28; a look with `agent-browser` on `easel-ia`. Done:
      deb4310 (live build 555, gates green). Reverted twice before: 1c3dd58 (start JS over budget),
      35bfa16 (a lazy chunk with a cycle; the page did not boot).
- [x] T5 · Verify and report. Done: the first review found 2 gaps (Approve on home hung; stage
      check ran no tinker check and no key-gone). Fixes b2ffcff and b1b4295 (live build 558). The second
      reviewer gave "verdict: proven" for all 7 checks. The person confirmed on `easel-ia`.
- [x] T6 · Frames near the view load before a scroll (the person, 2026-12-01: "prefetch like in the
      app"): the stage layer asks for the answer and makes the live document of a frame within half a
      window of the view (`viewer.showMargin`), as the canvas does. Check: the browser test of the
      near frame; a look with `agent-browser` on `easel-ia`. Done: 5fbb18c (live build 561). Live, a
      window of 720 px: the 2 frames at 896 px had live documents before a scroll; the frames at
      1246 px and below were cards.
