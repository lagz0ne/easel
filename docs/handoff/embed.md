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

## In flight

In the ledger: `mission ledger easel/embed --verify`.

## Next steps

1. T1 `easel copy` and `easel patch` (SPEC-embed decisions 1 to 3), from the POC scripts.
2. Then T2 to T9 in the order of `tasks/embed.md`.

## Waiting on the human

- Nothing.

## Traps

- The `/rpc` socket of create waits on a Vite server and blocks the HMR socket. The plugin must drop
  `earlyRpc` from `index.html` and close `/rpc` upgrades.
- `easel serve` needs `OTEL_SERVICE_NAME` and `PUBLIC_ORIGIN`, or it exits 78 (MissingConfig).
- The look check of easel judges the colors of create: the look must come from the app (T5).
- `tinker.graph` has no line for a view with no reads and no runs (tinkered#91 A6).
- `bun install` in a copy under `~/work/tmp`: use `--ignore-scripts`.

## Start here

1. Read this file, the mission page and `SPEC-embed.md`.
2. Run `mission ledger easel/embed --verify`. A FAIL or DO line is your first job.
3. Run `git log --oneline -10` and `git status --short`.
4. Run `mission road easel/embed`.
