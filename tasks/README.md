# Missions of easel

A mission file is `tasks/<slug>.md` (`AGENTS.md`, "Leads and missions"). The handoff file of a
mission is `docs/handoff/<slug>.md`. A handoff file can have a name that is not the slug. This file does not show the live state of the leads: run
`mission status` for it. When a handoff file exists, start a lead with `mission start easel/<slug>`.
Else, start it with `mission new easel/<slug> "<goal>"`.

## Open

Only these missions are open (cleanup of 2026-11-30). Start no other work before the person picks it.

| Mission                       | Goal                                                                                     | Next step                                                                        | Handoff                                                       |
| ----------------------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| [fast-open](fast-open.md)     | A new browser shows each frame in view of a canvas page in 2 s, also on a cold open.     | Ship T2 (draw ahead) from the checkout, or drop it.                              | [fast-open](../docs/handoff/fast-open.md)                     |
| [texts-speed](texts-speed.md) | The page Texts opens and finds a text with no wait, also with 10 times more texts.       | Ship T2 (the virtual list and the store of texts) from the checkout, or drop it. | [texts-speed](../docs/handoff/texts-speed.md)                 |
| [dark-look](dark-look.md)     | Each frame with the theme `dark` shows the dark look B, "lifted grey".                   | Step 4 waits for the pick of the person: A, B or C.                              | [dark-look-b](../docs/handoff/dark-look-b.md)                 |
| [observe](observe.md)         | Learn from all easel sessions, and make the next work faster, cheaper and more correct.  | Paused. Item 8 lists the open points for the resume.                             | [observe-and-improve](../docs/handoff/observe-and-improve.md) |
| [stage](stage.md)             | An agent writes the IA of a product as Tinker code, and easel shows it on a stage layer. | T0: SPEC-stage.md and the requirement.                                           | none                                                          |

## Done

| Mission                                 | Goal                                                                                     | Handoff                                                       |
| --------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| [queue-moves](queue-moves.md)           | The SQL and the TLA+ model of the request card come from one typed table in `src/queue`. | [queue-moves](../docs/handoff/queue-moves.md)                 |
| [cases-ship-2](cases-ship-2.md)         | One click changes a case group between the spread view and the stack view.               | [cases-ship-2](../docs/handoff/cases-ship-2.md)               |
| [cases](cases.md)                       | Each named case of a screen shows as its own frame, next to the screen.                  | none                                                          |
| [tinker-packages](tinker-packages.md)   | Each script, adapter and setting of easel is a Tinker unit, with a span and a tag.       | [tinker-packages](../docs/handoff/tinker-packages.md)         |
| [tests-under-load](tests-under-load.md) | A gate gives the same result at a load of 25 as at a load of 2.                          | [tests-under-load](../docs/handoff/tests-under-load.md)       |
| tinker-bump-0-34-11                     | Bump @tinkered/* to 0.34.11. Tinker 0.36.4 (48f50ab) replaced it.                        | [tinker-bump-0-34-11](../docs/handoff/tinker-bump-0-34-11.md) |
| design-loop                             | The design loop requests product#27, #29, #30, #31. Each request is resolved.            | [design-loop](../docs/handoff/design-loop.md)                 |

## Not missions

- [backlog.md](backlog.md): the items that wait, each with the case that brings it back. North
  star "as designed" (NS-1) and the frame type check POC (FT-1) wait there.
- [plan.md](plan.md): the old shared plan of Round 1 (`mcp` and `speed`). It is a record only.
- [todo.md](todo.md): the old task list of Round 1 (`mcp`, `speed`, `mcp-auth`). It is a record only.
