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

## In flight

In the ledger: `mission ledger easel/embed --verify`.

## Next steps

1. T4 `easel fixture new|list|check`. T3 is done: the wire (`src/embed/wire.ts`), the base
   (`src/embed/base.ts`), the layers (`src/embed/layers.ts`). A fixture file is
   `design/fixtures/<area>.ts` with `{ api, answers } satisfies Fixture<typeof api>`. A case file is
   `design/cases/<screen>.ts` with `{ route, answers: { "<address>": "<variant>" } } satisfies Case`.
   `easel fixture check` loads each fixture and case in Bun and prints the bad lines of each member
   (`layerAnswer` gives them). create-design has the format (message of 06:04 UTC).
2. Then T4 to T9 in the order of `tasks/embed.md`.

## Waiting on the human

- Nothing.

## Traps

- The `/rpc` socket of create waits on a Vite server and blocks the HMR socket. The plugin must drop
  `earlyRpc` from `index.html` and close `/rpc` upgrades.
- `easel serve` needs `OTEL_SERVICE_NAME` and `PUBLIC_ORIGIN`, or it exits 78 (MissingConfig).
- The look check of easel judges the colors of create: the look must come from the app (T5).
- `tinker.graph` has no line for a view with no reads and no runs (tinkered#91 A6).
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
