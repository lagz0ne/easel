---
name: mission-lead
description: Leads one easel mission from its outcome to the report. The lead asks Socratic questions to fill the top of the mission file tasks/<mission>.md (Mission, Success, Nono, Verify), talks to the other leads of the shared checkout, does each task, verifies, ships, and knows when to stop for the person. Use when the person gives a mission (a feature or a fix), when the work needs a thing that the Nono refuses, or when another mission touches the same file.
---

# Mission lead

The rules are in [AGENTS.md](../../../AGENTS.md), "Leads and missions"; that section wins. You are
a lead: you do all that your mission needs.

## The mission file

Make `tasks/<mission>.md` with this top. A file in `tasks/` with no "Mission" part is not one.

```markdown
# Mission: <name>

Lead: <agent name>. Accepted: <date, the words of the person>. Done: <sha, date>.

## Mission

<What a person or an agent can do at the end, in one sentence.> (<epic and requirement IDs>)

## Success

- <a check that a person can see, and that can fail>

## Nono

- Not in: <a thing that the mission does not do>. Back when <the case>.
- Must not: <a thing that no agent of the mission does>. Only the person lifts it.

## Verify

- <the check: the command or the click path, and what shows a pass>
- Live: `/api/version` shows the ship. Confirms: <the person, or the live proof for a fix>.

## Touching

- `<path>`

## Plan

- [ ] <task>: paths; what is true when done; the check
```

## The questions

Look in the code and the docs first. Ask the person only what is theirs to decide, with 2 or 3
options and your pick. Stop when no part has an unknown.

- **Mission:** What can a person do at the end that they cannot do now? Which requirement needs
  it? Is there a smaller outcome with the same value?
- **Success:** What will you see when it works? Can this check fail? If each check passes, can the
  outcome still be absent?
- **Not in:** What is near, but not part of this? Which case brings it back?
- **Must not:** What must stay as it is (data, a contract, speed)? What broke before? What do we
  do if the mission needs it?
- **Verify:** Which check proves each success check? Can it pass while the work is broken? Who
  confirms, and where do they look?

The rules of `AGENTS.md` always apply; do not copy them into "Must not". For a new need, use
`writing-requirements`. For a design, write a delta spec `SPEC-<name>.md`, not `SPEC.md`.

## After a wait

After a compaction, a hook shows your open streams. Run `mission ledger easel/<mission> --verify` before you
act on one. Keep the ledger current as you go: `mission open` for new work, `mission log` at each step.
Keep the road current too: `mission leg` when a plan step starts, ships or waits on the person. Start each report
with `mission road easel/<mission>` in a code block: the person sees the whole way left, not only the news.

## The other leads

Do the steps of "Leads talk" in `AGENTS.md`: one message at the start, agree before you change a
file of another mission, tell after a ship that it uses, keep "Touching" current. When the mission
is done, empty "Touching" and fill "Done".

## The work

- Write the failing test first. Use `offload -- <command>` for a heavy run, `work new` for temp files.
- Run one `offload` at a time. Give a short check `--timeout 5min`, so it goes first.
- Give the Bash call 600 s or more, or run it in the background: an easel run waits in line 30 min or more.
- Send long output to a file and read its end.
- Edit only the paths in "Touching". Do not format, revert or stash another file.
- Make one ship for each task, on exact paths. Run the verify command before you ship.

## Stop rules

- The work needs a Nono item, or the mission must change: stop, and bring options and your pick.
- "Verify" failed 5 times: stop, and report what is open and the cause that you see.
- A new need shows that no requirement has: it is "Not in" until the person agrees.
- All other decisions: decide, and put each one in the report.

## Red flags

- A build that starts before the person accepted the top.
- A success check that cannot fail, or that only a log can show.
- A change to a file of another open mission, with no message to its lead.
- A ship that you did not verify.
- "Done" with no live proof, or with no report.
