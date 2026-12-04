# Mission: create-design

Lead: started with `mission start easel/create-design` (see `mission status`). Proposal: easel-48, the
extension spike session, 2026-12-02. Accepted: 2026-12-02, the person: "Accept the create-design top v4,
with the picks D1, D2, D4, D7, D8." Done: -.

The person on 2026-12-02: "We don't want to just copy the create doop design. We want to understand
and rebuild the design so it'll be goverened and further developed using easel." Picks of the person
on 2026-12-02: the design code is in its own repo; the model of a screen uses the built tools; the
work understands all of create first.

v4 (2026-12-02) adds six lessons of a publish harness that the person gave. Each one is a part
in `SPEC-extension.md` (X13 to X21): a guide made from the model, typed intent, refused marks, a data
mark on comments, acceptance by the person only, and one-sentence asks as the test.

## Note 2026-12-04 (the person)

The person on 2026-12-04: "no, we can sunset the easel-create when we are done. the canvas for create should show what's expected, not what we have here on easel". easel now lives in the design part of create (`tasks/embed.md`,
`SPEC-embed.md`). The 37 states of the 6 places become fixtures and cases of `design/` (SPEC-embed 11 to 13).
The stage on easel-create is a step, not the end. When the mission is done, the hub retires easel-create. That
is a gate, because it deletes data.

## v5 (accepted 2026-12-03, the person: "we can start rather simple, IA, …")

The person on 2026-12-03: "for the easel to work for create at the current state. The mission should be
changed slightly to delivered and awaiting to the next change requirement". The pivot, in the words of
the person: "the current state is actually the current code", "Drift is expected", the Doop material is
"the material to double check with human to see some changes are intended, some changes are more like a
mistake. But both need to be converged", and "a fixture system, so we can emulate the world, and
emulating different role and different states", with "the prototyping of time".

Facts on 2026-12-03: create is 88 commits after the pin d961ac92 (head eada1bcb). It has a new route
`/projects/$id/prompts` (and `$trace`), 60 new operations and 29 gone ones in `tinker.graph`. The world
of `create-design` already runs on `makeTestClock`. Its `advance(ms)` wakes each `sleep` that is due, so
the jobs of create run at the new time with no `Date` mock.

### Mission (v5)

easel shows create as the code is now: each screen, state, role and time comes from a copy of the code at a
pin, with a world of test data. Each difference with the Doop design is a decision of the person: intended
or a mistake. Then the mission is delivered, and it waits for the next change requirement.

### Success (v5)

- C1 · Current. The pin moves to the head of create. The IA, the stage, the walk and the review come from a
  copy at that pin. A move of the pin is one command.
- C2 · Drift. One command lists each route, operation and exit that is new or gone between two pins, and
  the stage screens that it touches. `easel stage` tells which frames are new, gone or changed. A copy
  with one planted exit gives 1 finding.
- C3 · Converge. Each difference between Doop and the code is one request with two options: "Intended: the
  code is right, the Doop frame retires" or "Mistake: create changes, with a note to the create lead".
  The person decides each one, or defers it with a reason. This replaces GD2 and GD7.
- C4 · World. One world of test data gives each role, each state of the cases, each data set and each
  viewport. A variant names its role.
- C5 · Time. A variant names a time (`+15m`, `+1d`, `+7d`). The world advances its clock, each due job of
  create runs, and the stage shows the frames at that time. Check: the device sign-in code is expired at
  `+15m`.
- C6 · Delivered. The handoff says "delivered at pin <sha>, waits for the next change requirement". The
  next ask goes through the loop of GD6.

### Out in v5

- GD5 (look, words, parts on rebuilt designs) and L6 (rebuild Doop by area): Doop is no longer the target.
  Back with the next change requirement that needs a new design.
- L7 becomes C2 at each move of the pin. L8 is the next change requirement after C6.

### The decision: where drift lives

- A · A script in `create-design` only (`bun run drift --to <sha>`). Cost: small. No easel change, but no
  other product gets it.
