# Handoff: site

Written 2026-12-09 by the lead of easel/site. Repo: `~/dev/easel`. Mission page: `tasks/site.md` (top accepted
2026-12-08, the option checks too). The road and the open streams: `mission road easel/site`,
`mission ledger easel/site --verify`.

## Goal

An agent in a Tinker app writes pages in `design/pages/`, and easel serves them as a site where each frame
shows `src`, or `src` with one option. The base and its reasons: `docs/base.md`. The rules: `SPEC-site.md`.

## Done

- T0, T0b, T0c: proofs only (f0786a7, caa4822, bd0b66f). T1: `SPEC-site.md` and the glossary (1c7a878).
- T1b, the option: the Vite plugin (febfe62, a67ca31, 3a64cbd) and the CLI `easel option` (6a5e697 to 1af9af6).
- T2, the page tree and the site shell: 2ecfabd.
- T3, `<Frame>` of a route and of an item, `design/easel-env.d.ts`, `design/preview.tsx`: 6b4d345. `easel check`
  and the stage bin `easel-check`: c2ce777.
- T4, the behavior record (`satisfies BehaviorRecord<typeof Item, states>`), `<Frame of state>`, `<Behavior of>`: 9b5ffe1.
- T5, the layer check `easel/layer`: 88d3f11.
- T6, `<Compare rows columns>`, `design/given/`, the verdict in `design/verdicts.json` with "read again": d0fedda.
- T7 fix: an option frame keeps its option after an HMR update (`optionHtml` and a src with `?t=`): 5796359.
- The guide (`docs/embed-guide.md`) has section 11: pages, frames, records, compare grid, verdict, `easel check`, the
  Vite config of the site (no copy, `root` of `easel()`), `easel option new|take`, and the CSS `.d.ts` in the design tsconfig.
- Land: the site is in create at bba3e200 (create task T1317): `apps/app/design/`, `apps/app/vendor/easel-0.0.0-4137465.tgz`,
  the stage `easel-check` in `apps/app/tinker.json`, `src/ui/atoms/badge/Badge.behavior.ts`. On a clean clone of
  bba3e200: `easel check: OK`, 12 pages and 37 frames with no finding (`~/work/tmp/2026-12-08-site-land/main-pages.json`).
- T8, the review site `easel review build|serve`: 211cc05; the CSS of item frames 60888c4.
- T9, the look and the composition of shadcn/ui (`src/embed/site-ui.tsx`, `site-css.ts` from `bun cmds/site-css.ts`): 719a71c.
- No password (the person 2026-12-09): the hub share link `preview share easel-review` (hq-2eb) gives
  https://share.vibea.dev/<token>/ with no login. Use it only for a built site.
- T10a, the canvas of the site (the person 2026-12-09 10:15: "Go with A · one canvas, sections"): SPEC-site.md rules 39
  to 46, the chart `docs/statecharts/site-canvas.md` and its model `models/site/SiteCanvas.tla`: 916b5d5 (graph fix 6f3d072).
- T10b, the canvas (`src/embed/site-canvas.ts`, `site.tsx`, the shell in `frame.tsx`): f054c34. On the review build of
  create (CPU x4, 100 ms more latency, 390 px) the median from a menu tap to a painted frame is 759 ms warm and 829 ms
  cold (before: 1469 and 2870 ms).
- T10d-a, the snapshot of a frame (the person 2026-12-09: "Go with A · HTML snapshot per frame"): SPEC-site.md rules 47
  to 52, the chart `docs/statecharts/site-snapshot.md` and its model `models/site/SiteSnapshot.tla`: 83712ad.

- T10d-b, the code of the snapshot: 29de8f7, fix c494f5b (`tinker.effects` lines; the kind `missing`). The client is `src/embed/site-snap.ts`: `snapStart` reads the list
  in `script[data-easel-snaps]` of the site shell, `snapShow` puts a cover iframe (sandbox allow-same-origin) in the
  shell, and after a frame with no snapshot paints and goes quiet, `snapTake` sends its HTML (`easel:snap-save`). A tap
  on a snapshot (`frameTap` in `site-canvas.ts`) makes the frame wanted: it goes live first, and then takes the
  pointer. The server is `src/embed/site-snap.server.ts`: it keeps each snapshot in
  `design/.easel/review/site/_easel/review/site/snap/` (a new build removes it), and serves it with a CSP that blocks
  scripts. `codeAsk` reads the kept urls in `data-easel-urls` of the cover.

- T10c, the drawing of behavior (the person 2026-12-14: "Go on"; SPEC-site.md rules 53 to 56): 9959f1f. `<Behavior>`
  in `src/embed/frame.tsx` draws a frame for each state (a column for each step from the first state), an SVG arrow
  with its `by` text for each move, and a numbered pin for each rule (a rule can name its state with `on`). Each
  compare row has a verdict pin on its `src` frame; its look comes from the verdict mark by CSS `:has`. The layout
  is inline style: the browser tests load no site CSS.

## In flight

- Stream `land-t9`: land the newest pack in create once, after the canvas work. The lead of `create/design-from-app`
  claims `apps/app/package.json`: ask it first, change only the devDep path line, add the tgz, remove the old one, and
  name `bun.lock` in create's ship.
- Do not run `bun install` in `~/dev/create`: its `bun.lock` has the dirty lines of another agent.

## Next steps

1. In a review build, a tap on a snapshot starts the frame and gives it the pointer (T10d); in the dev site a frame
   does not take the pointer yet.
2. After each new review build, warm the snapshots once: `bun ~/work/tmp/2026-12-08-site-land/warm-snaps.ts
http://127.0.0.1:5394 <app>/design/.easel/review/site/_easel/review/site/snap <out.json>` (12 pages, 37 frames, 1 min).
   Measured on 12-09: a menu tap to a shown frame 59 ms warm, 57 ms cold (CPU x4, 100 ms).
