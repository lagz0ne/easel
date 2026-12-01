# Handoff: m: fast open (make the app run really fast)

Written 2026-11-30 by lead ae25d4d (paseo). Repo: `~/dev/easel`. Mission page: `tasks/fast-open.md`.
Leads so far: paseo-531533d8 (easel-5c), ae25d4d. Do not resume them.

## Goal

A person opens a canvas page in a new browser and sees each frame in view in 2 s, also on the first
open after a put or a new look.

## Done

- The mission is done. Ships: bd15442, b4f64ff, 5961be9, 5a1e4ea, a7d03b6, a1bfb1f, 1594be0, 2a905bf, 56ca724, a0a745a, 0b7cb64; 2026-11-30 (live build 536).
- T1 picture store (d9fb0cc), T1b theme in the key (6f3e769), T2 draw ahead (bd15442), T5 socket deflate.
- T6 cold open in the speed gate (b4f64ff). T7 no browser span to the console (3d8d542).
- T8 no router hold on `/c/$canvas` and `/s/$link` (5a1e4ea): 500 ms less.
- T9 telemetry off the hot path (a7d03b6, a1bfb1f): short child spans left out; browser spans in idle time.
- T10a home date formats on first use (1594be0). T10b (lazy menu) cut: the menu showed late.
- T11 page load flame chart (56ca724, a0a745a, 0b7cb64): one trace `page.load` for each page open, service
  `easel-web`, with `page.document` (dns, connect, tls, firstByte, download), `page.file`, `page.parse`, `page.app`.
- T12b start JS budget in the speed gate (9b99203): `startJs` in `speed.json`.
- T12c menu code in the resource `viewer.menuCode` (827d0b3 + 94c9c27, 4915566, 5b853f1, 9b81203; build 553):
  `MenuShell` draws a plain trigger until `@base-ui/react/menu` comes, after `easel:open` and idle, or at the
  first pointer, focus or click. Start JS 277.4 to 235 KB gzip; `startJs` 237.
- T13 first data in the HTML (28cb350, live build 563): the route `GET /c/{canvas}` (`src/viewer/first.server.ts`)
  reads `users.me` and 10 parts through the same guards, and writes the ok replies in
  `<script id="easel-first">`. The link `firstLink` (`src/viewer/first-link.ts`) answers them once with no
  socket; all other calls go to `ws.client`. Live, signed in: 11 replies in the HTML, open mark 159-342 ms in a
  browser on vibea. CI gates 46578976575 green (speed too). The Tinker change #106 is parked in
  `~/work/tmp/2026-12-01-tinker-106` (branch `hydrate-106`), not landed: the person picked a link that easel owns.
- T13d home first data (f6c938b, build 565): `GET /` writes `users.me`, `rows`, `codes`; `page.load` keeps the
  path of the load. T13e (94ba959, build 566): a home row loads `/c/<canvas>` as a new page. T13f (787f5b5, build
  567): render before `app.ready`, `defaultPreload: "intent"`. Person's far browser: canvas open 1229 ms (06:51),
  home 478-985 ms (05:57); before, a click from home took 3.3 s.
- T13g (0c1688a, build 569): the canvas HTML has `frames` and `sections` of each page, so a page switch needs no
  socket. HTML 39.4 KB on the wire for product (281 frames). A switch to Live: first picture in 82 ms on vibea.
- T14 (1562dfb, build 573): Tinker 0.36.12, `ws.client` `connect: "eager"`, `tinker/budget` limit 237 KB for
  `cmds/index.html` in `tinker.json`. Signed-in opens on vibea: open mark 176-267 ms.
- p95cold: the speed gate sets `EASEL_SHARE_OPENS_PER_MINUTE` (2a905bf). CI cold 200: p95 1733 ms.
- Final review (build 532): success checks 1, 3, 4, 5, 6 proven; check 2 partly (2 of 105 routes
  at 69 and 106 ms, no draw, busy host). Evidence: `~/work/tmp/2026-11-30-fast-open-verify/NOTES.md`.

## In flight

None. The mission is done again (2026-12-01, live build 569; Tinker 0.36.12 in build 573). The person: "wow, much faster". The person's
far browser: canvas open 1.19-1.29 s (08:19, 08:47), page switch with no socket.

## Next steps

1. The person runs `mission retire easel/fast-open`.
2. Later, if needed: T12d (the next JS cut), and the edge cache miss of a new JS file after each deploy
   (Cloudflare, outside the repo).

## Waiting on the human

- `mission retire easel/fast-open`.
- tinkered#106 (`initial` in remoteData) stays parked in `~/work/tmp/2026-12-01-tinker-106`; easel does not need it.

## Traps

- `tinker/plain` refuses each plain function of a module, also a small helper. Use a zod `transform`, a method
  inside a resource, or an operation.
- An operation that returns `transport.Reply` has an exit for each fault kind. A test must reach each one: give
  the link a test inner call that answers each kind (`tests/first-link.test.ts`).
- A watch of a given part: the server's first signal can come before the page ask is applied. Then remoteData
  drops the page answer as stale. `firstLink.watch` holds the server's pushes until the page ask is taken.
- `page.load` before T13d read the route at the send: an open of `/` and a click to a canvas showed as `/c`.
  Read the `home.*` and `viewer.*` spans of the trace to see which page loaded.
- A test of `reloadDocument` cannot let the click load: the iframe of vitest goes away. Block it with
  `history.block`; a page load asks the blocker with the current path, a router move with the next path.
- `tinker/one-wire` refuses a `fetch` in page code: data for the page goes in the HTML or on the socket.
- `ship.sh --full` at load 33: `tests/speed-run.test.ts` timed out at 30 s (08:06). It passed on vibea2 and at load 8.
- The shared `tinker.graph` has the lines of other missions. Run `tinker check --write` on a clean copy of HEAD
  with only your files (`git archive HEAD`, then `offload --dir`), and ship your lines with `ship.sh -p`.

- The share link allows 30 opens a minute for each address. A test that opens one link more often gets `slow`.
- A lazy menu part (T10b) made the menu triggers show late. T12c draws each trigger at once (`MenuShell`).
- A browser test must wait for a menu after a click: the menu code can come after the click.
- `ctx.defer` in a resource throws `Disposed` after the build ends. Register each end in the build.
- `tinker/plain` flags a helper on a resource's object that returns a value and is called by name.
- The speed gate fails on each request before `easel:open` that is not on the hot path list.
- A ship can land on a red main when the red issue opens after the ship starts. Check CI before you ship.
- Browser telemetry runs in `requestIdleCallback`; a test must wait for idle, or hide the tab.
- Measure live only at a load below 8. At load 30 a cold open takes 2-4 s for reasons outside the code.
- A `limit` over 1000 in a VictoriaTraces query fails.
- The sign-in page of easel open has two refs: click the button "Sign in as vibea-claude", not the card. Loads of
  `/c/...` with no session show the sign-in page, and many loads give "Too many tries" for 10 min.
- The full test run can time out a heavy test (CSS over 256 KiB) under parallel load; alone it takes 1.8 s.
- Zod can give back a browser timing object as it is; a spread of it copies no fields. Read each field.
- A cold Chrome on vibea spent 0.8-1.1 s in TLS to Cloudflare; curl took 13 ms. Use the person's trace, not vibea.

## Start here

1. Read this file and the mission page.
2. Run `mission ledger easel/fast-open --verify`. A FAIL or DO line is your first job.
3. Run `git log --oneline -10` and `git status --short`.
4. Run `curl -s https://easel.vibea.dev/api/version` to see the live build.