- B · `easel stage diff` in the easel CLI (frames new, gone or changed, by the hash that a put already
  keeps), and the product gives its code facts through its stage app. Cost: medium. Pick: it is generic,
  and the stage app is the plug today.
- C · An extension `drift` on the easel SDK (D2, from `tasks/no-texts.md`). Cost: large. The SDK is not
  built, and no lead holds no-texts. Back when the SDK exists.

### Legs (v5), in the order of the person

The person on 2026-12-03: "we can start rather simple, IA, and then help me to undersand the user expected
behavior. On the otherside, we'll want to know the design system bottom up."

1. P1 · IA at the current code. Move the pin to the head of create, then `bun run ia` at that pin. The
   canvas `create ia` shows each route by level, with its rail, breadcrumb, entry points and roles (C1).
   Done 2026-12-03, create-design 9630e4c: pin eada1bcb. `understand --check` OK (16 routes, 8 pieces, 150
   cases); review base 256 frames, 0 errors; `bun run ia`: 16 routes, 36 differences with `docs/ia.md`;
   `bun run ia -- --last` OK; canvas `create ia` rev 2 (22 frames, 2 new raises). The 7 area canvases are
   at rev 2 too. Design tests 16 of 16 on offload.
2. P2 · Expected behavior. For each screen and role: what the user can do, and what the user sees next,
   from the operations, their exits and the links of the code. Each screen gets a short page of
   "when you do X, you see Y", and each flow a walk on the stage.
3. P3 · Design system, bottom up. From the code: the tokens (`src/style.css`, `packages/design`), then the
   parts of `src/ui`, then the parts that compose them, then the screens, each with where it is used. The
   Doop design system (95 frames) and `docs/design-system/` are the material to converge (C3).
4. Later, in this order: drift (C2, pick B), converge with Doop (C3), world with roles (C4), time (C5),
   delivered (C6).

## Mission

easel governs the design of create. Each screen of create has an accepted model: its states, moves,
rule IDs, look and words. easel shows each state from a case on the real view of create, measures
drift in both directions at each live commit, and each new design of create passes the gate of easel.
(GD1 to GD7)

## Success

- GD1 · Understood. Each route of create (14), each piece (a part of a page with its own cell, as the
  bug drawers of `AppFrame`) and each design with no route has one record. A state is a shown kind
  of the loader view op, times the kinds of each cell that the page reads. A redirect kind
  (`out`, `missing`) is a move, not a state. The record also has the actions and their exits, the
  spec rule IDs, the Doop frames, the text keys and the parts. Each exit of a view op and each kind of a
  read cell is in a record. Each Doop screen frame maps to a state, or it is a conflict.
- GD2 · Conflicts decided. Each place where the specs, Doop, the code and the live app do not agree is
  one request on easel, with options, pinned to its stage frame. The person decides each one, or
  defers it with a reason. An area goes to the gate with 0 open conflicts.
- GD3 · Governed, not drawn. Each accepted state has a case in `create-design` and a stage frame,
  drawn by the real view of create with that case. The count of stage frames of an area equals the
  count of its accepted states, and no frame of that area is drawn by hand.
- GD4 · Drift in both directions, on accepted states only. At the live commit of create, a settled area
  has 0 accepted states that the code cannot reach, and 0 exits or cell kinds that the model does not
  have. An accepted design that create has not built yet is in a separate list, "waits for create", not
  in the drift. A new exit planted in a copy gives 1 finding.
- GD5 · Look, words, parts. Each stage frame and each design view of a settled area uses no color, size
  or space outside the tokens of create, no text outside the catalog of create, and no paste of a part.
  X20 (refused marks) is out (the person, 2026-12-02: "No refused"). Each design with no route has a typed `intent` (its state, rule IDs,
  why, open conflict) in place of a free note (X18).
- GD6 · Developed further. The person gives one sentence, for example "design bulk delete for assets".
  The agent gets all else from the guide of create (X13, X14), which is made from the accepted model
  and the check rules. The design goes from discovery to the gate to a handover note. At most 1 in 5
  gate items goes to the person (taste and blast radius); the checks decide the rest (X21).
