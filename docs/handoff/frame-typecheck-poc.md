# Handoff: type check of app frames at put (POC, parked)

Written 2026-11-27 from the session logs (weekly limit hit). Repo: `~/dev/easel`.
Old agents: paseo-9701fe97 (session f0c5082d, closed, 1 compaction, last active 2026-11-26 09:49). Do not resume them; start a new lead from this file.
Mission page: none. POC readme: `/home/rocky/work/tmp/2026-11-26-frame-typecheck-poc/README.md`.

## Goal

App frames keep their code in the DB and stay full Tinker apps. At `frame.put`, easel type checks the code and refuses a frame with type errors. Today the put runs only the oxc kit check and an in-memory `Bun.build`; there is no TS type check.
It began as a question: how easel keeps frames, placement and controls, and what is easel versus userland. That answer is given.

## Done

- Explained the model (frames in SQLite, `framesServer` capsule, `frame.put`/`frame.move`, `placeOf` in `src/frames/ops.server.ts:224`, app frames in a sandboxed iframe with `mount()` of `@easel/frame`).
- The person refused git as the canvas store ("too much limitation of the git tree"). Memory note: no git or checked-in files as the canvas store.
- POC built and parked. Pick: `Bun.build({ check: true })` at the put (Bun 1.4.4 already has it; 1.4.5 changes nothing for type checking).
- Local timings on a loaded vibea (not for decisions): cold tsc 0.7 to 1.2 s per put; `bun check` about 0.6 s; warm TS7 API with virtual FS 60 to 150 ms p50; `Bun.build check` 80 to 95 ms (load 24), 270 to 460 ms (load 34).
- The check finds real errors: the `people` frame has 6 strict errors, and a seeded error was found.

## In flight when it stopped

- Nothing running. No repo code changed by this session.
- POC dir `/home/rocky/work/tmp/2026-11-26-frame-typecheck-poc` (`bench.ts`, `types-src.tsconfig.json`, `types/easel-kit.d.ts`, `results.json`). Its `package.json` name is `easel` so offload treats it as low priority.

## Next steps

1. When easel is resumed, run the vibea2 timing: `offload --dir /home/rocky/work/tmp/2026-11-26-frame-typecheck-poc --host vibea2 --timeout 10min --pull results.json -- env PUTS=20 MODES=cold,bunCheck,bunBuild,warmVfs bun bench.ts`.
2. Write a mission file `tasks/<name>.md` (Mission, Success, Nono, Verify) and ask the person to accept the top. Do not build before the accept.
3. Close the gaps: easel must write exact file names into imports (it has `localPath`) or `kit/import` must refuse an import with no extension; each kit version must keep its types (`kit_runtimes` keeps JS only).
4. Wire the check into the put, with write-back `UPDATE ... WHERE id=? AND version=?` only on a green check.

## Waiting on the human

- Accept of a mission top, once written.

## Traps

- `Bun.build check` gives TS2307 on extensionless relative imports in in-memory files. Use explicit `.ts` or `.tsx`.
- offload exit 75: the project easel was paused (PAUSED_PROJECTS). Do not work around it.
- `bun typecheck --help` runs the repo script `typecheck` by mistake. Do not use it.
- An env override in `$` did not apply; set env vars inline: `env PUTS=3 ... bun bench.ts`.
- TS 7.0.2 binary: `node_modules/@typescript/typescript-linux-x64/lib/tsc`; API `typescript/unstable/async`.

## Start here

1. Read this file and the POC README.
2. Run `git -C ~/dev/easel log --oneline -10` and `git status --short`.
3. Run `offload slots` to see if easel runs are accepted.
