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
- T5c 4715f86: `easel tokens check <file.html>... [--baseline]` judges a snapshot with a kit from the app
  (look = the `--` tokens of its `<style>`, css = that text). `design/.easel/look-baseline.json` keeps
  the old finding keys (`<rule> <what>`), so a frame shows only new ones. On create projects-01: 69 keys,
  0 new, and 1 for a raw color (`~/work/tmp/2026-12-04-embed-t5/tokens-check.txt`).

## In flight

In the ledger: `mission ledger easel/embed --verify`.

## Next steps

1. T6: the stage lists the members that a strict case does not name; ids on the canvas; the stage in
   `tinker.json`. A strict case of create shows the error page until it names `account.status` "in".
2. T7: `easel fixture new` writes `import type { Fixture } from "easel/embed"`, so export `easel/embed`.
   The plugin graph must have no `@/` alias: today the app's Vite needs `--configLoader native`.
3. Then T8 and T9 in the order of `tasks/embed.md`.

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
- The POC dev server: `bun --bun vp dev --config design/easel.config.ts --configLoader native` in
  `~/work/tmp/2026-12-04-embed-poc/create/apps/app`, port 5199. A plugin change needs a restart.
- `gh run list --commit` needs the full sha. `viewer-overlays.test.tsx` (phone menu) can time out in CI.
- `bun install` in a copy under `~/work/tmp`: use `--ignore-scripts`.
- Each new operation needs its lines in `tinker.effects`. Run `tinker check --write` on offload and ship
  `tinker.graph` and `tinker.effects` with the code (4104d7e made main red without them).
- An answer with a field `kind` is an exit for `tinker check`. An oxc node has `kind`
  (`const`, `let`, `module`): put it in a wrapper object.
- `createScope()` with no capsules gives the handle at once; its `ready` resolves to nothing.
- On vibea the budget of `cmds/index.html` can measure 237.0 KB (limit 237 KB); vibea2 and CI measure
  236.4 KB.

## Start here

1. Read this file, the mission page and `SPEC-embed.md`.
2. Run `mission ledger easel/embed --verify`. A FAIL or DO line is your first job.
3. Run `git log --oneline -10` and `git status --short`.
4. Run `mission road easel/embed`.
