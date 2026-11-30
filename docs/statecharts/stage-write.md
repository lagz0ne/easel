# stage: two agents write the stage of one canvas

The chart shows the stage of one canvas while two agents read its heads and write it. A stage write is one SQLite transaction: it reads the stage rev, checks the base, the dropped stage keys and the change, and writes, with no step between them. A write on an old base answers `changed` and writes nothing. A write with no change answers `same`, and the rev stays. A write that drops a stage key with no `--allow-drop` answers `keyGone`. The model is [models/stage/Write.tla](models/stage/Write.tla) with [Write.cfg](models/stage/Write.cfg), which sets `BaseCheck = TRUE`. [stage-write-no-base](stage-write-no-base.md) is the same model with no base check, and it breaks.

```mermaid
---
title: "stage: two agents write the stage of one canvas"
---
stateDiagram-v2
  state "Legend" as legend {
    lg0: setup
    lg1: live
    lg2: behind
  }
  class lg0 tan
  class lg1 blue
  class lg2 yellow
  s0: No stage yet
  s1: No stage yet, an agent read the heads
  s2: Stage at a rev, an agent must read the heads again
  s3: Stage at a rev, an agent holds an old rev
  s4: Stage at a rev, each agent holds it
  [*] --> s0
  s0 --> s1: the agent reads the heads
  s1 --> s2: a write on the rev now changes the stage
  s1 --> s3: a write on the rev now changes the stage
  s2 --> s4: the agent reads the heads
  s3 --> s2: a write on an old rev answers changed, nothing written
  s3 --> s4: the agent reads the heads
  s4 --> s3: a write on the rev now changes the stage
  class s0 tan
  class s1 tan
  class s2 yellow
  class s3 yellow
  class s4 blue
```

| Rule                            | In plain words                                                                                                                                                                 | Spec line                              |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------- |
| `TypeOK`                        | Each value is one that the store or an agent can hold.                                                                                                                         | (model)                                |
| `EachRevIsMadeOnTheRevBefore`   | Each rev is made by a write on the rev before it, so a write on an old base never changes the stage. Breaks with no base check: [stage-write-no-base](stage-write-no-base.md). | SPEC-stage.md, decision 13 (`changed`) |
| `AWriteWithNoChangeKeepsTheRev` | A write with no change keeps the rev.                                                                                                                                          | SPEC-stage.md, decision 13 (`same`)    |
| `EachChangeRaisesTheRevByOne`   | Each change of the stage raises the rev by one.                                                                                                                                | SPEC-stage.md, decision 13 (`applied`) |
| `AKeyLeavesOnlyWithAllowDrop`   | A stage key leaves the stage only by a write with `--allow-drop`.                                                                                                              | SPEC-stage.md, decision 13 (`keyGone`) |
| `NoDeadlock`                    | There is always a next step.                                                                                                                                                   | (model)                                |

## What the model leaves out

- More than two stage keys, two looks and two agents: each one acts the same, and two agents are enough for a race.
- Revs past 3: the model stops writing there.
- The modules (`noModule`, `badModule`) and the canvas (`noCanvas`): each refusal writes nothing, as `changed` does.
- The board: the cells change after the transaction, from the rows that it wrote (tests/stage.test.ts).

## Steps the chart hides

- "the end": the rev is 3 and the model stops. It is the bound, not the product.
- A write that answers `same` or `keyGone` changes nothing, so it is no step.

## Make it again

```sh
scripts/statecharts.sh stage-write          # rewrite this page's mermaid block in place if it differs
scripts/statecharts.sh --check stage-write  # change nothing; compare the block and the verdict in charts.tsv
```