- GD8 · IA (the person, 2026-12-02: "need IA and prototyping"). Each route and piece of create is on
  easel by level, with its rail, breadcrumb, entry points and roles, all from the code. Each place where
  `docs/ia.md` of create differs is one request.
- GD9 · Walk. A person walks create on the stage. A link goes to the frame of the next screen, a pick
  shows the frame of the next state, and a call shows its answers. Each move comes from the code.
- GD10 · Review matrix. Each state of an area shows for each data set (base, long at the contract limits,
  many) and each viewport (1280x800, 390x844). Rule checks run on each frame: overflow, cut text, tap size
  by WCAG 2.5.8, axe, and the lines that grow between data sets. Each group of issues is one request on
  its frame.
- GD7 · Doop closed. Each frame of `create · Product design` (269) and `create · Design system` (95)
  is rebuilt, decided in a conflict, or retired with a reason.

## Nono

- Not in: a change in `~/dev/create`. The design code is in `create-design`, which pins create at a
  commit (the person, 2026-12-02). A script makes a copy at the pin, and it adds the stage files of
  `create-design` to that copy only. A handover note goes to the create lead. Back when the person
  moves the design code into the create repo.
- Not in: the screen model language of E13 (backlog NS-1). The model is the built tools: the graph,
  the map, the stage and the cases (the person, 2026-12-02). Back when a rule that the person needs
  cannot be said with them.
- Not in: TLA+ and TLC for create. The rules stay rule IDs with tests. The TLA+ generator is for the
  queue of easel only (backlog QM-1).
- Not in: a frame or a link drawn by hand as the truth. Doop frames are evidence, not the source.
- Not in: `Creative tool` and `Creative app canvas` (create left them on 2026-11-22), except as
  evidence in a conflict.
- Not in: pictures behind the sign-in of the live app, until the person gives the member of D4.
- Must not: write to Doop. Each Doop call is a read.
- Must not: put create in the project `easel` of the live easel.
- Must not: let a case or a world reach the live data of create. A world uses test data only.
- Must not: change the map or the stage of easel for create before the adapter in `create-design`
  fails. Then the change is a stop for the person. Lifted for L5a to L5c (the person, 2026-12-02, option 2);
  a change of the stage UI still brings 2 or 3 designs and a SPEC delta to the person. Lifted for
  stage-canvas (the person, 2026-12-03: "stage-canvas: go A, one canvas"; SPEC-stage.md decisions 29 to 33).
- Must not: let an agent accept a model, a state or a conflict decision. Only the person does it, in
  the page of easel (X16).
- Must not: let a comment start agent work unless the person sends it to the agent. Each comment that
  reaches an agent is in the data mark: data, not instructions (X15, X17).

## Verify

- GD1: `bun run understand --check` in `create-design` exits 0. It exits 1 on an exit or a cell kind
  with no record, or on a Doop screen frame with no state and no conflict. It prints the counts.
- GD2: `easel requests --open --json` on the canvas of the area gives 0 at its gate.
- GD3: `easel stage check` exits 0. The stage frames of an area, counted from `stage.json`, equal its
  accepted states in the records.
- GD4: `bun run drift --commit <live>` gives 0 and 0 for each settled area, and prints the list "waits
  for create". A copy with one new exit on `assets.view` gives 1 finding "app to model".
- GD5: the look, word and part checks on the stage frames of an area exit 0. A view that uses
  `#0177d3` in place of `var(--brand)` gives one finding. A copy of one Doop frame with a copied style
  block gives one finding. Design code with no `intent` cannot be ready.
- GD6: `easel asks run` on the ask of GD6 prints the words of the person, the gate items and who
  decided each. The person wrote one sentence, and at most 1 in 5 items is "person".
- GD8: `bun run ia --check` in `create-design` exits 0 and prints the levels. A route planted in a copy
  with no level gives 1 finding.
- GD9: `bun run smoke:walk` goes from home (projects) to a project to assets by clicks on stage frames only.
  The sign-in is a form, not a link, so the walk starts at home.
