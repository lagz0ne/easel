# stage: a pin on a stage frame while agents write the stage

The chart shows one request that a person pins on a stage frame, while agents write the stage of the canvas. A request add is one SQLite transaction: it reads the stage keys, checks the key and saves, with no step between them. An add on a stage key that the canvas does not have answers `gone` and saves nothing. A stage write never moves a pin: the pin keeps its stage key and its place. A write that drops the key does not change the request, and the stage layer shows it as "frame gone". The model is [models/stage/Pin.tla](models/stage/Pin.tla) with [Pin.cfg](models/stage/Pin.cfg), which sets `KeyCheck = TRUE`. [stage-pin-no-key-check](stage-pin-no-key-check.md) is the same model with no key check, and it breaks.

```mermaid
---
title: "stage: a pin on a stage frame while agents write the stage"
---
stateDiagram-v2
  state "Legend" as legend {
    lg0: setup
    lg1: live
    lg2: gone
  }
  class lg0 tan
  class lg1 blue
  class lg2 yellow
  s0: No request
  s1: No request, the layer shows an old stage
  s2: Pin on its stage frame
  s3: Pin on its stage frame, the agent has it
  s4: Pin on its stage frame, a write dropped the key
  s5: Pin shows frame gone
  s6: Pin on its stage frame, a write dropped the key, the agent has it
  s7: Pin shows frame gone, the agent has it
  [*] --> s0
  s0 --> s1: an agent writes the stage
  s0 --> s2: the person sends a request on a stage frame
  s1 --> s0: an agent writes the stage or the layer reads the stage again
  s1 --> s2: the person sends a request on a stage frame
  s2 --> s0: the person closes the request
  s2 --> s3: an agent claims the request and gets its stage key
  s2 --> s4: an agent writes the stage
  s3 --> s0: the person closes the request
  s3 --> s6: an agent writes the stage
  s2 --> s1: the person closes the request
  s4 --> s1: the person closes the request
  s4 --> s5: the layer reads the stage again
  s4 --> s2: an agent writes the stage
  s4 --> s6: an agent claims the request and gets its stage key
  s5 --> s0: the person closes the request
  s5 --> s7: an agent claims the request and gets its stage key
  s3 --> s1: the person closes the request
  s6 --> s1: the person closes the request
  s6 --> s7: the layer reads the stage again
  s6 --> s3: an agent writes the stage
  s5 --> s1: the person closes the request
  s5 --> s2: the layer reads the stage again
  s7 --> s0: the person closes the request
  s7 --> s1: the person closes the request
  s7 --> s3: the layer reads the stage again
  class s0 tan
  class s1 tan
  class s2 blue
  class s3 blue
  class s4 blue
  class s5 yellow
  class s6 blue
  class s7 yellow
```

| Rule                          | In plain words                                                                                                                                    | Spec line                          |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| `TypeOK`                      | Each value is one that the store, the layer or an agent can hold.                                                                                 | (model)                            |
| `APinKeepsItsPlace`           | A stage write never moves a pin: the request keeps its stage key and its place.                                                                   | SPEC-stage-requests.md, decision 3 |
| `APinOnAGoneKeyShowsGone`     | After the layer reads the stage, a pin on a dropped key shows "frame gone".                                                                       | SPEC-stage-requests.md, decision 3 |
| `AnAddOnAGoneKeySavesNothing` | An add on a stage key that the canvas does not have saves nothing. Breaks with no key check: [stage-pin-no-key-check](stage-pin-no-key-check.md). | SPEC-stage-requests.md, decision 2 |
| `TheAgentGetsTheKeyOfThePin`  | The claim gives the agent the stage key of the pin.                                                                                               | SPEC-stage-requests.md, decision 4 |

## What the model leaves out

- The text, the messages and the client key of the request: [viewer-pin-post](viewer-pin-post.md) has them.
- The base check of a stage write: [stage-write](stage-write.md) has it.
- The agreement of a member request: [starts](starts.md) has it.
- More than one request: each request is the same as this one.
