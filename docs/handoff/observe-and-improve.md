# Handoff: m: observe and improve

Written 2026-11-27 from the session logs (weekly limit hit). Repo: `~/dev/easel`.
Old agents: paseo-fdcbcfb9 (session f1f6ab38, closed, 3 compactions, last active 2026-11-26 07:30; lead name easel-08). Do not resume them; start a new lead from this file.
Mission page: `tasks/observe.md` (local edits, item 8 pause note, not shipped).

## Goal

Watch the other easel leads. Run a retro every 4 hours (schedule 819082de, paused). Ship small doc and skill changes. Bring bigger changes to the person with a recommendation.
It began as: change the easel workflow to leads with missions that use subagents (rules now in `AGENTS.md`, skill `mission-lead`).

## Done

- Workflow restructure, the leads `m: ...`, retro 1 changes, big changes 2c5b284 and 1046a7d, hub hq-39h.
- Outage 2026-11-25 20:11 UTC (reboot; Dokploy and Traefik did not start; site 523 for about 4 h). Filed hq-fq1 (P0). Site back at 00:16 UTC.
- 280799c: `tasks/tests-under-load.md`. 2ae9752: AGENTS.md request-agent live-check rule (hub lessons L-72ac32ad, L-e65e4607). f5dd1c3: easel is low priority on offload.
- Started 3 leads at the person's word: dark look B, tests under load, cases ship 2.
- Retro files: `/home/rocky/work/tmp/2026-11-25-easel-retro/` (last: retro-2026-11-26T00.md; RUN.md, retro.ts).

## In flight when it stopped

- The retro schedule is paused. The next retro starts from 2026-11-26 00:00 UTC.
- Local only: `tasks/observe.md` item 8 (pause) and the hub's 07:28Z host-switch message.
- hq-fq1 still in progress at the hub (root cause of failed start at boot not yet known).

## Next steps

1. Ask if easel is resumed. Then resume the schedule (`paseo schedule ls`).
2. Check AGENTS.md deploy text. The hub moved easel.vibea.dev on 2026-11-26 07:28Z: it now runs `dist/server`, built on vibea from a clean export of origin/main, in a sandbox (pasta + bwrap). Deploy is 30 to 40 s after a push (md-only pushes skipped). Data is in `~/data/easel-host`. Check with `work easel-host status`. The Dokploy app easel is stopped.
3. Check if "red main puts the site back on the last green commit" still works. Unknown. Update AGENTS.md.
4. Tell users that old picture links broke (new `easel-pictures.secret`).
5. Next retro: measure `~/.cache/ship/easel/runs.jsonl` load waits, effect of 2ae9752, effect of any subagent-model change.
6. Check that the leads cut offload load (`offload slots`).

## Waiting on the human

- Subagent models: 167 of 202 subagents ran on Opus by default. Pick: sonnet for research and search, opus for reviewers and code workers; or no change. If accepted, edit `.claude/skills/epic-flow/prompts.md`, epic-flow SKILL.md step 2, and the mission-lead worker section; ship.
- Should `scripts/ship.sh --full` send check:plain, build and smoke through `offload` with a short `--timeout`? Recommended: yes (code and gate change).
- Cases ship 2 lead brings its top for accept.

## Traps

- Never `pkill`; resolve the PID. Never grep large trees under `~/work/tmp` (hung 4.5 min).
- A docs-only commit does not deploy; do not name it as the live commit.
- Must not: change a lead's code, files or mission; interrupt a lead mid-turn (use a queued message); copy transcript text out or put a secret in a retro.
- Start a lead: `paseo run --no-wait --json --title "m: X" --workspace wks_9ee462ee5a5dac2a --cwd /home/rocky/dev/easel --mode bypassPermissions --provider claude/claude-opus-5-5 --thinking high "<prompt>"` (`--provider` is required).
- Ignore other projects (create, work) unless asked.

## Start here

1. Read this file and the mission page.
2. Run `git -C ~/dev/easel log --oneline -10` and `git status --short`.
3. Run `paseo ls -g --json` and `ls ~/dev/easel/tasks/`.