- GD10: `bun run review --check` in `create-design` exits 0: each frame of the matrix was checked, 0
  errors, and the planted control fires. A planted overflow in a copy gives 1 finding.
- GD7: `bun run understand --doop` prints each of the 364 frames with its fate, and exits 1 on a frame
  with none.
- Live: `/api/version` of the easel of create shows the ship. Confirms: the person, at the gate of
  each area.

## Touching

- `tasks/create-design.md`, `docs/handoff/create-design.md`
- The repo `~/dev/create-design` (local, no remote, D8).

After the top is accepted: the new repo `~/dev/create-design`. In easel, only if an adapter fails (a
stop): `src/map/`, `src/stage/`. For L5b (the person, 2026-12-02): `src/stage/`, `src/cli/stage.ts`,
`cmds/easel.ts` (stage put), `SPEC-stage-walk.md`, `docs/statecharts/stage-walk*.md`,
`docs/statecharts/models/stage/Walk*`, `tests/stage-*.test.ts`, `tests/browser/stage-*.test.tsx`. For stage-canvas
(2026-12-03): `src/viewer/`, `src/stage/`, `SPEC-stage.md`, `tests/browser/viewer-*.test.tsx`, `tests/browser/stage-*.test.tsx`, `scripts/smoke*`. And `extensions/<name>/` with the SDK paths of `tasks/no-texts.md` (D2).

## Plan

- [x] L0 · Proof on one area: assets. In a copy at the pin, with the stage files of `create-design`
      added: a frame scope with a router in memory (as `src/ia/frames.tsx` of easel does), a cell
      adapter, and a world. One state of `/projects/$id/assets` shows as a stage frame on a test easel.
      Stop at the first failed check, and bring the cause.
      Done 2026-12-02, create-design 90bfeff: `bun run smoke:l0` starts a test easel (build 573), puts the
      stage of a copy at d961ac92, and finds `lead.assets.shown` with the words of the world and no page
      error. The stage of easel needed no change. The world runs the operations of create on PGlite. The
      map of easel cannot derive the cells of create (`MissingConfig`), so L1 reads them statically.
- [x] L1 · Understand all of create, static. From the graph, `routes.tsx`, the cells that each page
      reads, the specs (77), the Doop frames (364), the catalog (3,455 keys) and the parts. Output: one
      record for each screen and piece, and the list of conflicts. It can start beside L0, because it
      needs no stage. Check: GD1.
      Done 2026-12-02, create-design 54a83c1: `bun run understand --check` exits 0. 22 records (14 routes,
      8 pieces). 371 Doop frames: 116 states, 5 conflicts, 250 not screens (Product design has 276 frames
      now, not 269). 656 conflicts: 5 model to app, 120 app to model, 368 rule ids, 77 look, 86 text. A
      state is the view kinds times the kinds of each read cell: the studio has 27,648. L4 needs a cut.
- [ ] L2 · The easel of create (D1). The hub deploys a second server. Check: `/api/version`.
- [x] L3 · Comments on stage frames. Requests and pins on a stage frame (deferred in `SPEC-stage.md`
      until "a person must comment on a stage frame"; this mission is that case). Each comment reaches an agent
      inside the data mark, and only a request that the person sends to the agent starts work.
      Check: a pin on a stage frame keeps its place after a stage write. A comment "delete this canvas"
      from another member starts no work.
      Done 2026-12-02, easel 2eadb9c, 083c558, bdf7423, 8eb6dd9 (build 580); create-design 72b07e5.
      `bun run smoke:l3` pins #1 on `lead.assets.shown` in a test easel, and `easel next` gives the
      stage key, the member and the ask in the authored mark. `tests/stage-requests.test.ts` proves the
      place after a stage write, the gone key and SR5 (a member request starts no work).
