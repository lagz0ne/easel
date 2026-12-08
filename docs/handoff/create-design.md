# Handoff: create-design

Written 2026-12-02 by lead 51fa4bc. Updated 2026-12-08 by lead 3f1e059 at retire. Repo: `~/dev/easel` and `~/dev/create-design` (local git, no remote, D8).
Mission page: `tasks/create-design.md` (top v4, accepted 2026-12-02 with D1, D2, D4, D7, D8). Leads so far:
easel-48 (proposal), 51fa4bc, 3f1e059. Do not resume them.

## Goal

easel governs the design of create: an accepted model of each screen, stage frames from cases on the
real views of create, drift in both directions at each live commit, and a gate for new designs.

## Done

- L0 (create-design 90bfeff): `bun run smoke:l0` shows `lead.assets.shown` on a test easel, from a copy
  of create at d961ac92 with the stage runner of easel (ca863e3, 21 files) and `app/` added. No easel change.
- L1 (create-design 54a83c1): `bun run understand --check` OK. `records/README.md` is the readable report:
  22 records, 371 Doop fates, 656 conflicts by kind.
- L3 (easel 2eadb9c, 083c558, bdf7423, 8eb6dd9; build 580; create-design 72b07e5): requests and pins on
  stage frames (`SPEC-stage-requests.md`, model `stage-pin`). `bun run smoke:l3` proves it on a test easel.
- L4a cut (create-design 5f996fd): base-choice cases, 29,510 states give 127 cases.
- L4b, L4d (create-design c626e70, e8bede2): cases as stage frames from one module; each conflict group is a
  raised request with options on its frame (`scripts/understand/raises.ts`).
- L4c (easel 867fd98, build 582): `request.raise`; only an owner answers or closes a raised request.
- L4e (create-design abed35b..49e9a7a): all areas. `bun run smoke:l4` walks each stage page
  (`-- --area <area>` walks one). The pieces `error` and `boot` have no host page, so their 22
  conflicts wait for a frame. The adapter is Tinker operations with tests (7d2194e, 959038e):
  `app/tests/design/design.test.ts` and `app/tests/browser/design-stage.test.tsx`.
- GD3 pick A (easel 1a8715d; create-design 852026a, 68cc404): the runner (`easel-stage/`) and the
  adapter (`app/design/`) are out of `src/` of create, linked as `@easel/stage` and
  `@create-design/adapter` by `app/design/link.sh`. `bun run check:create` passes on the copy.
- L2 (hq-a72): `https://easel-create.vibea.dev`, one host unit beside easel on the same release, project
  create, data `~/data/easel-create`, daily backup, no paseo bridge. EASEL_AUTH=single: one owner.
- Publish (create-design 9748e34, 570f011): `bun run publish` puts each area and its raises on the server
  as a member, one time each. `bun run publish -- --verify` checks it. `bun run smoke:publish` proves it.

## In flight

`mission ledger easel/create-design --verify`. The understanding is on easel-create (7 canvases
`create <area>`, 211 requests; `bun run publish -- --verify` OK). The member token is in
`~/.config/easel-create-agent/user.json` (hq-yxz). The owner login of the person is in
`~/.config/secrets/easel-create-owner`: agents never use it. The STOP waits on the person.

## Next steps

1. After a change of the design: `bun run smoke:l4`, then `bun run publish`, then `bun run publish -- --verify`.
   A publish adds only the raises that are not there yet.
2. To add a record: add it to `stageRecords` (`app/design/case-screens.ts`), its calls to
   `recordCalls` (`app.server.ts`), world data in `world.server.ts` (pin each id in `people.ts`), and a
   setter in `case-cells.ts`. A cell that a loader resets goes in `caseLate`.

## Waiting on the human

- Retired 2026-12-08 on the word of the person ("Retire"). The leg p2 is parked as next: where the easel
  package lives in create. Pick A: the tgz of embed-pack.sh in `apps/app/design/vendor`, a `file:`
  dependency, because it needs no publish. B: GitHub Packages.
- web_search for createe (2026-12-05): the person said yes. The spec with 7 guardrails went to
  create/media-tools (fec924a); create owns it. The research is in
  `~/work/tmp/2026-12-05-websearch-research/NOTES.md`. Not sent: the addendum (spotlighting, a taint rule
  in code for `link_import`, a domain filter in our code, a gym injection case). Pick: send it.
- YouTube download in create: the app side is on main; the farm worker request hq-fnz waits at the hub.

- Direction (2026-12-04): the person: "no, we can sunset the easel-create when we are done. the canvas for create should show what's expected, not what we have here on easel". easel lives in the design part of create (easel/embed,
  `SPEC-embed.md`). Now: the 37 states of `app/design/fake/*-states.ts` as fixtures and cases (embed T3c
  b762843, T4 `easel fixture` 5173082) on a copy of create. Case.strict, Case.at and fault variants come in embed
  T3d; Case.widths and Case.act in T5. No change in `~/dev/create` until the create leads agree. The leg
  stage-canvas is cut. The leg sunset waits for the go of the person.
