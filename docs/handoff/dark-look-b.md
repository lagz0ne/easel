# Handoff: m: dark look B

Written 2026-11-27 from the session logs (weekly limit hit). Repo: `~/dev/easel`.
Old agents: paseo-2e4e4b8a (session 9f9b8312, idle, last active 2026-11-26 06:34; lead name easel-d7). Do not resume them; start a new lead from this file.
Mission page: `tasks/dark-look.md`.

## Goal

Each frame that takes `theme` shows dark look B ("lifted grey") in dark, and today's look in light. Accepted 2026-11-26 02:29 UTC: "Accept the top of tasks/dark-look.md."
Success: 3 real `product` frames show #121212 page and #1e1e1e card in dark; light is unchanged; `easel look get` gives a DTCG 2025.10 resolver doc; a look with no dark values gives the same :root block byte for byte; a K8 failure names its context; `bun run design:proof` prints OK.

## Done

- Steps 1, 2, 3, 3a, 3b done and live: a6a5363, a0503ae (1b fix), 8d9cf7a (walk scheme), c36b5be (pane scheme).
- 49aef69: the task file records that the dark write broke old app runtimes and was undone.
- Proof files: `~/work/tmp/2026-11-25-dark-look/build/` (look-before.json, look-after.json, dark-B.patch.json, proof/).

## In flight when it stopped

- Live look is light only (rev 3, kit 21). The dark values were written (rev 2, kit 20, 04:57:33Z) and undone (`easel look undo --base 2`, 05:08:38Z).
- Cause: live app frames run a runtime from before a6a5363. Its contrast code cannot read `light-dark()`, so every app frame refused with `LookFailsK8`.
- Local, not shipped: a pause note in `tasks/dark-look.md`.
- Steps 4, 5, 6 are open.

## Next steps

1. Get the human's pick for step 4 (below).
2. Do the pick, then write the dark look again as vibea-claude: `EASEL_CONFIG_HOME=$HOME/.config/easel-agent easel look ...`.
3. Check that app frames start, and that 3 frames show dark values.
4. Run `bun run design:proof`. It prints 8 findings not about the look (V1 for requests #22 to #29; the page Live shows an old build). Decide if they block.
5. New reviewer subagent, live `/api/version`, then the report to the person. Tell tinker-packages lead (b7c400ba) when done: its step 7e depends on this.

## Waiting on the human

- Pick for the app runtime problem. A (lead's pick): a light-only fallback for a frame whose runtime cannot read `light-dark()`. B: `easel kit accept`, then put each app frame again. C: stop at kit HTML.

## Traps

- A kit version is global. `easel kit accept` builds a new runtime; each app frame needs a new put.
- `tinker.graph` is shared and dirty. Ship only your hunks with `ship.sh -p`.
- Low open items: `lightDark` regex fails on a color with a comma; schema size; the light `$description` that the merge drops.
- `src/viewer/canvas.tsx` belongs to the cases ship 2 lead.
- Ship waits for load below 10. Use `SHIP_LOAD_WAIT_S=2400` if it refuses.

## Start here

1. Read this file and the mission page.
2. Run `git -C ~/dev/easel log --oneline -10` and `git status --short`.
3. Run `curl -s https://easel.vibea.dev/api/version`, then `EASEL_CONFIG_HOME=$HOME/.config/easel-agent easel look get`.
