# Mission: embed

Lead: easel embed lead (paseo 4a38a3a, `m: embed`). Accepted: not yet. Done: -.

## Mission

A create developer installs easel from `node_modules` and runs it beside the code of create,
behind a proxy at a sub-path or mounted in the main process, and a stage put of any size works.
(The person, 2026-12-03. Proof of the way: `~/work/tmp/2026-12-03-embed-spike/NOTES.md`, C1 to C4.)

## Success

- Base path: `easel serve` with `EASEL_BASE_PATH=/easel` behind a proxy at `/easel` shows the
  sign-in page, a canvas with its 20 frames, the fonts, and a live update. The browser asks for
  no URL outside `/easel`. The spike gave a blank page here (C4).
- Origin: behind a trusted proxy with another host, with no `PUBLIC_ORIGIN`, the socket and
  `POST /api/telemetry` work (the spike gave 403). The same headers from a peer outside
  `EASEL_TRUSTED_PROXIES` change nothing: the origin check still refuses.
- Modules: the i18n edit of the spike (14.5 MB of modules) goes in one `easel stage put` with
  no workaround. Each module goes by `PUT /api/stage/m/<sha>`; no socket message carries a
  module. In local mode, a put sends 0 module bytes.
- Mount: a main process of 20 lines mounts easel at `/easel` with a `{ fetch, websocket }`
  handler. The checks of "Base path" pass through it, on one port.
- Start: the cause of the 33 s start is named, with a measurement. A fix in easel brings the
  start from `node_modules` under 5 s. A cause outside easel goes to its owner as an issue.
- With no `EASEL_BASE_PATH`, the live easel (`easel.vibea.dev`) works as before: the smoke passes.

## Nono

- Not in: a change in the repo create. Back when the create leads agree (`mission send`).
- Not in: a publish to a package registry. Back when create needs easel outside vibea.
- Not in: a base path from a header (`X-Forwarded-Prefix`). Back when one easel must answer at
  two sub-paths. Grafana, Jupyter and code-server also take the base from config.
- Must not: trust `X-Forwarded-*` from a peer outside `EASEL_TRUSTED_PROXIES`.
- Must not: make the sign-in, the origin check or the auth modes weaker.
- Must not: change the stage data of a canvas, or the result of a put. Only the transport of
  modules changes.

## Verify

- `offload -- bun --bun vp test` on the new tests: base path (server and client), origin from a
  trusted and an untrusted peer, module PUT (each exit), mount. `bun run check:plain` prints
  `tinker check: OK`.
- `scripts/embed-check.sh` packs easel, installs it in a copy of create under `~/work/tmp`,
  and runs C1 to C4 of the spike, with a sub-path proxy and a mount. Each check prints PASS, and
  an `agent-browser` screenshot of the canvas at `/easel` shows the 20 frames.
- `ship.sh --full` for each ship: `bun run smoke` passes at the root path.
- Live: `/api/version` shows the ship, and the smoke passes. Confirms: the person, with the
  output of `scripts/embed-check.sh`.

## Touching

- `SPEC-embed.md`, `tasks/embed.md`, `docs/handoff/embed.md`

## Plan

- [ ] T0 spec: `SPEC-embed.md` (base path, trusted origin, module PUT, mount, local mode). True
      when the person accepted this top.
- [ ] T1 base path: `cmds/server.ts`, `cmds/pages.ts`, `cmds/browser.tsx` (create-design
      claims it: ask), `vite.config.ts`, `src/design/tokens.css`, `src/kit/fonts.server.ts`. One
      value `EASEL_BASE_PATH` that the server puts in the HTML at run time; the client reads it for
      assets, the router, `/rpc`, `/api` and fonts. Check: a server test that asks under `/easel`,
      a browser test with the base.
- [ ] T2 trusted origin: `src/access/env.server.ts`, `src/access/guards.server.ts`,
      `tinker/components/telemetry`. The origin of a request from a trusted peer comes from
      `X-Forwarded-Host` and `X-Forwarded-Proto`. Check: tests for a trusted and an untrusted peer.
- [ ] T3 embed check: `scripts/embed-check.sh`. C4 passes at the root and at `/easel`.
- [ ] T4 module PUT: `src/stage/ops.server.ts`, `src/stage/contract.ts`, `src/cli/stage.ts`
      (create-design claims `src/stage`: ask). Check: the 14.5 MB put of the spike in one go.
- [ ] T5 local mode: the server reads the modules from the project; a put sends 0 module bytes.
- [ ] T6 mount: a `{ fetch, websocket }` handler with a base. It can need a change in the
      Tinker `serve` capsule: an issue on `lagz0ne/tinkered` first.
- [ ] T7 start: measure the 33 s start, name the cause, fix it or file it.
