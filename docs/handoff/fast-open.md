# Handoff: m: fast open (make the app run really fast)

Written 2026-11-27 from the session logs (weekly limit hit). Repo: `~/dev/easel`.
Old agents: paseo-531533d8 (session d75bcb36, idle, last active 2026-11-26 06:34; lead name easel-5c). Do not resume them; start a new lead from this file.
Mission page: `tasks/fast-open.md` (untracked in git status: NOT committed. Copy it before anything else).

## Goal

A person opens a canvas page in a new browser and sees each frame in view in 2 s, also on the first open after a put or a new look (Q1, S8). Start: the human said `/c/product?page=map-sign-in` took about a minute to load.
Accepted 2026-11-26: "Accept the top of tasks/fast-open.md with Store + draw ahead." The human also asked: "also open what's needed to tinker issues" (status unknown).

## Done

- T0 baseline. T1 d9fb0cc: stored pictures in a separate SQLite file (`src/frames/picture-store.server.ts`), live-checked. T1b 6f3e769: a picture has a theme. T7 3d8d542: `consoleSpans` tag in telemetry.
- Decisions D1 (separate SQLite file), D2 (store key), D3 (theme in key, agreed with easel-d7), D4 (draw ahead uses same slots, only when idle).
- Evidence: `~/work/tmp/2026-11-26-fast-open-t0/`, `...-t1-verify/NOTES.md`, `...-newlook/`; ship logs `/tmp/fast-open/`.

## In flight when it stopped

- T2 (draw ahead) worker stopped after "Tests pass on offload. Now I wait for the full check on the copy." Dirty, unreviewed: new `src/frames/draw-ahead.server.ts`, `tests/draw-ahead.test.ts`; modified `src/frames/pictures.server.ts`, `src/frames/settings.ts`, `src/frames/ops.server.ts`, `cmds/server.ts`.
- `tinker.graph` in the checkout is about 236 lines short; my `pictures.*` lines shipped by patch `/tmp/fast-open/t1-graph.patch`.

## Next steps

1. Ask if easel is resumed. Save `tasks/fast-open.md` (ship it).
2. Review the T2 diff with a new reviewer subagent. Run offload `check:plain` with a short `--timeout` and `--pull`. Ship with `ship.sh -p` for shared hunks.
3. T3 (design key) only if needed. T3b (look key as a content hash). T4 (placeholder) may not be needed. T5 waits for a fixed `@tinkered/bun`.
4. T6: cold-open speed gate (fail a cold `open` over 2 s).
5. Verify: 5 cold opens with agent-browser, p50 of `easel:open` 2 s or less; no 503; `pictures.route` 50 ms or less; same after a put, a new look and a deploy.
6. Tell easel-95 before changing `canvas.tsx`.

## Waiting on the human

- Resume of easel work.

## Traps

- Nono: do not change pixels; keep `k`, `gen` and access checks; no more than 2 draws at once; no change to a frame, version or request.
- The kit is global: a new kit version makes every picture cold.
- Clean room: upstream doop is AGPL-3.0. Read only its notes, commit messages and numbers. Never open its patches or source.
- Live host changed on 2026-11-26 07:28Z: easel.vibea.dev runs `dist/server` on vibea in a sandbox, not Dokploy. Pictures links were reset (new `easel-pictures.secret`). Check `work easel-host status`.
- `ops.server.ts` is shared: my hunk is in `savePut`, theirs near `markReady`.

## Start here

1. Read this file and the mission page.
2. Run `git -C ~/dev/easel log --oneline -10` and `git status --short`.
3. Run `git -C ~/dev/easel diff --stat -- src/frames cmds/server.ts` and `curl -s https://easel.vibea.dev/api/version`.
