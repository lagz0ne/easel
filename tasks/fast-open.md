# Mission: fast open

Lead: easel-5c (paseo 531533d8, `m: fast open`). Accepted: 2026-11-26, "Accept the top of tasks/fast-open.md with Store + draw ahead." Done: open again for T12 (the person, 2026-11-30). Ships before T12: bd15442, b4f64ff, 5961be9, 5a1e4ea, a7d03b6, a1bfb1f, 1594be0, 2a905bf, 56ca724, a0a745a, 0b7cb64, 9f43198; 2026-11-30 (live build 536).

## Mission

A person who opens a canvas page in a new browser sees each frame in view in 2 s, also on the
first open after a put or a change of the look. (Q1, S8; SPEC-speed step `open`, cold.)

## Evidence (2026-11-26, VictoriaTraces, service `easel`)

- The open of `/c/product?page=map-sign-in` at 01:54:24Z sent 94 picture requests in 35 s.
  69 of them got a refusal (503, no free draw slot after 5 s), and the tab asked again.
- The server keeps no drawn picture. Each new browser asks for each picture, and Chromium draws it
  again: `pictures.drawPage` took 0.7 to 15.9 s, with 2 draws at once (`drawsAtOnce`).
- The picture address holds the kit version, so a new look makes each picture of each canvas cold.
- The speed gate measures `open` warm ("Measure warm, report cold"), so it did not see this.

## Success

- A new browser profile opens `/c/product?page=map-sign-in` on the live easel. `easel:open`
  comes in 2 s or less, p50 of 5 runs, each run with a new profile.
- On that open, no picture request gets a 503, and each `pictures.route` span of a stored picture
  is 50 ms or less (VictoriaTraces).
- After one `put_frame` of a frame on that page, the next cold open shows its new version in
  2 s or less, with no wait for a draw.
- After a new look version, the first cold open of that page comes in 2 s or less.
- A restart or a deploy of easel keeps each stored picture: the first open after it draws nothing.
- The speed gate measures a cold `open` (new profile, no stored picture is lost) and fails it
  over 2 s.

## Nono

- Not in: a picture at the size of each zoom (SPD-9). Back when the throttled open comes near 2 s.
- Not in: a CDN or a shared cache outside easel. Back when one easel cannot serve its teams.
- Not in: the speed of pan, `change` and `ask`, which the gate holds now. Back when one is over budget.
- Must not: change the pixels of a picture, or the look of a frame.
- Must not: give a picture to a person with no access. A stored picture keeps the check of today
  (key `k`, `gen`, the access of the canvas).
- Must not: take more CPU from the live apps of vibea than the draws of today (2 at once).
- Must not: change a frame, its version, or the record of a request.

## Verify

- `offload -- bun --bun vp test` on the tests of the store and the draw ahead passes, and
  `bun run check:plain` prints `tinker check: OK`.
- `offload -- bun run speed` prints the cold `open` at 20 and 200 frames, at most 2000 ms.
- A cold open with `agent-browser` (new profile, 5 runs) of the live page: the time of
  `easel:open`, and the spans of the open in VictoriaTraces (no 503, route 50 ms or less).
- The same after one put, after one new look version, and after one deploy.
- A new reviewer subagent that did not build the work gives `proven` for each success check.
- Live: `/api/version` shows the ship. Confirms: the person opens the page in a new browser.

## Touching

