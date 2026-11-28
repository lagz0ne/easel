# Handoff: north star "as designed" (E13)

Written 2026-11-27 from the session logs (weekly limit hit). Repo: `~/dev/easel`.
Old agents: paseo-a2cffe78 (session aab0f7ac, idle, 1 compaction, last active 2026-11-26 18:42). Do not resume them; start a new lead from this file.
Mission page: none (`docs/northstar.md` and `docs/epics.md` row E13).

## Goal

Easel stands apart: a design is handed over as a definition, not a snapshot. A screen model has props, states, moves, rules, look and words, written in Tinker primitives, with TLA+ statecharts. The implementation is "as designed, not only as it looks", and drift stays at 0.

## Done

- 1454dd8: `docs/northstar.md` accepted and shipped. `docs/epics.md` has epic E13 "Hand over as designed". CI gates green.
- Decisions (the person's picks): Tinker only, the implementer writes new code that conforms; the unit is the screen; the TLA+ model is always written first, generated from a typed TS screen model; six facts (props, states, moves, rules, look, words); gate by the map (forced-answer run, SPEC-prototype J6) plus live traces checked by TLC; frames bound to the model; metric is drift both ways on the live app after each deploy; easel's own screens first, then teams on Tinker; worked example is the request card.
- By-hand pass on the "Ask for a change" screen (design frame product/a15b13481537, E4.1). Files in `~/work/tmp/2026-11-26-as-designed-by-hand/` (copied to the old `$BB_THREAD_STORAGE`): states.json, facts.json, drift.json, lessons.json, `ask-for-a-change.model.ts`.

## In flight when it stopped

- The by-hand result was NOT yet shown to the person.
- Findings: 12 designed states exist in code, code has 6 more with no design; 7 of 15 outcomes designed; N3 and N9 in no chart; look: code CSS 0 raw colors, design frame 42 raw colors; 0 text keys.
- Drift: place line has no part name (`src/viewer/request.tsx:58`, high); Correct shows while an agent works (`src/viewer/popover.tsx:462`, high).

## Spikes at 0.34.22 (2026-11-28)

Three spikes ran again on the 0.34.22 graph (format 3). Summary: `~/work/tmp/2026-11-28-tinker-graph-0-34-22/comment-rerun.md`.

- Approval hash (`~/work/tmp/2026-11-28-case-hash-spike`): PASS, 4 of 4. The screen roots now come from the view lines.
- Impact set (`~/work/tmp/2026-11-28-graph-blast-radius`): FAIL. Recall is 1131 of 1133 (99.8%). The 2 misses are ops made with a spread (`ops.telemetryRoute`, `ops.threadRoute`).
- Model of one screen (`~/work/tmp/2026-11-28-tla-from-tinker`): FAIL. The graph gives 13 moves (12 match `Request.tla`) and 0 states. Guards and sets are SQL text.
- The `?` moved to `uses{}` (103 lines) and `calls{}` (81). If `?` means "any", the median impact set is 42.3%.
- Graph facts that are still missing: ops made with a spread, names in `uses{}` and `calls{}`, edges from a view to its child views, a line for each view, a contract member to its op. Upstream: lagz0ne/tinkered#91.
- `@tinkered/bun` 0.34.10 and later hangs instead of a 413 answer. Upstream: lagz0ne/tinkered#92. Easel pins 0.34.7.
- Next easel step: a typed move table for the request card in `src/queue` (mission `queue-moves`). The graph cannot give the states, so the code must declare them.

## Next steps

1. Show the person the by-hand result (states and facts tables, drift findings, lessons, the model file).
2. Write requirements for E13 with the skill `writing-requirements`. First ship: the model language, its generated TLA+, and the request card chart. It must equal `docs/statecharts/request-life.md`.
3. Decide with the person on the two high drift findings (fix the code or the design).

## Waiting on the human

- Review of the by-hand result. Own pick on what to build first.

## Traps

- The person overrode 3 of the lead's picks (conform over promote, always-first TLA+, drift over time). Follow the person's picks.
- A Draft is step x why x told x picking, not one cell. It breaks SPEC-prototype decision 3.
- Faults are outcomes (tinkered#60). Samples are not states.
- `gh run list --commit <short sha>` returns nothing. Use a full sha.
- `~/work/tmp` is not a loadable path for the UI. Copy files to `$BB_THREAD_STORAGE`.
- The human paused easel on 2026-11-26 05:43Z. This session still shipped 1454dd8 later that day (docs only), so the pause may be over. Unknown: check `offload slots` (exit 75 = paused).

## Start here

1. Read this file and `docs/northstar.md`.
2. Run `git -C ~/dev/easel log --oneline -10` and `git status --short`.
3. Run `ls ~/work/tmp/2026-11-26-as-designed-by-hand/`.
