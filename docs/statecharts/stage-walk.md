# stage: the person walks the stage frames in the walk player

The chart follows one tab while the person walks the stage frames of a canvas in the walk player ([SPEC-stage-walk](../../SPEC-stage-walk.md), design B). It has three frames: `projects`, `projects-failed` (the screen projects in the state failed) and `assets`. The screen projects has a link to the path of assets and a link to `/help`, which no frame has. The screen assets has a link to the path of projects. In the frame `projects`, a call waits: the pick `failed` has a frame, and the pick `empty` has none. A link click posts `go`: the player shows the frame of that path, or keeps the step and says that no frame has the path. A pick posts the new state: the player shows its frame, or keeps the step and says that the state is off the stage. Compare shows the frame of the step in each variant. Request opens a pin on the frame that shows. Escape closes the pin first, then Compare, then the walk. The model is [models/stage/Walk.tla](models/stage/Walk.tla) with [Walk.cfg](models/stage/Walk.cfg) (`PinOffStage = FALSE`). A walk has at most 3 steps in the model.

```mermaid
---
title: "stage: the person walks the stage frames in the walk player"
---
stateDiagram-v2
  state "Legend" as legend {
    lg0: canvas
    lg1: walk
    lg2: compare
    lg3: request
  }
  class lg0 tan
  class lg1 teal
  class lg2 yellow
  class lg3 blue
  s0: The stage
  s1: Walk: frame assets (the first step)
  s2: Walk: frame projects (the first step)
  s3: Walk: frame projects-failed (the first step)
  s4: Walk: frame projects (steps: assets, projects)
  s5: Compare: frame assets (the first step)
  s6: Walk: frame assets (the first step), a request pin open
  s7: Walk: frame assets (steps: projects, assets)
  s8: Walk: frame projects-failed (steps: projects, projects-failed)
  s9: Compare: frame projects (the first step)
  s10: Walk: frame projects (the first step), the bar says no frame has the path
  s11: Walk: frame projects (the first step), a request pin open
  s12: Walk: frame projects (the first step), the screen shows a state off the stage
  s13: Walk: frame assets (steps: projects-failed, assets)
  s14: Compare: frame projects-failed (the first step)
  s15: Walk: frame projects-failed (the first step), the bar says no frame has the path
  s16: Walk: frame projects-failed (the first step), a request pin open
  s17: Walk: frame assets (steps: assets, projects, assets)
  s18: Walk: frame projects-failed (steps: assets, projects, projects-failed)
  s19: Compare: frame projects (steps: assets, projects)
  s20: Walk: frame projects (steps: assets, projects), the bar says no frame has the path
  s21: Walk: frame projects (steps: assets, projects), a request pin open
  s22: Walk: frame projects (steps: assets, projects), the screen shows a state off the stage
  s23: Walk: frame projects (steps: projects, assets, projects)
  s24: Compare: frame assets (steps: projects, assets)
  s25: Walk: frame assets (steps: projects, assets), a request pin open
  s26: Walk: frame assets (steps: projects, projects-failed, assets)
  s27: Compare: frame projects-failed (steps: projects, projects-failed)
  s28: Walk: frame projects-failed (steps: projects, projects-failed), the bar says no frame has the path
  s29: Walk: frame projects-failed (steps: projects, projects-failed), a request pin open
  s30: Compare: frame projects (the first step), the bar says no frame has the path
  s31: Compare: frame projects (the first step), the screen shows a state off the stage
  s32: Walk: frame projects (the first step), the bar says no frame has the path, a request pin open
  s33: Walk: frame projects (steps: projects-failed, assets, projects)
  s34: Compare: frame assets (steps: projects-failed, assets)
  s35: Walk: frame assets (steps: projects-failed, assets), a request pin open
  s36: Compare: frame projects-failed (the first step), the bar says no frame has the path
  s37: Walk: frame projects-failed (the first step), the bar says no frame has the path, a request pin open
  s38: Compare: frame assets (steps: assets, projects, assets)
  s39: Walk: frame assets (steps: assets, projects, assets), a request pin open
  s40: Compare: frame projects-failed (steps: assets, projects, projects-failed)
  s41: Walk: frame projects-failed (steps: assets, projects, projects-failed), a request pin open
  s42: Compare: frame projects (steps: assets, projects), the bar says no frame has the path
  s43: Compare: frame projects (steps: assets, projects), the screen shows a state off the stage
  s44: Walk: frame projects (steps: assets, projects), the bar says no frame has the path, a request pin open
  s45: Compare: frame projects (steps: projects, assets, projects)
  s46: Walk: frame projects (steps: projects, assets, projects), a request pin open
  s47: Compare: frame assets (steps: projects, projects-failed, assets)
  s48: Walk: frame assets (steps: projects, projects-failed, assets), a request pin open
  s49: Compare: frame projects-failed (steps: projects, projects-failed), the bar says no frame has the path
  s50: Walk: frame projects-failed (steps: projects, projects-failed), the bar says no frame has the path, a request pin open
  s51: Compare: frame projects (steps: projects-failed, assets, projects)
  s52: Walk: frame projects (steps: projects-failed, assets, projects), a request pin open
  [*] --> s0
  s0 --> s1: Walk on the frame assets
  s0 --> s2: Walk on the frame projects
  s0 --> s3: Walk on the frame projects-failed
  s1 --> s0: Close or Escape: the walk ends
  s1 --> s4: a link click in the frame: projects
  s1 --> s5: Compare
  s1 --> s6: a press on the frame in the request mode
  s2 --> s0: Close or Escape: the walk ends
  s2 --> s7: a link click in the frame: assets
  s2 --> s8: a pick: state projects-failed
  s2 --> s9: Compare
  s2 --> s10: a link click to a path with no frame
  s2 --> s11: a press on the frame in the request mode
  s2 --> s12: a pick of a state with no frame
  s3 --> s0: Close or Escape: the walk ends
  s3 --> s13: a link click in the frame: assets
  s3 --> s14: Compare
  s3 --> s15: a link click to a path with no frame
  s3 --> s16: a press on the frame in the request mode
  s4 --> s0: Close or Escape: the walk ends
  s4 --> s1: Back
  s4 --> s17: a link click in the frame: assets
  s4 --> s18: a pick: state projects-failed
  s4 --> s19: Compare
  s4 --> s20: a link click to a path with no frame
  s4 --> s21: a press on the frame in the request mode
  s4 --> s22: a pick of a state with no frame
  s5 --> s0: Close
  s5 --> s1: Compare or Escape: Compare ends
  s6 --> s1: Escape: the pin closes or Send
  s7 --> s0: Close or Escape: the walk ends
  s7 --> s2: Back
  s7 --> s23: a link click in the frame: projects
  s7 --> s24: Compare
  s7 --> s25: a press on the frame in the request mode
  s8 --> s0: Close or Escape: the walk ends
  s8 --> s2: Back
  s8 --> s26: a link click in the frame: assets
  s8 --> s27: Compare
  s8 --> s28: a link click to a path with no frame
  s8 --> s29: a press on the frame in the request mode
  s9 --> s0: Close
  s9 --> s2: Compare or Escape: Compare ends
  s10 --> s0: Close or Escape: the walk ends
  s10 --> s2: Back
  s10 --> s7: a link click in the frame: assets
  s10 --> s8: a pick: state projects-failed
  s10 --> s12: a pick of a state with no frame
  s10 --> s30: Compare
  s10 --> s32: a press on the frame in the request mode
  s11 --> s2: Escape: the pin closes or Send
  s12 --> s0: Close or Escape: the walk ends
  s12 --> s2: Back
  s12 --> s7: a link click in the frame: assets
  s12 --> s10: a link click to a path with no frame
  s12 --> s31: Compare
  s13 --> s0: Close or Escape: the walk ends
  s13 --> s3: Back
  s13 --> s33: a link click in the frame: projects
  s13 --> s34: Compare
  s13 --> s35: a press on the frame in the request mode
  s14 --> s0: Close
  s14 --> s3: Compare or Escape: Compare ends
  s15 --> s0: Close or Escape: the walk ends
  s15 --> s3: Back
  s15 --> s13: a link click in the frame: assets
  s15 --> s36: Compare
  s15 --> s37: a press on the frame in the request mode
  s16 --> s3: Escape: the pin closes or Send
  s17 --> s0: Close or Escape: the walk ends
  s17 --> s4: Back
  s17 --> s38: Compare
  s17 --> s39: a press on the frame in the request mode
  s18 --> s0: Close or Escape: the walk ends
  s18 --> s4: Back
  s18 --> s40: Compare
  s18 --> s41: a press on the frame in the request mode
  s19 --> s0: Close
  s19 --> s4: Compare or Escape: Compare ends
  s20 --> s0: Close or Escape: the walk ends
  s20 --> s1: Back
  s20 --> s17: a link click in the frame: assets
  s20 --> s18: a pick: state projects-failed
  s20 --> s22: a pick of a state with no frame
  s20 --> s42: Compare
  s20 --> s44: a press on the frame in the request mode
  s21 --> s4: Escape: the pin closes or Send
  s22 --> s0: Close or Escape: the walk ends
  s22 --> s1: Back
  s22 --> s17: a link click in the frame: assets
  s22 --> s20: a link click to a path with no frame
  s22 --> s43: Compare
  s23 --> s0: Close or Escape: the walk ends
  s23 --> s7: Back
  s23 --> s45: Compare
  s23 --> s46: a press on the frame in the request mode
  s24 --> s0: Close
  s24 --> s7: Compare or Escape: Compare ends
  s25 --> s7: Escape: the pin closes or Send
  s26 --> s0: Close or Escape: the walk ends
  s26 --> s8: Back
  s26 --> s47: Compare
  s26 --> s48: a press on the frame in the request mode
  s27 --> s0: Close
  s27 --> s8: Compare or Escape: Compare ends
  s28 --> s0: Close or Escape: the walk ends
  s28 --> s2: Back
  s28 --> s26: a link click in the frame: assets
  s28 --> s49: Compare
  s28 --> s50: a press on the frame in the request mode
  s29 --> s8: Escape: the pin closes or Send
  s30 --> s0: Close
  s30 --> s10: Compare or Escape: Compare ends
  s31 --> s0: Close
  s31 --> s12: Compare or Escape: Compare ends
  s32 --> s10: Escape: the pin closes or Send
  s33 --> s0: Close or Escape: the walk ends
  s33 --> s13: Back
  s33 --> s51: Compare
  s33 --> s52: a press on the frame in the request mode
  s34 --> s0: Close
  s34 --> s13: Compare or Escape: Compare ends
  s35 --> s13: Escape: the pin closes or Send
  s36 --> s0: Close
  s36 --> s15: Compare or Escape: Compare ends
  s37 --> s15: Escape: the pin closes or Send
  s38 --> s0: Close
  s38 --> s17: Compare or Escape: Compare ends
  s39 --> s17: Escape: the pin closes or Send
  s40 --> s0: Close
  s40 --> s18: Compare or Escape: Compare ends
  s41 --> s18: Escape: the pin closes or Send
  s42 --> s0: Close
  s42 --> s20: Compare or Escape: Compare ends
  s43 --> s0: Close
  s43 --> s22: Compare or Escape: Compare ends
  s44 --> s20: Escape: the pin closes or Send
  s45 --> s0: Close
  s45 --> s23: Compare or Escape: Compare ends
  s46 --> s23: Escape: the pin closes or Send
  s47 --> s0: Close
  s47 --> s26: Compare or Escape: Compare ends
  s48 --> s26: Escape: the pin closes or Send
  s49 --> s0: Close
  s49 --> s28: Compare or Escape: Compare ends
  s50 --> s28: Escape: the pin closes or Send
  s51 --> s0: Close
  s51 --> s33: Compare or Escape: Compare ends
  s52 --> s33: Escape: the pin closes or Send
  class s0 tan
  class s1 teal
  class s2 teal
  class s3 teal
  class s4 teal
  class s5 yellow
  class s6 blue
  class s7 teal
  class s8 teal
  class s9 yellow
  class s10 teal
  class s11 blue
  class s12 teal
  class s13 teal
  class s14 yellow
  class s15 teal
  class s16 blue
  class s17 teal
  class s18 teal
  class s19 yellow
  class s20 teal
  class s21 blue
  class s22 teal
  class s23 teal
  class s24 yellow
  class s25 blue
  class s26 teal
  class s27 yellow
  class s28 teal
  class s29 blue
  class s30 yellow
  class s31 yellow
  class s32 blue
  class s33 teal
  class s34 yellow
  class s35 blue
  class s36 yellow
  class s37 blue
  class s38 yellow
  class s39 blue
  class s40 yellow
  class s41 blue
  class s42 yellow
  class s43 yellow
  class s44 blue
  class s45 yellow
  class s46 blue
  class s47 yellow
  class s48 blue
  class s49 yellow
  class s50 blue
  class s51 yellow
  class s52 blue
```