- `tasks/fast-open.md`
- T12a: files under `~/work/tmp/` only (the phone profile script)
- T12c: `src/viewer/menu-code.tsx` (new: the resource `viewer.menuCode` imports `@base-ui/react/menu`; `MenuShell`), `src/viewer/canvas.tsx` (`ZoomPick`, `useResource(menuCode)` in `CanvasPage`), `src/viewer/panel.tsx` (`ListMenu`), `src/viewer/popover.tsx` (`More`, `MoreMenu`, `CloseItem`), `src/viewer/pages-list.tsx`, `src/viewer/switch-pick.tsx` (the menus only), `vite.config.ts` (the vendor group test only), `tests/browser/viewer-menu-code.test.tsx` (new), `tests/browser/viewer-pages.test.tsx` (wait for the menu after a click), `speed.json` (`startJs` 237), `tinker.graph` and `tinker.effects` (my lines only)
- T13: `src/viewer/first-link.ts` (new), `src/viewer/first.server.ts` (new), `cmds/browser.tsx` (the link of five services, the start of the router), `cmds/server.ts` (the routes, their paths and `firstServer`), `cmds/pages.ts` (`siteHtmlOf`), `src/home/home.tsx` (the row link), `src/routes.tsx` (the root context type), `tinker/components/telemetry/page-load.ts` (the route at load), `tests/first-link.test.ts` (new), `tests/first-page.test.ts` (new), `tests/browser/home.test.tsx` (criterion 4), `tinker.graph` and `tinker.effects` (my lines only)
- T12b: `src/speed/start-js.server.ts` (new), `src/speed/budget.ts` (`startJs`), `src/speed/run.server.ts` (the report line and step), `speed.json` (`startJs`), `tests/speed-start-js.test.ts` (new), `tests/speed-run.test.ts` (the budgets fixture)

Agreed with m: tests under load (easel-e4, 2026-11-26): it does not edit `tests/pictures.test.ts`
before T1 ships; it owns `cmds/speed.ts` and its verdict code until it says it is done, and T6 asks
first. Done on 2026-11-26 (5bf6fe6): T6 starts on top of it. Its note: an absolute budget does not
hold on a busy host (open at 200 frames 2444 ms at load 30), so measure on CI or a quiet host.

Told m: cases ship 2 (easel-95, 2026-11-26): T1b may need one hunk in `src/viewer/canvas.tsx`
(its path); ask it first. `src/frames/ops.server.ts` is shared: its hunk is near `markReady`, my T2
hunk is in `savePut`; each ships its own hunks with `ship.sh -p`.

## Decisions

- D1 (2026-11-26): the stored pictures go in their own SQLite file next to `EASEL_DB`, not in the
  main file. They are a cache that a draw makes again, so a lost file loses no data. The main file
  keeps `synchronous = FULL` and its backups stay small. Prior art: MapProxy and MBTiles keep a
  tile cache in its own SQLite file.
- D2: the store key is canvas, id, version, kit, scale, region, w, h and a draw code version. The
  read checks `live` and `gen` as today, so a deleted frame or an ended link gives 404. A resize
  keeps the version, so w and h are in the key.
- D3 (agreed with easel-d7, the lead of dark look B, 2026-11-26): `theme` (light | dark, default
  light) goes in `pictureKey`, the address and the store key, and `drawPage` draws with that
  color-scheme. T1b does it right after T1, so the key changes one time.
- D4: the draw ahead uses the same slots. It draws only when each slot is free and no person asked
  for a draw for 2 s, and a draw that a person asks for stops it.
- D5 (2026-11-30, from the T2 review): a background draw that gets no picture (a 503: past
  `drawLimitMs`, or a stop by a person) counts as a try. After `drawAheadTries` (2) tries, the
  frame leaves the queue, so one slow frame does not block the queue. A person still gets it on ask.
- D6 (2026-11-30, from the T2 review): the viewer picks the theme for each frame (`themeSwitch`), so
  the draw ahead keeps the asked themes for each frame. A frame with no ask in 24 h takes the last
  theme asked on its canvas. One dark frame does not double the draws of its canvas.
- D7 (2026-11-30): after a new look version, the draw ahead queues only the frames that a person
  asked for in the last 24 h, the newest ask first. A big canvas does not put the frames of the page
  in view behind its other frames, and a frame that nobody views is drawn on its first ask.

## Prior art: the doop fork (lagz0ne/doop)

The team tuned doop in the fork lagz0ne/doop. Doop is AGPL-3.0, so we take only the ideas and the
numbers, from `docs/history.md` and the commit messages (clean room, `docs/canvas-speed.md`).
We did not open its patches or scripts. Easel has the ideas of 0001, 0007, 0008, 0009, 0019, 0033
and 0041 already. These ideas easel does not have:

