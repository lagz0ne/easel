# Handoff: bump @tinkered/* to 0.34.11

Written 2026-11-27 from the session logs (weekly limit hit). Repo: `~/dev/easel`.
Old agents: paseo-aad4387e (session d7c78c3c, closed, last active 2026-11-26 06:33; session name easel-ac in other leads' notes, as inferred). Do not resume them; start a new lead from this file.
Mission page: none. Notes: `~/work/tmp/2026-11-26-tinker-0-34-11/NOTES.md` (has the resume steps).

## Goal

The human said: "newly reported issues for tinker got fixed, update where it matters". Update easel to the fixed Tinker packages, and update the code and docs that depend on those fixes.

## Done

- Nothing shipped.
- Work copy: `~/work/tmp/2026-11-26-tinker-0-34-11/easel/` (own git repo, made with `--ignore-scripts`), repro `repro/repro.ts`, `check-plain.log`, `check-plain-2.log`.
- Plan in the copy: core and react 0.34.11, cli ^0.34.11, `@tinkered/bun` pinned to 0.34.10. Regenerated `tinker.graph` (1267 operations, 107 views on HEAD 49aef69).
- `src/map/card.ts` parser regex now reads `exits{} faults{} reads{} writes{} calls{} uses{}`. `tests/map-card.test.ts` fixtures and the 3 note lines changed (easel-e4 agreed).

## In flight when it stopped

- Uncommitted in the shared checkout: `SPEC-prototype.md` (decisions 4 to 7 updated: view lines since 0.34.10 #58; contract members named since 0.34.9 #59 but bare `rpc(...)` still `?`; `api.contracts` since 0.34.9 #54 but the run does not use it yet; `faults{}` since 0.34.10 #60 but bare rpc gives `faults{?}`).
- The 2nd check:plain (bun 0.34.10) was killed by the hub (SIGTERM). No result.
- Other leads' checkout state may differ: `map-card.test.ts` was changed on HEAD by easel-e4 (94a4e3d).

## Next steps

1. Ask if easel is resumed.
2. Rebuild the copy on the new HEAD with string swaps on the HEAD files (not a diff).
3. Run one offload `check:plain` with a short `--timeout` and `--pull`.
4. Ship the bump and `SPEC-prototype.md` with `ship.sh -p`. Do not write `tinker.graph` in the checkout. Make it in a temp copy of HEAD and ship it with `-p`. Tell dark look B lead (easel-d7) first.
5. After the ship, tell all leads: `bun install`, then `bunx tinker graph --write` for their lines.
6. Later, when Tinker fixes the bun regression, bump `@tinkered/bun` to get #61 and #62.

## Done: 0.34.22 (e68329b, 2026-11-28)

- `@tinkered/core` and `@tinkered/react` are at 0.34.22, and the cli is at ^0.34.22.
- `@tinkered/bun` stays pinned at 0.34.7. On 0.34.10 and later, a body over the cap hangs instead of a 413 answer (lagz0ne/tinkered#92).
- `tinker.graph` at HEAD is in format 3 (view and hook lines).
- Each mission with dirty `tinker.graph` lines runs `bun install`, then `bunx tinker graph --write`, before its next ship.
- The deploy hook gives 400 (hub request hq-i33). The site still deploys.

## Waiting on the human

- Done: the @tinkered/bun regression is filed as lagz0ne/tinkered#92.

## Traps

- @tinkered/bun 0.34.11 regression: a request with Content-Length over the cap reaches the handler. The MCP SDK answers 413 after an await, and `CappedBody.finish` then stalls (`await this.piped` blocked by backpressure). Client gets ECONNRESET after about 60 s. `tests/body-limits` fails on each run. Repro mode "late" also hangs on 0.34.10.
- #61 and #62 (drain unread body, permessage-deflate for frames of 1 KiB or more) stay out until fixed.
- `bun install` in a copy under `~/work` ran `prepare` and set `core.hooksPath` in `~/work/.git/config`. Use `--ignore-scripts` and `git init` in the copy.
- `gh issue view` with both `--comments` and `--json` fails.
- mcp-queue and share-password failed from load only.
- Use `GH_TOKEN="$(gh auth token --user lagz0ne)"`. Never print the token.

## Start here

1. Read this file and `NOTES.md`.
2. Run `git -C ~/dev/easel log --oneline -10` and `git status --short`.
3. Run `git -C ~/dev/easel diff --stat SPEC-prototype.md package.json`.
