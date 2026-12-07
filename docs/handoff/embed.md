# Handoff: embed

Written 2026-12-04 by paseo 4a38a3a. Repo: `~/dev/easel`. Mission page: `tasks/embed.md` (accepted
2026-12-04). Spec: `SPEC-embed.md`. Leads so far: 4a38a3a. Do not resume them.

## Goal

easel lives in the design part of a Tinker app repo (the person, 2026-12-04): a copy of the frontend,
an easel Vite plugin, a governance capsule, answers made from the contracts in layers, and snapshots
(snapdom) pushed to the main easel.

## Done

- The spike: `~/work/tmp/2026-12-03-embed-spike/NOTES.md`.
- Research: `~/work/tmp/2026-12-04-embed-tinker-research/REPORT.md` (prior art, Tinker 0.37, easel today).
- POC P1 to P6 pass: `~/work/tmp/2026-12-04-embed-poc/NOTES.md`. The POC code is in
  `~/work/tmp/2026-12-04-embed-poc/create/apps/app/design/` (easel/copy.ts, ids.ts, vite-plugin.ts,
  runtime.ts, answer.ts, patch.ts, check.ts).
- The top of `tasks/embed.md` and `SPEC-embed.md`.
- T1 `easel copy` and `easel patch`: `src/cli/design.ts`, live in 4104d7e and 00783c7.
- T2 `easel ids`, the view stamp, the stage capsule in the entry, `/rpc` closed: `src/embed/`
  (`walk.server.ts` operations, `vite.server.ts` the Vite plugin, `stage.ts` the capsule).
- T3d, the gaps that create-design found: f4678bf, 0d84073, 6c96fed. A variant is `{ from?, set }` or
  `{ fault: { kind, payload? } }`. A case has `route`, `answers`, `strict?` and `at?`. A fixture has
  `api` (contracts) or `cells` (the object of `remoteData`). The wire pushes the ask on a keyed watch and
  answers `<key>.ask`.
- T5 the canvas: ac00746, 480a629 (the page at `/easel`, a frame for each width of `Case.widths`),
  5762a0d (`Case.act`: clicks after start, `on: "wide" | "phone"`, the phone is under 768 px), T5d (an
  edit in the copy shows in 0.8 to 1.2 s, no reload). T3f f07d9e2: `Case.presets` gives client cells.
- T6 ca94042, 8b1558d, e289a0f: `easel annotations check` (moved, gone; a `tinker.json` stage through
  the bin `easel-annotations`), an outline on each annotated element, the notes on the canvas, a bar
  for the members that a strict case does not name.
- T7 c7869b4: `scripts/embed-pack.sh <dir>` makes the `.tgz`; the plugin and the CLI are bundled with
  their own core; the client files use the app's core (a peer).
- T8 e8eaedb: `scripts/embed-check.sh`; `easel ids` also names elements of components from packages.
- T5c 4715f86: `easel tokens check <file.html>... [--baseline]` judges a snapshot with a kit from the app
  (look = the `--` tokens of its `<style>`, css = that text). `design/.easel/look-baseline.json` keeps
  the old finding keys (`<rule> <what>`), so a frame shows only new ones. On create projects-01: 69 keys,
  0 new, and 1 for a raw color (`~/work/tmp/2026-12-04-embed-t5/tokens-check.txt`).

- T9 31cb29f, 3ffd53c, 4273715: each frame of a case saves its snapshot (a DOM copy, own CSS and dev assets
  inline, easel ids, no `data-vite-dev-id`) and the boxes of its ids in `design/.easel/snapshots/`, over the HMR
  channel of Vite (`easel:snapshot`; no `fetch` in the page). `easel push <canvas>` puts each changed one and keeps
  `design/.easel/pushed.json`. `easel next` prints `the element: <id> in <view> (...)`. `scripts/embed-remote.sh`
  proves it on a local `easel serve` (run 6: 37 of 37, 10.5 s, a request comes back by element id).
- T10 8158a9a, 070963b (follow-ups of create-design): a Vite watcher on `design/fixtures`, `design/cases` and
  `design/annotations.json` reloads the canvas and the answers (`designChange`); the mark outline has
  `!important`; a case answer can be a list of rules `{ when, use }` (`layerMatch`, `layerPick`), and the wire
  passes the input of each call or watch. Still open by design: an id on a shared component marks each use; two
  notes on one element share the element id.
- T11 7c31bf2, 9be6320, f817343 (the person, 2026-12-05: "Pick D"): the view of an element comes from the code
  walk; `easel next` prints `reads{...} runs{...}` of that view from `tinker.graph`, empty when the view has no
  line. A frame keeps its case in `window.name`. `scripts/embed-check.sh` takes the design part of create-design
  and the base of its `base.json`; the answers check fails on each fault; the remote check counts a wide
  snapshot for each wide frame. Run 12: each check PASS (`~/work/tmp/2026-12-05-embed-check-run12.log`).

- T12 0712b92: the whole canvas shows (run 16: 10 of 10 PASS, 94 of 94 frames).
- T13 the integration guide `docs/embed-guide.md`, in the package as `README.md`; a cold run by a fresh agent
  passed with no blocker, and its gaps are fixed (`~/work/tmp/2026-12-07-easel-guide-cold-032551/REPORT.md`).