- 0003: keep the drawn version next to each picture, so a restart does not draw all again.
- 0057: record a picture under the version that the draw read, not the version at its end.
- 0058: a design key (a hash of the html, the width and the height), so a move keeps the picture.
- 0059: draw the smallest level in the background 4 s after the last change, one at a time, after
  2 s with no draw that a person waits for. First look after an edit, new visitor: 5.99 s to 1.61 s.
- 0060: a placeholder under a picture that is late (300 ms), not a white box.
- 0048: no live document before the camera of a page rests the first time.
- 0049: permessage-deflate on the socket. The first message of 459 frames: 5.7 MB to 0.3 MB.
  `@tinkered/bun` does not turn it on today (`dist/index.mjs`, the `websocket` options).

## Baseline (T0, 2026-11-26, build 412)

- A cold open with no DevTools: `easel:open` at 5.3-5.5 s. Load 0.5-0.6 s, the frames data at
  about 0.8 s, the first picture ask at 1.4-1.5 s, the last picture at 5.3-5.5 s (72% of the open).
- Each open drew all 21 pictures again: route p50 1.6-1.9 s, mostly a wait for a slot; drawPage
  p50 0.27-0.34 s. No 503 with one browser at a time.
- With DevTools connected: 8.1-9.1 s. The telemetry observer writes each browser span to the
  console: 4.4 s in one task (lagz0ne/tinker-app#66). The speed gate uses Playwright, so it sees it.
- The socket has no compression; one message holds the HTML of all 21 frames, 520 KB
  (lagz0ne/tinkered#62).
- Evidence: `~/work/tmp/2026-11-26-fast-open-t0/`.
- After a new look (kit 20, 04:57:33Z), with T1 and no T2: the first cold open 6296 ms (22 draws,
  route up to 4.7 s); the next two 1412 and 2266 ms from the store (`~/work/tmp/2026-11-26-fast-open-newlook/`).

## Plan

Rules from the other leads (2026-11-26): each new constant in `src/frames/settings.ts` is a tag
with its default, in the depends of its unit and in the config of `framesServer` (tinker-packages).
Keep the tags of c7b50ee (share link, password, picture limits) and of f52936d (`frameGap`,
`sectionSpace`, `clearance`, `touchSpace`). Agree the theme in
the picture key with the lead of dark look B (eae12f93) before T1.

- [x] T0 Measure: a cold open of the live page with `agent-browser`, 5 runs; the split between
      the client, the socket (the size of the first messages) and the pictures. The baseline for
      each success check.
- [x] T1 Store (0003, 0057), d9fb0cc (live build 420). Live check: cold open p50 1646-1894 ms,
      0 of 189 503, a stored route 1-7 ms, a restart kept the store (`~/work/tmp/2026-11-26-fast-open-t1-verify/`).: a drawn picture goes into a table, keyed by canvas, frame, the
      version that the draw read, gen, kit, scale and region. `pictures.route` answers from it
      before it draws. Paths: `src/frames/pictures.server.ts`, `src/frames/store.server.ts`, tests.
- [x] T1b Theme (D3), 6f3e769: `theme` in the picture address (`src/viewer/picture.tsx`), `pictureKey`, the
      store key and `drawPage`. A dark board shows dark pictures. Read the theme from the resource
      `frameScheme` (`viewer.frameScheme`, `src/viewer/canvas.tsx:217`); null means `light`.
- [x] T2 Draw ahead (0059), bd15442 (live build 511, CI gates green): 4 s after the last put of
      a frame, and after a new look version, a queue draws its smallest level, one at a time, only
      after 2 s with no draw that a person waits for (D4, D5, D6).
- [-] T3 Design key, cut on 2026-11-30: a move keeps the version (`tests/pictures.test.ts:1002`), and the
  store key is version, w and h, so a move keeps the picture. Old text: Design key (0058), if T0 shows that a move or a new name makes a new version: the
  picture stays while the html and the size stay.
- [-] T3b Look key, cut on 2026-11-30 (the lead): `fillAt` also reads the design parts at the kit
  version (`designAt`), so a hash of the kit row alone can give the wrong pixels, and two kit
  versions of equal looks differ in a field still unknown (the test failed). D7 covers a new
  look for the frames in view. The parked diff: `~/work/tmp/2026-11-30-fast-open-t3b-parked.patch`.
  Old text: Look key: the store key holds a hash of what the look gives to a draw (root, css, texts,
  pieces), not the kit version, so a look write with the same values (kit 21 = kit 19 on
  2026-11-26) or a fixtures or runtime change keeps each picture.
- [-] T4 Placeholder, cut on 2026-11-30: the card keeps its background color until its picture
  shows (`src/viewer/picture.css`), so a late picture is not a white box. Old text: Placeholder (0060), if the viewer shows a white box for a late picture.
- [ ] T5 Socket compression (0049): Tinker 0.34.11 has it (#62, on by default); easel-ac bumps
      @tinkered/* (2026-11-26). The bump pins @tinkered/bun at 0.34.10: 0.34.11 has a regression (a 413 on /mcp over 16 MiB
      stalls; easel-ac brings a Tinker issue). T5 waits for a fixed @tinkered/bun.
      Old text:, if T0 shows a large first message: a change in
      `@tinkered/bun`, so an issue to Tinker first (a gate: outside the repo).
- [x] T6 Gate, b4f64ff (CI: cold 20 811 ms, cold 200 1389 ms): the speed run measures a cold `open` (a new browser context for each run, after the
      warm opens) at 20 and 200 frames against the `open` budget (2000 ms, p50). Paths:
      `src/speed/steps.server.ts`, `cmds/speed.ts` (usage), `tests/speed-run.test.ts`,
      `tinker.graph` (lines `speed.*`), `tinker.effects` (lines `speed.*`).
- [x] T7 Console, 3d8d542: our copy `tinker/components/telemetry/observer.ts` writes no browser span to
      the console in production (lagz0ne/tinker-app#66).

- [x] T8 No hold on Opening, 5a1e4ea (build 519; CI open cold 20: 736 to 365 ms) (2026-11-30, from the person: "why the whole page is so slow to load"):
      TanStack Router holds a pending view for `defaultPendingMinMs` 500 ms. A profile of 4 cold opens
      shows the page idle for about 440 ms after `me`, until that timer fires. The routes `/c/$canvas`
      and `/s/$link` get `pendingMinMs: 0`. Check: `tests/browser/canvas-opening.test.tsx` red then
      green; live: cold open of map-sign-in at load below 8, p50 lower than 1538 ms.
- [x] T9 Less work on the main thread, a7d03b6 + a1bfb1f (build 522; telemetry 140 to 33 ms) after `me` (2026-11-30): after T8, the main thread is busy
      322-593 ms from `me` to the first picture request. The profiles rs1-rs5 (build 519) give the
      telemetry `export` 140 ms (124-236): the tab exports each span, about 1000 for each open, most of
      them quick pure steps of `src/viewer/follow.ts`. T9a: the tab leaves out a child span under
      `childSpanMs` (20 ms) that did not fail; it keeps each entry span, each slow span and each failed
      span. Prior art: tail sampling of OpenTelemetry (keep errors and slow spans). T9b (the person,
      2026-11-30: "move our telemetry off the hot path like pino, and use beacon"): the tab only keeps
      each span in the task that ends it, and writes the records in an idle turn
      (`requestIdleCallback`, at most 1 s), as pino writes in a worker. On `visibilitychange` to
      hidden or `pagehide`, it sends the queue at once with a `keepalive` fetch, the mechanism of
      `sendBeacon` (web.dev, Page Lifecycle). Tinker core needs no change: a span costs it about
      0.2 us. T9c, if still needed: build `requestStates` once, run the first tick after the paint.
      Check: `tests/telemetry-child-spans.test.ts` red then green; live: 5 cold opens, the busy time.
- [x] T10 Less JS work before the socket opens (2026-11-30; the person: "Go sure win": only the
      parts that a check shows as a sure gain). The check of the run 7 profiles (NOTES.md "T10 check"):
      T10a, 1594be0 (build 527): `src/home/home.tsx` made 2 `Intl.DateTimeFormat` at module load,
      about 21 ms on each open (node 24: 20.7-22.9 ms cold); now on first use. Cut T10b, the menu of
      `@base-ui/react` in its own chunk: the vendor chunk went from 200 to 159 KB gzip, but the menu
      buttons of the dock showed late, and 6 browser tests in 5 files failed. That is a change of the UI,
      not a sure win. Cut: the split by route (6.5 KB gzip, most of its gain is T10a) and `zod/mini`.
- [x] T11 The page load as a flame chart, 56ca724 + a0a745a + 0b7cb64 (build 536; live traces 266d83ed and 7897a2e5) (2026-11-30; the person: "The first byte seems to be slow", "How about using flamechart", then "Yes"):
      the tab sends one trace `page.load` after `easel:open`, in idle time. Its children: `page.document` (with
      `page.dns`, `page.connect`, `page.tls`, `page.firstByte`, `page.download`), each `page.file`, `page.parse`
      and `page.app`. Grafana draws the trace as a flame chart. Prior art: the OpenTelemetry document-load
      instrumentation. Paths: `tinker/components/telemetry/page-load.ts` (new), `observer.ts` (the load in
      `tabSink`), `tests/telemetry-page-load.test.ts` (new), `tests/browser/telemetry-page-load.test.tsx` (new).
      Check: the tests pass, and VictoriaTraces holds a `page.load` trace of the live easel.

- [ ] T12 Cut the JS before the page is ready, and keep it cut (2026-11-30; the person: "Cut js for longevity,
      caching for later state closer to production"). The phone of the person: `page.parse` 940 ms, first byte
      226-537 ms (trace 52517b8e). The open path loads about 276 KB gzip: react-dom 63, src/viewer 47.6,
      @base-ui + @floating-ui 46, @tinkered/core 32.7, zod 26.6, router 25.
  - T12a Baseline at a phone profile (Lighthouse mobile: CPU 4x slower, slow 4G): `page.parse`, `page.app`,
    the open, on vibea2 at low load. Check: 5 runs, the median of each.
  - T12b A JS budget that fails the gate when the gzip bytes of the open path grow (prior art: size-limit,
    Lighthouse CI budgets). The budget is the size of today; each cut lowers it.
  - T12c Menus on interaction: each menu trigger draws at once as a plain button; the menu code
    (@base-ui, @floating-ui) loads on the first pointer or focus. T10b failed because the triggers showed late.
    The person (2026-11-30): "Those libraries should also be loaded within resource". So the resource
    `viewer.menuCode` holds the dynamic import, and also starts it when the browser is idle.
    Done: 827d0b3, then fixes 94c9c27, 4915566, 5b853f1, 9b81203 (live build 553). The import waits for
    the mark `easel:open`, then idle (at most 10 s with no mark). Start JS 277.4 to 235 KB gzip; `startJs` 237.
    CI gates 46456898889 green. 827d0b3 made the speed gate red (the menu file came before `easel:open`; #37).
  - T12d The next cut by measured cost, then the phone profile again.
  - T13 The first data of the canvas page comes in its HTML, through a link that easel owns. The
    person (2026-12-01): "the intial data should not be coming from websocket"; then "that's not
    actually the remoteData problem but rather how link got implemented"; then "do the B for now".
    The Tinker change (#106, `initial` in remoteData) stays in the worktree `hydrate-106`, not landed.
    - [x] T13a The link `firstLink` (`src/viewer/first-link.ts`): `call` and `watch`, as `ws.client`
          has them. A call whose address and value are in the page data gets that reply once, with no
          socket. A watch of a part whose ask is in the page data gets its first signal at once. All
          other calls go to `ws.client`. Check: `tests/first-link.test.ts`.
    - [x] T13b The route `GET /c/{canvas}` (`src/viewer/first.server.ts`): the page HTML with a
          `<script type="application/json" id="easel-first">` of the first replies: `users.me` and the
          parts of the canvas page, read in a session with the request, through the same guards. A
          refused read is left out. `<` is escaped; `cache-control: no-store`. Check:
          `tests/first-page.test.ts`.
    - T13c Verify: `check:plain`, the speed gate, the smoke, then page.load traces of the live page.
      Done: 28cb350 (live build 563). `tinker check: OK` on a clean copy; ship --full smoke OK; CI gates
      46578976575 green. Live, signed in: 11 replies in the HTML; open 159-342 ms on vibea. The far
      browser of the person (traces 05:14, 06:50, 06:51): see T13d, T13e. A direct open of `/c/<canvas>`
      at 06:51 took 1229 ms, with no socket wait before the open.
      Not in: HTML at the Cloudflare edge (back when easel comes near production, the person); zod/mini (147
      client files import zod; back when the budget needs it).
    - [x] T13d The home page `/` brings `users.me`, `rows` and `codes` in its HTML (route `GET /`,
          `firstPage.home`). `page.load` keeps the path of the load, not the path at the send: the 05:14
          trace said `/c`, but the person opened `/` and then clicked a canvas. Done: f6c938b (live build
          565), CI gates green. Live, signed in: the home HTML gave `users.me` and `rows.ask`; home rows at
          102 ms on vibea. The person at 05:57: home loads 478-985 ms.
    - [x] T13e A canvas row of the home page loads `/c/<canvas>` as a new page (`reloadDocument`), so the
          canvas comes with its data in the HTML. The 06:50 trace: a click from home took 3.3 s over the
          socket (users.me, pages, parts, docs in a row). Done: 94ba959 (live build 566), CI gates green.
          Live: the click gave a new document with 11 replies. Check: `tests/browser/home.test.tsx`
          (criterion 4).
    - [x] T13f The advice for timjobs (the person, 2026-12-01: "apply the same", "no need to remeasure"):
          the router and `ScopeProvider` get the starting scope, not `await app.ready`; the root context is
          `Pick<Scope.Starting, "run">`; `defaultPreload: "intent"`. Already there: the first answer in
          the HTML (T13, T13d), `no-store` HTML (it holds data of one user), `immutable` hashed files, the
          lazy menu code (T12c). Not done: `zod/mini` (cut in T12), the `budget` stage (it needs Tinker
          0.36.10; easel has 0.36.4 and the `startJs` speed budget). Done: 787f5b5 (live build 567), CI
          gates green. Not measured again, as the person said.
    - [x] T13g The canvas HTML brings `frames` and `sections` of each page, the shown page first. The
          person, 2026-12-01: a page switch "changed, but the content took sometime"; the 08:19 trace had
          `frames.ask` of the new page on the socket for 2.2 s. An HTTP fetch of the other pages was
          refused by `tinker/one-wire`, so the data goes in the HTML. Done: 0c1688a (live build 569), CI
          gates green. Live: 11 `frames.ask` in the HTML, 39.4 KB on the wire (was about 20 KB); a switch
          to Live showed its first picture 82 ms after the click on vibea. Check: `tests/first-page.test.ts`.

## Paused (2026-11-26 05:45Z)

The person paused all easel work ("let's pause all easel work for now so we can 100% focus on
create"). Where the mission stopped:

- Live: T1 (d9fb0cc), T7 (3d8d542), T1b (6f3e769). Cold open p50 1646-1894 ms with a stored
  picture; the first open after a new look 6296 ms.
- T2 (draw ahead): its worker was stopped in the middle. Its dirty files (not shipped, not
  reviewed): M cmds/server.ts; M src/frames/ops.server.ts; M src/frames/pictures.server.ts; M src/frames/settings.ts; ?? src/frames/draw-ahead.server.ts; ?? tests/draw-ahead.test.ts. On resume: read
  the diff, then finish T2 or start it again within 1 hour (AGENTS.md, Trunk).
- Open: T2, T3b, T5 (waits for a fixed @tinkered/bun), T6, the final reviewer, the report.
- Offload rules of the hub (2026-11-26): vitest, Playwright and check:* only through offload, one
  run at a time, a short --timeout for a short check; tell each worker the same.
