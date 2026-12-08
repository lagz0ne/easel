# Handoff: site

Written 2026-12-08 by the lead of easel/site. Repo: `~/dev/easel`. Mission page: `tasks/site.md` (top accepted
2026-12-08, the option checks too). The road and the open streams: `mission road easel/site`,
`mission ledger easel/site --verify`.

## Goal

An agent in a Tinker app writes pages in `design/pages/`, and easel serves them as a site where each frame
shows `src`, or `src` with one option. The base and its reasons: `docs/base.md`. The rules: `SPEC-site.md`.

## Done

- T0, T0b, T0c: proofs only (f0786a7, caa4822, bd0b66f). T1: `SPEC-site.md` and the glossary (1c7a878).
- T1b, the Vite plugin: febfe62, a67ca31, 3a64cbd. Frames from `src` and from `src` with an option, an id on each
  element at the transform, one answers module for each option.
- T1b, the CLI `easel option new|take|show|merge|patch|drop|check`: 6a5e697, 75e62d7, b25c94b, 602332e, ad501e2,
  1af9af6.
- The T1b proof on create (`~/work/tmp/2026-12-08-easel-option-create/`): each of the 4 options checks OK; `place`
  owes the 6 files that T0c found; `option show` gives the T0 target lines in 0.2 s.

## In flight

- T1b: `scripts/embed-check.sh` must pass (log: `~/work/tmp/site-embed-check.log`). Then close stream
  `t1b.plugin` and set leg t1b to done.

## Next steps

1. T2 to T7 of the plan in `tasks/site.md`.
2. T7 needs the yes of the lead of create/design-from-app. `mission send easel/create-design` fails: two leads
   have that name. Talk to create/design-from-app.

## Waiting on the human

- None.

## How

- Full check, as CI runs it: `offload --host vibea2 --timeout 25min --pull tinker.effects -- bash -c "bun
cmds/embed-client.ts && bunx --no-install tinker check --write"`. vibea measures the start budget at 237.0 KB
  (over the limit, also on a clean HEAD); vibea2 and CI measure 236.4 KB.
- Order before a ship: format the files (`bun --bun vp fmt --write <files>`), then `bunx --no-install tinker graph
--write`, then the full check, then `scripts/ship.sh`. After the graph write on vibea, remove the line
  `outside .claude files{1} lines{40}` from `tinker.graph`: offload and CI do not count it.
- A pack for create: `scripts/embed-pack.sh <dir>`, then `bun add <tgz> --ignore-scripts` in the app of the copy.
- Quick tests: `offload --timeout 5min -- bun --bun vp test run <files>`.

## Traps

- A ship formats the named files after your graph write. Format first, or the test line count of the graph moves.
- An op that runs only in the own scope of the Vite plugin does not count for the exits stage. Test it directly.
- A test that spawns git needs a window (`, 60_000`): the project rule boot-on-default.
- The merged tree must not link a `node_modules` folder whole: a workspace link then reads the repo copy, not the
  option copy. Link each entry, and point a workspace link into the tree.
- `design/.easel/` is local data. easel writes `design/.easel/.gitignore`; a merged tree must never copy it.
- An app can have type errors of its own (a file that only its build makes). `option check` leaves them out.
- `tests/speed-run.test.ts` failed once in CI on a timing count. A rerun of the job was green.
- The alias plugin of Vite runs first: `resolveId` gets `@/admin/audit` as an absolute path with no extension.
- `git clone --shared` under `~/work/tmp` is the way to work on create with no change in `~/dev/create`.

## Start here

1. Read this file and `tasks/site.md`.
2. Run `mission ledger easel/site --verify`. A FAIL or DO line is your first job.
3. Run `git log --oneline -10` and `git status --short`.
