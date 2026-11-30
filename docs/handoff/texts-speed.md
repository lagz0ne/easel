# Handoff: m: texts speed

Written 2026-11-27 from the session logs (weekly limit hit). Repo: `~/dev/easel`.
Old agents: paseo-fa0e0570 (session 3ce3da03, idle, last active 2026-11-26 06:33; lead name easel-fd). Do not resume them; start a new lead from this file.
Mission page: `tasks/texts-speed.md` (untracked in git status: NOT committed. Ship it first).

## Goal

The Texts page loads fast. The human said it renders very slowly, with no lazy load or virtual rendering. Accepted: "Accept the top of tasks/texts-speed.md with TanStack Virtual".
Success: first rows in 1 s or less; 150 rows or less and 5,000 elements or less; a key in find 50 ms or less; Show and Group by 150 ms or less; CLI 300 ms or less over whoami; empty JSON diff; use lists work.

## Done

- dc2ca86: added `@tanstack/react-virtual` 3.14.28.
- T2 (server store of texts per frame) built and reviewed, NOT shipped. Code is dirty in `src/words/ops.server.ts`, `src/words/read.server.ts`, `tests/texts-uses.test.ts`. It adds `words.storedTextsOf`, `words.dropGoneTexts`, resource `words.frameTextsStore`. Graph patch: `~/work/tmp/2026-11-26-texts-speed/t2-graph.patch` (passes `git apply --check --cached`).
- Cause found: server parses all frames on each call; client makes about 37k elements (no virtual rendering).

## In flight when it stopped

- T1 (client virtual rendering) worker was stopped mid-edit. Dirty and NOT reviewed: `src/words/texts.tsx`, `src/words/texts.css`, `src/words/view.ts`, `tests/browser/texts-page.test.tsx`.
- `src/words/ops.server.ts` was only partly in test: the human interrupted the offload run of `tests/texts-uses.test.ts`.
- Baseline JSON `~/work/tmp/2026-11-26-texts-speed/uses.json` was taken 04:19 (old).

## Next steps

1. Ask if easel is resumed. Ship `tasks/texts-speed.md`.
2. T2: run `offload --timeout 5min -- bun --bun vp test tests/texts-uses.test.ts`. Save a fresh `easel texts uses --json`. Ship paths `src/words/ops.server.ts`, `src/words/read.server.ts`, `tests/texts-uses.test.ts` with `-p ~/work/tmp/2026-11-26-texts-speed/t2-graph.patch`. Diff the JSON after deploy.
3. T1: review the partial diff, then finish it or restart from HEAD (useWindowVirtualizer with measureElement, useDeferredValue for find, use lists only when open).
4. T3: live proof, 5 runs. New reviewer subagent. Check `/api/version`. Report to the person.

## Waiting on the human

- Resume of easel work.

## Traps

- Do not edit `tests/texts-live.test.ts` (tests-under-load owns it).
- Do not change the `texts.uses` contract, a text, a frame or the kit.
- A REPL wait hit the 600 s limit. Use shorter loops.
- The first browser open of /texts went to "/". Click the Texts link.
- Store key is `JSON.stringify([canvas, id])`; hash is `Bun.hash(kind + "\n" + html)`.
- Tinker bump (0.34.11) regenerates `tinker.graph`; write your lines again after it ships.

## Start here

1. Read this file and the mission page.
2. Run `git -C ~/dev/easel log --oneline -10` and `git status --short`.
3. Run `git -C ~/dev/easel diff --stat -- src/words tests` to see the dirty T1 and T2 files.