3. T10e: land the pack in create (stream `land-t9`), then the person confirms on the phone (leg `confirm`).
4. Then fill "Done" in `tasks/site.md`, empty "Touching", free the claims, run `preview rm easel-review`, and report.

## Waiting on the human

- `confirm`: the person opens the review site of create on the phone, sets ok or wrong, and confirms.

## How

- Full check, as CI runs it: `offload --host vibea2 --timeout 25min --pull tinker.effects -- bash -c "bun
cmds/embed-client.ts && bunx --no-install tinker check --write"`. vibea measures the start budget at 237.0 KB
  (over the limit, also on a clean HEAD); vibea2 and CI measure 236.4 KB.
- Order before a ship: format the files (`bun --bun vp fmt --write <files>`), then `bunx --no-install tinker graph
--write`, then the full check, then `scripts/ship.sh`. After the graph write on vibea, remove the line
  `outside .claude files{1} lines{40}` from `tinker.graph`: offload and CI do not count it.
- To put a pack in the copy, use `rsync -a --checksum --delete`: the files of a pack have one fixed time, so a plain
  `rsync -a` can keep the old bin.
- A new server operation needs a line in `tinker.effects` for each exit. Only a check with tests writes it
  (`--no-tests` does not), and a kind with a space has no line there.
- A pack for create: `scripts/embed-pack.sh <dir>`, then `bun add <tgz> --ignore-scripts` in the app of the copy.
- Quick tests: `offload --timeout 5min -- bun --bun vp test run <files>`.
- Canvas speed: `bun ~/work/tmp/2026-12-08-site-land/review-speed-canvas.ts https://preview.vibea.dev/ easel-review <out.json>`
  (CPU 4 times slower, 100 ms more latency, 390 px; exit 0 when the median from a menu tap to a painted frame is under 1 s).
- The review build in the copy: `scripts/embed-pack.sh <dir>`, extract the tgz over the linked `node_modules/easel` of
  `~/work/tmp/2026-12-08-site-land/main/apps/app`, then `bun node_modules/.bin/easel review build` and
  `easel review serve --port 5394` as a background task (2 h limit).
- Long checks: start the full check as a background Bash (`run_in_background`), not in a REPL script (600 s limit).
- Page speed (old): `bun ~/work/tmp/2026-12-08-site-land/review-speed.ts https://preview.vibea.dev/ <preview name> <out.json>`
  (100 ms more latency through CDP; exit 0 when the median page switch is less than 1 s).
- A preview for the person: `preview add <name> <port>` (skill `preview`); never ask for ssh.

## Traps

- Write the graph before EVERY ship, a docs ship too: `tinker.graph` counts the lines of `docs/`. 916b5d5 did not, and
  gates was red (#53) until 6f3d072.
- A test poll with its own `timeout` must have the window of the test (`tests/waits-static.test.ts`, short-poll).
- The full check is flaky under a load of 20 or more on vibea2 (speed-run, frames-app, pictures proxy): run it again.
- Synthetic pointer events have no active pointer: `setPointerCapture` throws on them.

- A frame of create loads more than 250 resources: the plugin raises the buffer to 10000, or the code hash of a
  verdict changes from load to load.
- A test of a position in `tests/browser` has no site CSS: a Tailwind class such as `absolute` or `m-0` does
  nothing there. Put the layout that a test reads in inline style.
- A tsc message sorts a string union: expect `"late" | "plain"`, not the order of the source.
- `tinker/plain` refuses a helper function such as `behavior()`: use a type and `satisfies`.

- A ship formats the named files after your graph write. Format first, or the test line count of the graph moves.
- An op that runs only in the own scope of the Vite plugin does not count for the exits stage. Test it directly.
- A test that spawns git needs a window (`, 60_000`): the project rule boot-on-default.
- The merged tree must not link a `node_modules` folder whole: a workspace link then reads the repo copy, not the
  option copy. Link each entry, and point a workspace link into the tree.
- `design/.easel/` is local data. easel writes `design/.easel/.gitignore`; a merged tree must never copy it.
- An app can have type errors of its own (a file that only its build makes). `option check` leaves them out.
- `tests/speed-run.test.ts` failed once in CI on a timing count. A rerun of the job was green.
- The alias plugin of Vite runs first: `resolveId` gets `@/admin/audit` as an absolute path with no extension.
- tsc sorts a string union in its message: expect `"danger" | "plain"`, not the order of the source.
- A ref callback of a parent runs after its children mount; `flushSync` in a ref callback does nothing.
- `git clone --shared` under `~/work/tmp` is the way to work on create with no change in `~/dev/create`.
- `tinker/plain` refuses a named helper function, and a `fetch` handler outside a capsule hook that runs an operation.
  A long-running server is the `serve` capsule of `@tinkered/bun` with a handler capsule (`reviewDoor`).
- `scope.run` with a signal rejects with `AbortError` when the signal aborts, even if the operation returns.
- A review build with an option must not add `?option=` to an entry or to an `.html` id: Vite then does not read it as HTML.
- Two Vite servers of one app share `node_modules/.vite`; a second config re-optimizes the deps of the first. Give it its own `cacheDir`.
- create's `scripts/ship.sh` makes `bun.lock` (name `bun.lock` in the paths) and `apps/app/tinker.graph` itself on HEAD
  plus the ship. It does not read the dirty copies of the checkout. `tinker graph` counts `design/` (31 files).

## Start here

1. Read this file and `tasks/site.md`.
2. Run `mission ledger easel/site --verify`. A FAIL or DO line is your first job.
3. Run `git log --oneline -10` and `git status --short`.