| Rule                           | In plain words                                                                                                                                                  | Spec line                    |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| `TypeOK`                       | Each value is one that the player can hold. The trail is empty only on the stage.                                                                               | (model)                      |
| `EachStepFollowsTheStepBefore` | Each step is the target of a link or a pick in the frame of the step before: each move comes from the code.                                                     | SPEC-stage-walk.md, need 1   |
| `BackShowsTheStepBefore`       | Back shows the frame of the step before.                                                                                                                        | SPEC-stage-walk.md, design B |
| `NoFrameKeepsTheStep`          | A link or a pick with no frame keeps the step, and the bar says so.                                                                                             | SPEC-stage-walk.md, design B |
| `APinIsOnTheFrameThatShows`    | A pin opens only while the screen shows the state of the frame of the step. Breaks with no such check: [stage-walk-pin-off-stage](stage-walk-pin-off-stage.md). | SPEC-stage-walk.md, same 5   |
| `APinStaysOnItsFrame`          | While a pin is open, no step changes the frame.                                                                                                                 | SPEC-stage-walk.md, same 5   |
| `CompareKeepsTheStep`          | While Compare shows, no step changes.                                                                                                                           | SPEC-stage-walk.md, need 2   |

## What the model leaves out

- The text and the send of the request: [stage-pin](stage-pin.md) and [viewer-pin-post](viewer-pin-post.md) have them.
- A stage write while the player shows: the player reads the frames again, and [stage-pin](stage-pin.md) shows a gone key.
- More frames, links and variants: each one is the same as these.