- State 2026-12-04 13:16: the copy `~/work/tmp/2026-12-04-create-design-fixtures` holds the 37 cases and 12
  fixtures in `create/apps/app/design`, on the packed easel 070963b (`pkg/easel-0.0.0-070963b.tgz`, no path hacks).
  `bash check.sh` exits 0 (64 answers, 0 bad; compare with the old fakes: 137 differences, each in `pending.md`).
  tsc and `easel annotations check` (53 notes, 1239 element ids) pass. `/easel` shows 94 frames (`shots/`,
  `sheets/`). Start: `./node_modules/.bin/vp dev --config design/vite.config.ts` in `create/apps/app`. All 5 gaps are
  closed; gap 5 (answers by input, SPEC-embed rule 12) passed a probe case. Open: the leg p2 ask (where the easel
  package lives in create, pick A: vendor the tgz), then a create lead lands the design part.
- stage-canvas (now, 2026-12-03): the person picked A, one canvas: "stage-canvas: go A, one canvas". The spec is
  SPEC-stage.md decisions 29 to 33 (easel 68f380a). T5a (9112475) and T5b, T5c (37655be) are live: stage pages are in
  the Pages list with the mark "stage", and the Stage layer is gone. The leg waits for the live check on easel-create by
  the person (no agent can sign in a browser there).
- P2c screen part on fakes (done 2026-12-03, create-design 8495c7a): the person: "fake is not what a bad thing, that's
  the flexbility to express, and those capsules are a guardrail to right fixture (partly)", "just import screen part
  and emulate only whats needed". `app/design/fake/`: RunPage of create, a client scope with only runsApi and
  runsBoard, and a fake server of the same contract capsules with implement from a named state. Tinker refuses a
  missing implement key; `notInState` answers the others with a clear failure. `bun run smoke:fake` (6 of 6).
  Done after (create-design bfbf934): `CREATE_DESIGN_PARTS=studio` gives one stage screen for each state at 1440
  and 390; `bun run smoke:parts` (9 of 9 on a test easel). On easel-create: canvas `create-studio-parts`. The frame
  view runs `keepStorage` first, because the sandbox blocks localStorage. The person picked A (2026-12-03): 10 Studio
  states now (create-design d10c400; a state can click one control after load, `act`); smoke:parts 21 of 21; easel-create
  rev 2. Thư viện: 8 states (create-design e00d9db). Notes (the person picked A): the 5 Studio part sheets of
  design-from-app (Doop -50kayNULB, pulled to notes/doop, `bun run doop:sheets`) beside the live frames, and widths
  1024/899 (ae344f4, rev 5). A stage put over 16 MiB fails until easel/embed ships the module PUT: publish one page at
  a time. Dự án (9fa7b9e), Prompts, Bugs and Đăng nhập (1e64006) followed: 6 places, rev 7 of `create-studio-parts`,
  `bun run smoke:parts` 107 steps. Each place has its own frame module file (`frame-<place>.tsx`, ffc09d3), so a change
  of one place does not change the modules of the others. To publish: put each page to the canvas
  `create-parts-staging` with `--allow-drop` and `CREATE_DESIGN_PARTS_PAGE=<key>` (`studio:notes` before `studio`),
  then one full put of `create-studio-parts` (it sends 0 modules). Next: P3, or notes for other places when
  design-from-app makes their part sheets.
- P2b frame world (done 2026-12-03, create-design 9e4852d): the person wants the code of create synced into easel,
  with the scope and the arrangement under our control, as m: create/design-from-app does in
  `apps/app/tests/specimens`. `app/design/frame-world.tsx` runs all of create in one browser page: the real
  operations on PGlite, seeded by the real operations, with the real client. `?as=`, `?at=`, `?data=` and
  `window.world.advance` control it. `bun run smoke:frame` (6 of 6, start 5.3 s). PARKED by the person: the server
  of create in a frame, and stubs and shims in the easel bundle, make easel complex and limit the platform. P2 waits
  for the pick: A frames as the specimens (client capsules and a fake server from the contracts), B arrangement only,
  C a URL to the Bun world host.
- P2a live world (done 2026-12-03, create-design 1ea3b78): `bun run live` starts the server capsules and the
  client of create on the test world of the stage (pglite, fake github, seeded people), with a test clock. The
  page gets the world time and a world bar (+1 h ... +30 days). `bun run smoke:live` (12 s) proves roles, a real
  operation and the clock; `-- --last` reads the verdict. The client is in
  `~/work/tmp/2026-12-02-create-design-copy/live-client` (`bun run live -- --build` makes it on offload). P2 waits
  for the pick of how the person opens the world: A hub URL behind a login (pick), B easel frames, C screenshots.
- P1 (done 2026-12-03, create-design 9630e4c): the pin is create eada1bcb. After an edit of `app/`, run
  `bun run copy` again: the review reads the copy, not the repo. `bun run ia -- --last` checks the IA proof
  against the pin. P2 (expected behavior) waits for the pick of its format.