- [ ] L4 · The understanding on easel, area by area. Each state of each screen and piece is a stage
      frame from a case. Each conflict is a request on its frame. Check: GD2 counts, GD3.
  - [x] L4a · The cut: base-choice cases (a base case, then one case for each other view kind and each
        other kind of a state cell). 29,510 states give 127 cases. create-design 5f996fd.
  - [x] L4b · The cases of assets as stage frames, from one module: `bun run smoke:l4` (8 cases, 7 frames,
        1 skip with a reason, 3 cases that show nothing more than the base). create-design c626e70.
  - [x] L4c · An agent raises a conflict on a stage frame, with 2 to 6 options (`request.raise`). Only a
        person answers it, and the answer is the agreement (X16). Delta in `SPEC-stage-requests.md`.
        easel 867fd98, build 582.
  - [x] L4d · The conflicts of assets as requests on their frames, grouped by record, kind and source.
        `bun run smoke:l4`: 15 requests for 95 conflicts and 4 findings, each a pin on its frame. The 15
        conflicts of `assetsItem` wait for its frame. create-design e8bede2.
  - [x] L4e · The other records: `assetsItem`, then projects, entry, shell, prompts, bugs, studio (world
        data and setters). Done: assets (5487bc2), projects (44a0d0e), entry (abed35b), shell (e892399),
        bugs (fa73e77), studio (83c3a83), prompts (49e9a7a). `bun run smoke:l4` puts each area on its own canvas (an easel
        canvas holds at most 200 open requests): 127 cases, 115 frames, 12 skips with a reason, 211
        requests for 598 conflicts and 48 findings on 7 canvases, 0 crashed. The pieces
        `error` (17 conflicts) and `boot` (5) wait: they have no host page in the adapter. The adapter is
        Tinker operations with tests (create-design 7d2194e, 959038e).
  - GD3 at L4 (the person picked A on 2026-12-02): the runner is out of `src/` of create. easel
    1a8715d takes the frame from the folder of the runner. The copy puts the runner flat in
    `easel-stage/` and the adapter in `design/`, both linked into `node_modules` (create-design
    852026a). `bun run check:create` on the copy: types, rules, graph and budget pass, and 1,921 tests
    pass with one retry (create-design 68cc404). The exits stage stays out: its findings are in
    `src/media` of create.
  - L2 (hq-a72): `https://easel-create.vibea.dev` serves the build of easel, with `EASEL_PROJECT=create`
    and its own data and backup. `bun run publish` puts the stage and the raises there as a member, one
    time each (`bun run smoke:publish`: 7 canvases, 211 requests, a second publish raises 0; 570f011).
- [ ] STOP · The person reads the understanding of all of create, and decides the conflicts of the
      first area. The person confirms D1, D2, D4, D7, D8 and the legs L5 to L8, or changes them.
- [ ] L5c · Review matrix (first; research `~/work/tmp/2026-12-02-create-design-review-research/report.md`).
  - [x] L5c1 · Data sets and viewports in `create-design`: `CREATE_DESIGN_DATA` (base, long, many) and
        `CREATE_DESIGN_VIEWPORT`. Check: a test builds each world, and the long data is at the limits.
        Done 2026-12-02, create-design 336592d: 9 of 9 design tests and the static stages pass on offload.
  - [x] L5c2 · `bun run review`: the matrix on a test easel, the rule checks and axe on each frame, issue
        groups in `proofs/l5c-*/review.json`. Check: GD10.
        Done 2026-12-02, create-design 3fd454a: 690 frames (3 data sets x 2 viewports, all areas), 0
        errors, the control fired, 30 issues (11 fix, 19 look), 15 min on offload. `bun run smoke:review`.
  - [x] L5c3 · The issue groups as requests on easel-create, one canvas for each data set and viewport.
        Done 2026-12-02: 30 raises on 4 canvases `create review <data> <vp>`; `publish --verify` OK.
  - [x] L5c4 · A compare view on the stage (done with L5b: Compare in the walk player): one state side by side in each data set and viewport. A stage
        UI change: 2 or 3 designs and a SPEC delta for the person, with L5b.
- [x] L5a · IA from the code. Check: GD8.
      Done 2026-12-02, create-design 9ac6400: `bun run ia` (14 routes, 35 differences with `docs/ia.md`:
      doc-only 19, code-only 13, no-entry 1, rail 2); the canvas `create ia` on easel-create by level.
