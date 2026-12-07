# Mission: embed (easel in the design part of a Tinker app)

Lead: easel embed lead (paseo 4a38a3a, `m: embed`). Accepted: 2026-12-04, the person: "yes, that looks good". Done: 2026-12-07, 0712b92 (run 16: 10 of 10 PASS) and the guide `docs/embed-guide.md` (108b915 and its cold-run fixes); the person, 2026-12-07: "we should conclude the easel repo".

## Mission

A developer of a Tinker app runs easel in the design part of the app repo. easel shows each screen of
a copy of the frontend on a canvas, with answers made from the contracts. Each element has a name, and
an accepted design goes back to `src` as a patch. (The person, 2026-12-04: "easel will LIVE along the
code, on to the design part"; "it just be setup to NOT making mess to production code"; answers "B but
that will be compounded". The way: `~/work/tmp/2026-12-04-embed-poc/NOTES.md`, P1 to P4 pass.)

## Success

- Copy and patch: `easel copy` puts the frontend in `design/` at a base commit. `easel patch` gives
  a patch with no easel ids, and `git apply -3` accepts it on a later `src`. easel never writes to `src`.
- Names: on the 20 frames of create, each visible element gets its view id and its element id.
  Each named element gets its view from the code of the copy, and the cells and ops of that view from
  `tinker.graph`, or none when the view has no line there (the person, 2026-12-05: "Pick D").
- Answers: each contract member that a screen runs or watches gets an answer made from its output
  schema. A fixture adds layers on that base, and layers compound (a base, then named variants,
  then a case). An answer that does not match its contract fails at load with one line and its fix.
  The 20 frames show with no server and no fake server file.
- One look: easel checks a frame of the app against the design tokens of the app, not its own look.
  A frame of the create copy gives 0 look findings (P5 gave 110, from the look of easel).
- Fixture tools: `easel fixture` makes a fixture from a contract, lists the fixtures of a screen, and
  checks them. After a contract change, the check names each fixture that broke.
- Live: an edit in the copy shows on the canvas in less than 3 s, with no reload.
- Annotations: an annotation stays on its element after a layout edit. A rename or a delete gives one
  finding with its fix, from a stage in `tinker.json`.
- Remote: `easel push` sends a snapshot of each changed frame (HTML with inline CSS and the easel ids)
  to a canvas on the main easel. An annotation there comes back through `easel next` with the element id
  and the view. Nothing on the main easel opens a path into the dev machine.
- Package: easel installs in `node_modules`, and its canvas opens at `/easel` in the Vite server of the
  app in less than 5 s.
- The live easel (`easel.vibea.dev`) works as before: the smoke passes.

## Nono

- Not in: an app that does not use Tinker. Back when the person names such an app.
- Not in: a change in the repo create. Back when the create leads agree (`mission send`).
- Not in: answers recorded from a real run. Back when answers from the contracts are not sufficient.
- Not in: a publish to a package registry. Back when create needs easel outside vibea.
- Not in: a live relay from the main easel to the local Vite server (way B). Back when a review needs a
  live, interactive frame on the main easel.
- Not in: easel behind a proxy with another host. Back when a team runs the design part on a remote host.
- Must not: write to `src` of the app. Only a patch that a person accepts goes there.
- Must not: make the sign-in, the origin check or the auth modes of the live easel weaker.
- Must not: change the stage data of a canvas on the live easel.

## Verify

- `offload -- bun --bun vp test` on the new tests: copy and patch, the id walker, the plugin, answers from
  contracts (each layer, a bad answer), fixture tools, annotation findings. `bun run check:plain` prints
  `tinker check: OK`.
- `scripts/embed-check.sh` packs easel, installs it in a copy of create under `~/work/tmp`, and runs each
  success check. Each check prints PASS. An `agent-browser` screenshot of `/easel` shows the 20 frames.
- `ship.sh --full` for each ship: `bun run smoke` passes.
- Live: `/api/version` shows the ship, and the smoke passes. Confirms: the person, with the output of
  `scripts/embed-check.sh`.

## Touching

- none: the mission is done.

## Plan

- [x] T0 spec: `SPEC-embed.md`. The layout of `design/`, the id rules, the layers of a fixture, the CLI.
- [x] T1 copy and patch: `easel copy`, `easel patch` (POC P1). 4104d7e, 00783c7.
- [x] T2 Vite plugin: the id walker, the view stamp, the capsule in the entry, `/rpc` closed (POC P2, P3).
- [x] T3 answers from contracts: a value from each output schema, layers that compound, the check at
      load, runs and watches.
- [x] T4 fixture tools: `easel fixture new|list|check`.
- [x] T3d gaps of create-design: zod/mini base, base checked only when a case names it (f4678bf); a
      fault variant, `Case.strict`, `Case.at` (0d84073); the ask of a keyed board, board fixtures from
      `cells` (6c96fed).
- [x] T5 canvas: the easel UI at `/easel` in the Vite server of the app; a frame for each screen and case.
  - [x] T5a the page (ac00746, 480a629): the plugin serves `/easel`; a frame is an iframe of the route of a case with
        `?easel-case=`, one for each viewport of `Case.widths` (default `1440x900`, `390x844`).
  - [x] T5b `Case.act` (5762a0d): clicks after load, for a wide or a phone viewport (create-design gap 1).
  - [x] T5c one look: the look check of a frame from the design tokens of the app. It is
        `easel tokens check <file.html>... [--baseline]`; `design/.easel/look-baseline.json` keeps the
        old findings, so a frame shows only new ones (create projects-01: 0, and 1 for a raw color).
  - [x] T5d live (0.8 to 1.2 s, no reload; `~/work/tmp/2026-12-04-embed-t5/live-edit.json`): an edit in the copy shows in a frame in less than 3 s (`agent-browser` on the copy of create).
- [x] T3f client cells (f07d9e2): a case sets the value of a client data cell at start (create-design: signed in,
      uploads).
- [x] T6 annotations: ids on the canvas, the stage in `tinker.json`. `easel annotations check` (ca94042)
      gives `easel/annotation-moved` and `easel/annotation-gone` in the line form of a stage; a frame draws an
      outline on each annotated element, the canvas lists the notes (8b1558d); a strict case lists the members
      that it does not name in a bar of the frame. The bin for `stages` comes with the package (T7).
- [x] T7 package and start: easel from `node_modules` in less than 5 s. `scripts/embed-pack.sh <dir>` makes
      the `.tgz` (`easel/vite`, `easel/embed`, `easel`, `easel-annotations`; `@tinkered/core` a peer). On the
      create copy: the canvas paints 1.6 to 2.4 s after the start; the first frame has content at 9 to 11 s.
- [x] T8 `scripts/embed-check.sh` (e8eaedb): a fresh `git clone --shared` of create, the pack, each success check.
      Run 6: each PASS but the graph share of names (82%, the person decides). Run 12: each PASS.
- [x] T9 remote (31cb29f, 3ffd53c, T9c): each frame of a case saves a snapshot (DOM, own CSS and assets inline,
      easel ids) and the boxes of its ids in `design/.easel/snapshots/`; `easel push <canvas>` puts each changed
      one; `easel next` prints the element id and the view under the point of a request.
      `scripts/embed-remote.sh` (run 6): 37 snapshots for 37 frames, 37 put in 10.5 s, a second push puts 0,
      0 links to the dev server, a request of a viewer comes back as its element id and view.
- [x] T10 follow-ups of create-design (8158a9a, 070963b): an added or removed fixture, case or annotations file
      reloads `/easel` with no restart; the mark outline wins over `outline: none`; the notes have unique keys;
      a case answer can be a list of rules `{ when, use }`, so one address answers each input (gap 5, SPEC rule
      12). `tests/embed-gaps.test.ts`, `tests/embed-canvas.test.ts`, `tests/browser/embed-marks.test.tsx`.
- [x] T11 names pick D and the frame case (7c31bf2, 9be6320, f817343): the view of an element comes from the code,
      and `easel next` prints its cells and ops from `tinker.graph`, none when the view has no line (the person,
      2026-12-05: "Pick D"). A frame keeps its case in `window.name` after a full page load (a sign-in redirect).
      `scripts/embed-check.sh` runs on the design part of create-design, and its answers check fails on each fault.
      Run 12 (`~/work/tmp/2026-12-05-embed-check-run12.log`): each check PASS, 37 of 37 frames, 0 faults.
- [x] T12 the whole canvas (0712b92): `wireWatch` waits on the signal of its run; 4 frames load at a time, near the
      view; `holdCanvas` keeps the scroll. Run 16: 10 of 10 PASS, 94 of 94 frames in 49 s, 0 error pages.
- [x] T13 the integration guide `docs/embed-guide.md` (108b915), in the package as `README.md`. A fresh agent
      followed it alone on a clean clone of create: 2 cases on the canvas, fixture check 0 bad, a patch that applies,
      in 25 min, no blocker. Its 12 gaps are fixed in the guide
      (`~/work/tmp/2026-12-07-easel-guide-cold-032551/REPORT.md`).
- [-] Host at create.vibea.dev/easel (plan B): cut, the person 2026-12-07 concludes the easel repo.