- v5 (2026-12-03): the person asked for a pivot: the current code is the truth, drift is expected, Doop is
  material to converge (intended or a mistake), a world with roles and time, then delivered. The v5 top is
  in `tasks/create-design.md` ("v5 proposal"). Pick for drift: B (`easel stage diff` and the facts of the
  stage app). The leg `v5` waits; `l5` waits for it.
- STOP: the person signs in (`EASEL_CONFIG_HOME=~/.config/secrets/easel-create-owner easel open --server
https://easel-create.vibea.dev`), reads the 7 canvases, and decides the requests of the first area.
  Pick: entry (10 requests, first in the L6 order). Then D1, D2, D4, D7, D8 and L5 to L8.
- Review matrix (L5c, the person picked option 2 on 2026-12-02): `bun run review` in create-design
  (3fd454a) runs the matrix on offload (`offload --host vibea -- bun scripts/review.ts`, 15 min).
  `bun run smoke:review` reads the last verdict. `bun run publish -- --raises <proof>/raises.json` puts
  the issues on easel-create (30 raises on 4 canvases `create review <data> <vp>`). The person decides
  each one. Research: `~/work/tmp/2026-12-02-create-design-review-research/report.md`.
- IA (L5a): `bun run ia` (create-design 9ac6400) needs a review run with nav facts (`--data base` is
  enough). The canvas `create ia` on easel-create has 35 raises. The person picked B for L5b.
- Walk (L5b, done 2026-12-02): easel e40babd (chart), de15e6c (player, build 592); create-design d56c481.
  `bun run walk` (on offload `--host vibea`) puts projects, studio and assets in 6 variants on a test easel
  and walks home, a project, assets, Compare and Back. `bun run smoke:walk` reads the last verdict. The
  canvas `create walk` on easel-create has the same stage (204 frames): open Stage, then Walk on a frame.
  Each case is its own screen with the state `shown`, so a pick in a create frame tells "off the stage":
  the walk of create follows links only.
- D4 (member `easel-observer` on create) at L4. `SPEC-extension.md` read at the STOP, before L5.

## Traps

- Never change `~/dev/create`. `bun run copy` makes the copy under `~/work/tmp/2026-12-02-create-design-copy/`
  with `bun install --ignore-scripts`.
- The `easel` in `~/.local/bin` is from 2026-11-26 and has no `stage`. The build 592 binary (with
  `raise`, `stage put --variants`) is in `~/work/tmp/2026-12-02-create-design-copy/bin/easel`.
- A stage frame replays recorded replies by call name, in order. A call with no reply waits for ever, so the
  frame shows its loading state. The router entry is the search of the case path.
- better-auth makes a new device code each run: the world pins it in the table `device_code`.
- The map of easel gives `MissingConfig` on most cells of create. Do not change it (Nono); read types instead.
- A mission check that runs over 30 s must look like a behavior check (`smoke`, `bun run test`), or it times out.
- Doop is read only. Product design changes while we work (276 frames on 2026-12-02 08:28, 269 before).
- A `remoteData` watch has the key of the cell as its address (`runs`, not `runs.runs`), with the input
  `{read: "where", part}`. Its rows come from the call `<key>.ask`. `app.server.ts` records both.
- A frame waits 0.3 s, then runs the late setters. The proof polls the snapshot until the frame has content.
- `agent-browser snapshot` does not show the stage pins: wait with `wait --text "#1"`.
- texts-speed is retired (9343cd4, 2026-12-03): `src/words/*` and `tinker.*` are clean at HEAD. Run `tinker check --write`
  in an offload copy before a ship that changes code, and ship the `tinker.graph` lines with it.
- `vp test` on offload can exit 1 with all tests passed (`success: true` in the JSON report). Read the
  JSON report, not the exit code.
- Run create's scans: `offload --pull apps/app/scans.json -- bash -c "cd apps/app && sh design/link.sh &&
bun scripts/embed-client.ts && bun --bun vp test --run --reporter=json --outputFile=scans.json <files>"`
  from the copy root. `offload` copies no `node_modules`: each command runs `design/link.sh` first.
- `offload` keeps only part of the output of a failed run. Read a JSON report (`--pull`), not the log.
- A stale offload base made create's `bugs-mine` browser test fail. `offload --clean` fixed it once.
- Most server operations of create bundle for a browser. Stub the node-only modules (bun, child_process, the pi
  agent, the crypto of GitHub) at build, and shim Bun.CryptoHasher, Buffer and process.env
  (`scripts/frame-spike.ts`, `app/design/frame-shims.ts`). PGlite needs its wasm and data files beside the module.
- The client reads the time with the default Tinker clock (Date.now). In a frame world, give both scopes one test clock.
- A mission check stops at about 90 s. `smoke:gd3` reads the verdict of the last `check:create`.

## Start here

1. Read this file and `tasks/create-design.md`.
2. Run `mission ledger easel/create-design --verify`. A FAIL or DO line is your first job.
3. Run `git log --oneline -10` and `git status --short`, here and in `~/dev/create-design`.
4. Run `cd ~/dev/create-design && bun run understand --check`.
