# stage: a stage write with no base check (expected to break)

Expected to break: this is why `stage.apply` checks the base. This is a what-if, kept as a warning. It is the [stage-write](stage-write.md) model with `BaseCheck = FALSE`: an agent with an old base writes over a stage that it never read, and the write of the other agent is lost. The model is [models/stage/Write.tla](models/stage/Write.tla) with [WriteNoBase.cfg](models/stage/WriteNoBase.cfg). `scripts/statecharts.sh` expects this chart to break, and fails if it ever holds. SPEC-stage.md, decision 13 (`changed`), is the answer.

```mermaid
---
title: "stage: two agents write the stage of one canvas"
---
stateDiagram-v2
  state "Legend" as legend {
    lg0: setup
    lg1: live
    lg2: behind
    lg3: broken
    lg4: Breaks EachRevIsMadeOnTheRevBefore
    lg5: Path to the EachRevIsMadeOnTheRevBefore bug
  }
  class lg0 tan
  class lg1 blue
  class lg2 yellow
  class lg3 pink
  class lg4 breaks
  class lg5 bugPath
  s0: No stage yet
  s1: No stage yet, an agent read the heads
  s2: Stage at a rev, an agent must read the heads again
  s3: Stage at a rev, an agent holds an old rev
  s4: Stage at a rev, each agent holds it
  s5: A write on an old rev changed the stage
  [*] --> s0
  s0 --> s1: the agent reads the heads
  s1 --> s1: the agent reads the heads
  s1 --> s2: a write on the rev now changes the stage
  s1 --> s3: a write on the rev now changes the stage
  s2 --> s4: the agent reads the heads
  s3 --> s4: the agent reads the heads
  s3 --> s5: a write on an old rev changes the stage
  s4 --> s3: a write on the rev now changes the stage
  s5 --> s3: a write on the rev now changes the stage
  classDef breaks fill:#ffecee,stroke:#e72e3b,stroke-width:2.5px,color:#cd2834
  class s0 tan
  class s0 bugPath
  class s1 tan
  class s1 bugPath
  class s2 yellow
  class s3 yellow
  class s3 bugPath
  class s4 blue
  class s5 pink
  class s5 breaks
  class s5 bugPath
```

## Make it again

```sh
scripts/statecharts.sh stage-write-no-base          # rewrite this page's mermaid block in place if it differs
scripts/statecharts.sh --check stage-write-no-base  # change nothing; compare the block and the verdict in charts.tsv
```