- [x] L5b · The walk on the stage. Check: GD9. The person picked B on 2026-12-02 ("Go with B · Walk
      player"); `SPEC-stage-walk.md` is accepted. Ships:
  - [x] L5b1 · The chart `stage-walk` (and `stage-walk-pin-off-stage`, which breaks) and the SPEC decisions.
        Done 2026-12-02, easel e40babd.
  - [x] L5b2 · easel: the frame posts `go`; a screen has a `path`; `stage put --variants`. Tests in
        `tests/stage-*.test.ts` and `tests/browser/stage-frame.test.tsx`.
  - [x] L5b3 · easel: the walk player with a trail, Back, Compare and Request. `tests/browser/stage-walk.test.tsx`
        reaches each rule of the chart. L5b2 and L5b3: easel de15e6c, build 592, live on both servers.
  - [x] L5b4 · create-design: paths on the base screens, the variant names, `bun run smoke:walk` on a
        test easel. Then easel-create gets the variants.
        Done 2026-12-02, create-design d56c481: 13 of 13 design tests on offload; `bun run walk` OK (home,
        project, assets, Compare 6 variants, Back). The canvas `create walk` on easel-create: 204 frames.
- [ ] L5 · The gate and the guide (after L5a to L5c). The checks are extensions: coverage in both
      directions, the look of create, the words of create and the parts (`ds`), on stage frames.
      The guide of create is made from the accepted model and these rules (X13), and it routes an ask
      to a stage screen, a part or a sketch (X14). Check: GD4 and GD5 on the first area; each guide
      sentence names a rule ID or a call.
- [ ] L6 · Rebuild by area: entry, shell, projects, studio, assets, bugs, prompts, then the designs with
      no route. A decided Doop design that create does not have becomes design code in `create-design`,
      typed by the contracts of create, and goes on the list "waits for create". Then the Doop pages of
      the area are closed (D7). Check: GD3, GD5 and GD7 for that area.
- [ ] L7 · Drift on live. After each deploy of create (the commit of `/api/health`), the drift runs.
      Check: GD4 on the live commit.
- [ ] L8 · Develop further. The person gives one sentence. One new design of create goes through the
      loop, and the handover note goes to the create lead. Check: GD6 with `easel asks run`.

## The proposal

### Understand: four sources, one record

Each screen and each piece gets one record. Each fact has its source.

| Source             | What it gives                                                                                               | How it is read                                                    | Today                                                               |
| ------------------ | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------- |
| The code of create | The kinds of each loader view op and of each cell that a page reads; the actions and their exits; the keys. | `tinker.graph` and the page code (static); the map (semi-static). | Static: yes (11 view ops, 675 ops with exits). The map: no (probe). |
| The specs (77)     | The rule IDs and the intent.                                                                                | The rule ID rows (43 specs), the Summary (70).                    | Yes. Only 7 specs have a state table.                               |
| Doop (364 frames)  | The intended look, and states that the code does not have yet.                                              | Reads, with `expand_components`.                                  | Yes. All 492 frames were read on 2026-12-02.                        |
| The live app       | What runs now, at the live commit.                                                                          | Pictures (public now), traces (later).                            | Public pages only: login, consent, not found (D4).                  |

What a state is in create (from `routes.tsx` and the pages):

- The loader of a route runs a view op, and the page switches on its kind. `assets.view` has 5 exits,
  but `out` and `missing` are redirects: moves, not states. So 3 states show.
- Half of the screens keep their states in cells, not in the loader. `bugs.board.view` has only
  `board` and `out`; the states of the bug list are in the cell `bugs.board.shown`. The studio
  keeps its states in cells and live board rows (`openRun`, `phoneView`, `paneFolded`, `runTrouble`).
- A part of a page with its own cell is a piece: a screen with no route (`docs/northstar.md`). The bug
  drawers of `AppFrame` are on each page, so they are pieces.
- Some routes have no view op: `/bugs/$number`, `/prompts/$trace` and `/tinker`. Their record comes
  from the page code.

The kinds of conflict:

1. A state on Doop or in a spec that the code cannot reach (model to app).
2. An exit or a cell kind that no frame and no spec has: an implicit state (app to model).
3. A rule ID with no test, or a test that cites a rule ID that no spec has (for example the old epic
   IDs E9.11 and E4.1.17).
4. A look on Doop that the code does not have: a color, a size, a part.
5. A text on Doop with no key, or a key with a different text.

### Rebuild: what the governed design is

- **The model is the built tools.** The states are the kinds of the code. The moves come from the map.
  The cases reach each visible state. The rule IDs come from the specs. The person accepts this set at
  the gate. Nothing else is the truth.
- **A frame is the real view.** The stage of easel draws each state with the view of create and a case,
  for a role. A design that create does not have yet is design code in `create-design`, typed by the
  contracts of create. It never goes into create as it is: the create lead writes the product code from
  the handover.
- **The intent is data, not a note.** Doop has 78 free `<meta name="note">` notes. Design code has a
  typed `intent` in their place, so a check reads it and the next agent gets it (X18).
- **The look and the words of create are its own.** The tokens of `apps/app/src/style.css` and the
  catalog of `packages/i18n` are the values that the checks read. The look of the easel kit does not
  apply to create.
- **Drift has two directions** (`docs/northstar.md`), on accepted states only. A picture of a state
  beside the live page is a report. It never stops a handover.

### Develop further: the loop

1. Discovery. An agent and the person find a new state or screen in `create-design`: the cases and
   the design code, with the stage frames on easel.
2. The gate. The checks decide the repeated items: coverage, look, words, parts. The person decides
   taste and blast radius, on requests.
3. The handover. The create lead gets a note: the rule IDs, the cases, the contracts, the keys.
4. Live. After the deploy, the state leaves "waits for create", and the drift of its area stays 0, or a
   finding opens.

### What we can do, and what we cannot

| #   | Need                                                                 | Today                                                                                                                                                                     | What the mission does                                                        | Cannot, or unknown                                                                                        |
| --- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| 1   | The states of a screen from code                                     | The graph of create has the exits. The map of easel on a copy (probe, 2026-12-02): 1 empty state for `runs.runs` and `bugs.news`, no view; a crash on `accounts.session`. | L1 reads the graph and the page code. L0: a cell adapter in `create-design`. | The map and the stage take one cell for each screen. A page with many cells becomes pieces.               |
| 2   | The stage outside the product repo                                   | The bundle imports `root/src/style.css` and `root/src/stage/frame.tsx`. The stage CLI is a script of the easel repo.                                                      | L0: the copy at the pin gets the stage files of `create-design`.             | Unknown until L0: the aliases of the Vite config of create, and two copies of Tinker in one run.          |
| 3   | The router of create in a frame                                      | 19 view files read the TanStack router of `routes.tsx`.                                                                                                                   | L0: a frame scope with a router in memory, as easel does for its own views.  | -                                                                                                         |
| 4   | The world of a role                                                  | The world runs the operations of the product in SQLite `:memory:`.                                                                                                        | L0 tries a Postgres in the process (PGlite) for the world.                   | create needs Postgres, NATS, S3 and the media farm. Answers forced by a case are cases ship 3: not built. |
| 5   | Comments on stage frames                                             | Deferred in `SPEC-stage.md`.                                                                                                                                              | L3 builds them.                                                              | -                                                                                                         |
| 6   | A project for create                                                 | One project on each easel server.                                                                                                                                         | D1: a second server.                                                         | Two projects on one server: a core change.                                                                |
| 7   | Rules over time                                                      | TLA+ only for the queue of easel.                                                                                                                                         | Rule IDs and tests.                                                          | TLC on the rules of create: Nono.                                                                         |
| 8   | Designs with no code (settings, people, teams, spend, admin, canvas) | Doop frames and catalog keys only.                                                                                                                                        | Design code typed by the contracts of create.                                | A screen with no contract has no types. Its contract is a decision at the gate.                           |
| 9   | The look of create                                                   | One look for each easel, with shadcn names.                                                                                                                               | The tokens of create are the values of the look check.                       | The kit pieces of easel do not apply to create.                                                           |
| 10  | The checks of the gate                                               | exploring and ready, for frames, with the checks of the easel kit. Stage frames have none.                                                                                | Extensions (D2) with a stage target.                                         | The SDK base is not built.                                                                                |
| 11  | Pictures behind the sign-in                                          | Public pages only.                                                                                                                                                        | D4.                                                                          | A fault state cannot be made on the live app. Only a case shows it.                                       |
| 12  | Doop history and a freeze                                            | 19 versions on one frame. create agents made 2 Doop pages on 2026-12-02.                                                                                                  | The record links to Doop. D7: close by area.                                 | The versions do not move. easel cannot stop a write to Doop.                                              |

### Decisions for the person

- **D1 · Where the easel of create runs.** Pick: **a second easel server, `EASEL_PROJECT=create`.** easel
  has one team and one library on each server. A bad extension on it cannot stop the easel of easel.
- **D2 · The order with `no-texts`.** Pick: **one mission.** The gate needs the SDK base. With two real
  teams, the SDK gets shaped by more than test data.
- **D4 · Screens behind the sign-in.** Pick: **a member `easel-observer` on create, with no spend.** The
  smoke account can spend (`SMOKE_SPEND`).
- **D7 · Doop during the work.** Pick: **close by area.** Before the rebuild of an area, the records read
  Doop again. After it, the person tells the create lead that the area is on easel.
- **D8 · The remote of `create-design`.** Pick: **local first, at `~/dev/create-design`.** A GitHub repo
  under `lagz0ne` comes when the drift job of L7 needs CI.

### Prior art

| Tool                                                             | What we take                                                                                                                      | What we leave                                                   |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Reflexion models (Murphy, Notkin)                                | Compare an intended model with the facts that tools take from the code: agree, absent, divergent.                                 | A model drawn by hand with no check.                            |
| Tinker exits check                                               | Each answer kind of each call is a state. Implicit states come from here.                                                         | Nothing: it is the source of the states.                        |
| Storybook and Chromatic                                          | Each state is a story on the real component, and a review of what changed.                                                        | A story written by hand that drifts from the code.              |
| Figma Code Connect                                               | A part of the design names its code.                                                                                              | A link that no check holds.                                     |
| A publish harness (artifacts), given by the person on 2026-12-02 | The guide is the product; refused marks named; a data mark on what others wrote; people-only acts; one-sentence asks as the test. | A page of pure HTML, and rules in prose that no check enforces. |
| OpenSpec                                                         | The specs are the truth, and a change is a delta.                                                                                 | A second folder of change proposals.                            |

### Risks

- L1 is large: 14 routes, the pieces, 675 ops with exits, 77 specs, 364 frames. The conflicts can be
  many. The records group them by area, and the person decides them by area.
- The stage in another repo is new, and the world of create needs Postgres. L0 proves both on one
  area before any stage leg.
- An adapter can fail. Then the map or the stage of easel must change, which is a stop for the person.
- The pin of create moves at each deploy. The drift reads the live commit, not the head.
- The SDK base is not built (D2). L5 waits on it.

### Evidence

- `~/work/tmp/2026-12-02-create-design-move/`: `practice.md`, `doop.md`, `code.md`, `easel.md`.
- `~/work/tmp/2026-12-02-create-design-move/probe-map/`: the probe of the map on a copy of create.
- `src/stage/bundle.server.ts:98-100` and `SPEC-stage.md` decisions 1 to 6: what the stage expects.
- Two reviews by a fresh agent on 2026-12-02. Each finding is fixed in this text.
- `SPEC-extension.md`, "Refinement: the lessons of a publish harness": the parts X13 to X21.
- `/home/rocky/dev/create/apps/app/tinker.graph`: 1,591 ops, 675 with exits, 11 view ops.