- Done: the person, 2026-12-07: "we should conclude the easel repo". The host at create.vibea.dev/easel is cut.

## In flight

In the ledger: `mission ledger easel/embed --verify`.

## Next steps

1. None. The mission is done. To use easel in an app, follow `docs/embed-guide.md`.

## Waiting on the human

- Nothing.

## Traps

- The `/rpc` socket of create waits on a Vite server and blocks the HMR socket. The plugin must drop
  `earlyRpc` from `index.html` and close `/rpc` upgrades.
- `easel serve` needs `OTEL_SERVICE_NAME` and `PUBLIC_ORIGIN`, or it exits 78 (MissingConfig).
- The look check of easel judges the colors of create: the look must come from the app (T5).
- A keyed cell keeps its member schema only at `cell.keyed.parse` (not public; lagz0ne/tinkered#112).
- The exits rule does not count `.not.toBeNull()` as a read of an answer. Compare the answer.
- `tinker.graph` has no line for a view with no reads and no runs (tinkered#91 A6).
- Tinker 0.36 (create) names the unit of a run event `op`, and 0.37 names it `target`. A cell write in a
  run hook gives WriteInRead: the stage keeps its runs in the resource `stageLog`.
- `event.config.<x>` in a hook is a Presence (`{ present, value }`).
- The client of a keyed board opens its watch again 50 ms after the watch ends. The transport of
  create gives no `left` signal, so `wireWatch` waits on the signal of its run. Before 12-06 it ended
  at once: each studio frame asked each board ~10 times a second, and the full canvas showed the
  "no answer in 15 s" page of the app (`noAnswerMs`, `cmds/browser.tsx`).
- All frames of the canvas are same-origin iframes, so they share one main thread. The canvas starts
  4 frames at a time, and only the frames near the view. A check that opens one frame at a time
  does not see a slow canvas: `embed-check.sh` scrolls the whole canvas and fails on
  `[data-error-page]`.
- A file changed in `node_modules/easel` of a copy needs a restart of Vite and a new browser session
  (the browser keeps the old module in its cache). The plugin itself is the bundle `src/embed/vite.js`
  of `scripts/embed-pack.sh`, and a new file in `src/embed` must go in its list.
- A focus (React `autoFocus`) or a `scrollIntoView` in a frame also scrolls the canvas around it.
  `inert` on the iframe does not stop it. The stage op `holdCanvas` puts the scroll of the canvas back.
- The POC dev server: `bun --bun vp dev --config design/easel.config.ts --configLoader native` in
  `~/work/tmp/2026-12-04-embed-poc/create/apps/app`, port 5199. A plugin change needs a restart.
- `gh run list --commit` needs the full sha. `viewer-overlays.test.tsx` (phone menu) can time out in CI.
- A Vite dev server started from a script: `vp` starts a child; stop the process group (`set -m`,
  `kill -- -<pid>`). The REPL shell and the Bash tool see other process lists; find a port owner
  through the socket inode in `/proc/net/tcp`.
- `agent-browser open` waits for the load event of the frames in view; measure the canvas with the
  first paint (`performance.getEntriesByName("first-contentful-paint")`).
- `tinker/plain`: a helper called by name must be an operation; `tinker/barrel`: no re-export file.
- `bun install` in a copy under `~/work/tmp`: use `--ignore-scripts`.
- Each new operation needs its lines in `tinker.effects`. Run `tinker check --write` on offload and ship
  `tinker.graph` and `tinker.effects` with the code (4104d7e made main red without them).
- An answer with a field `kind` is an exit for `tinker check`. An oxc node has `kind`
  (`const`, `let`, `module`): put it in a wrapper object.
- `createScope()` with no capsules gives the handle at once; its `ready` resolves to nothing.
- On vibea the budget of `cmds/index.html` can measure 237.0 KB (limit 237 KB); vibea2 and CI measure
  236.4 KB.

- A request of a viewer waits for `easel agree <canvas> <n>` of an owner before `easel next` can claim it.
- `work new <slug>` fails when the folder exists: the check scripts add the time to the slug.
- A frame of the POC design that a strict case breaks shows the error page of create: the snapshot shows it too.
- The POC design (`~/work/tmp/2026-12-04-embed-poc`) is old: on the newer create, 30 of 37 frames show the error
  page. Use the design part of create-design, the default of `embed-check.sh`.
- A frame keeps its case in `window.name`. A sign-in redirect drops `?easel-case` from the URL.
- `tinker.graph` counts lines outside the tests. An edit after `tinker graph --write` made main red (9be6320, 5 lines;
  the ship formatted 2 test files, and I edited SPEC-embed.md). Write the graph last, just before the ship.
- Do not edit `scripts/embed-check.sh` while it runs: bash reads the file as it goes.

## Start here

1. Read this file, the mission page and `SPEC-embed.md`.
2. Run `mission ledger easel/embed --verify`. A FAIL or DO line is your first job.
3. Run `git log --oneline -10` and `git status --short`.
4. Run `mission road easel/embed`.
