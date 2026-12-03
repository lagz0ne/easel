# Handoff: embed

Written 2026-12-03 by paseo 4a38a3a. Repo: `~/dev/easel`. Mission page: `tasks/embed.md`.
Leads so far: 4a38a3a. Do not resume them.

## Goal

Ship easel as a dev package that create installs in `node_modules`. Its UI works behind a proxy,
under a sub-path, or mounted in the main process.

## Done

- The spike: `~/work/tmp/2026-12-03-embed-spike/NOTES.md` (C1 pass, C2 pass with a workaround,
  C3 pass, C4 fail).

## In flight

In the ledger: `mission ledger easel/embed --verify`. Take the stream `ask-accept` first: no build
before the person accepts the top of `tasks/embed.md`.

## Next steps

1. Get the yes of the person on the top of `tasks/embed.md`.
2. Write `SPEC-embed.md`, then T1 (base path) and T2 (trusted origin), then T3 (embed check).
3. Then T4 (module PUT); ask the lead of easel/create-design first (`src/stage`).

## Waiting on the human

- The top of `tasks/embed.md`. Pick: accept as written.

## Traps

- `src/stage`, `src/viewer`, `src/routes.tsx`, `cmds/browser.tsx` are claimed by easel/create-design
  (`mission who`). Ask before a change.
- The base path must be a run-time value: the client is built once and embedded in the binary.
- Origin checks are static strings today: `ws.server({ origin })` and `telemetry.tabs({ origin })`
  in `cmds/server.ts`. `EASEL_TRUSTED_PROXIES` exists (default loopback), used only for `x-forwarded-for`.
- Tinker `serve` (`@tinkered/bun` 0.37.0) has no base and no handler-only form.

## Start here

1. Read this file and the mission page.
2. Run `mission ledger easel/embed --verify`. A FAIL or DO line is your first job.
3. Run `git log --oneline -10` and `git status --short`.
4. Run `mission road easel/embed`.
