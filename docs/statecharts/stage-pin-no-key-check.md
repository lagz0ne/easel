# stage: a request add with no key check (expected to break)

Expected to break: this is why `request.add` checks the stage key in its transaction. This is a what-if, kept as a warning. It is the [stage-pin](stage-pin.md) model with `KeyCheck = FALSE`: the layer of the person shows an old stage, a write dropped the key, and the add saves a request on a key that is gone. The model is [models/stage/Pin.tla](models/stage/Pin.tla) with [PinNoKeyCheck.cfg](models/stage/PinNoKeyCheck.cfg). `scripts/statecharts.sh` expects this chart to break, and fails if it ever holds. SPEC-stage-requests.md, decision 2, is the answer.

```mermaid
---
title: "stage: a pin on a stage frame while agents write the stage"
---
stateDiagram-v2
  state "Legend" as legend {
    lg0: setup
    lg1: live
    lg2: gone
    lg3: broken
    lg4: Breaks AnAddOnAGoneKeySavesNothing
    lg5: Path to the AnAddOnAGoneKeySavesNothing bug
  }
  class lg0 tan
  class lg1 blue
  class lg2 yellow
  class lg3 pink
  class lg4 breaks
  class lg5 bugPath
  s0: No request
  s1: No request, the layer shows an old stage
  s2: Pin on its stage frame
  s3: Pin on its stage frame, the agent has it
  s4: A request saved on a gone stage key
  s5: Pin on its stage frame, a write dropped the key
  s6: Pin shows frame gone
  s7: Pin on its stage frame, a write dropped the key, the agent has it
  s8: Pin shows frame gone, the agent has it
  [*] --> s0
  s0 --> s1: an agent writes the stage
  s0 --> s2: the person sends a request on a stage frame
  s1 --> s0: an agent writes the stage or the layer reads the stage again
  s1 --> s4: the person sends a request on a stage frame
  s1 --> s2: the person sends a request on a stage frame
  s2 --> s0: the person closes the request
  s2 --> s3: an agent claims the request and gets its stage key
  s2 --> s5: an agent writes the stage
  s3 --> s0: the person closes the request
  s3 --> s7: an agent writes the stage
  s4 --> s1: the person closes the request
  s2 --> s1: the person closes the request
  s5 --> s1: the person closes the request
  s5 --> s6: the layer reads the stage again
  s5 --> s2: an agent writes the stage
  s5 --> s7: an agent claims the request and gets its stage key
  s4 --> s0: the person closes the request
  s6 --> s0: the person closes the request
  s6 --> s8: an agent claims the request and gets its stage key
  s3 --> s1: the person closes the request
  s7 --> s1: the person closes the request
  s7 --> s8: the layer reads the stage again
  s7 --> s3: an agent writes the stage
  s6 --> s1: the person closes the request
  s6 --> s2: the layer reads the stage again
  s8 --> s0: the person closes the request
  s8 --> s1: the person closes the request
  s8 --> s3: the layer reads the stage again
  classDef breaks fill:#ffecee,stroke:#e72e3b,stroke-width:2.5px,color:#cd2834
  class s0 tan
  class s0 bugPath
  class s1 tan
  class s1 bugPath
  class s2 blue
  class s3 blue
  class s4 pink
  class s4 breaks
  class s4 bugPath
  class s5 blue
  class s6 yellow
  class s7 blue
  class s8 yellow
```
