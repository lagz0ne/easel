# stage: a pin while the screen is off the stage (expected to break)

Expected to break: this is why the player turns Request off while the screen shows a state that no frame has. It is the [stage-walk](stage-walk.md) model with `PinOffStage = TRUE`: a pick gives a state with no frame, the screen shows it, and a pin goes on the key of a frame that does not show. The model is [models/stage/Walk.tla](models/stage/Walk.tla) with [WalkPinOffStage.cfg](models/stage/WalkPinOffStage.cfg). `scripts/statecharts.sh` expects this chart to break, and fails if it ever holds. SPEC-stage-walk.md, "same" 5, is the answer.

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
    lg4: broken
    lg5: Breaks APinIsOnTheFrameThatShows
    lg6: Path to the APinIsOnTheFrameThatShows bug
  }
  class lg0 tan
  class lg1 teal
  class lg2 yellow
  class lg3 blue
  class lg4 pink
  class lg5 breaks
  class lg6 bugPath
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
  s33: Walk: frame projects (the first step), the screen shows a state off the stage, a request pin open
  s34: Walk: frame projects (steps: projects-failed, assets, projects)
  s35: Compare: frame assets (steps: projects-failed, assets)
  s36: Walk: frame assets (steps: projects-failed, assets), a request pin open
  s37: Compare: frame projects-failed (the first step), the bar says no frame has the path
  s38: Walk: frame projects-failed (the first step), the bar says no frame has the path, a request pin open
  s39: Compare: frame assets (steps: assets, projects, assets)
  s40: Walk: frame assets (steps: assets, projects, assets), a request pin open
  s41: Compare: frame projects-failed (steps: assets, projects, projects-failed)
  s42: Walk: frame projects-failed (steps: assets, projects, projects-failed), a request pin open
  s43: Compare: frame projects (steps: assets, projects), the bar says no frame has the path
  s44: Compare: frame projects (steps: assets, projects), the screen shows a state off the stage
  s45: Walk: frame projects (steps: assets, projects), the bar says no frame has the path, a request pin open
  s46: Walk: frame projects (steps: assets, projects), the screen shows a state off the stage, a request pin open
  s47: Compare: frame projects (steps: projects, assets, projects)
  s48: Walk: frame projects (steps: projects, assets, projects), a request pin open
  s49: Compare: frame assets (steps: projects, projects-failed, assets)
  s50: Walk: frame assets (steps: projects, projects-failed, assets), a request pin open
  s51: Compare: frame projects-failed (steps: projects, projects-failed), the bar says no frame has the path
  s52: Walk: frame projects-failed (steps: projects, projects-failed), the bar says no frame has the path, a request pin open
  s53: Compare: frame projects (steps: projects-failed, assets, projects)
  s54: Walk: frame projects (steps: projects-failed, assets, projects), a request pin open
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
  s12 --> s33: a press on the frame in the request mode
  s13 --> s0: Close or Escape: the walk ends
  s13 --> s3: Back
  s13 --> s34: a link click in the frame: projects
  s13 --> s35: Compare
  s13 --> s36: a press on the frame in the request mode
  s14 --> s0: Close
  s14 --> s3: Compare or Escape: Compare ends
  s15 --> s0: Close or Escape: the walk ends
  s15 --> s3: Back
  s15 --> s13: a link click in the frame: assets
  s15 --> s37: Compare
  s15 --> s38: a press on the frame in the request mode
  s16 --> s3: Escape: the pin closes or Send
  s17 --> s0: Close or Escape: the walk ends
  s17 --> s4: Back
  s17 --> s39: Compare
  s17 --> s40: a press on the frame in the request mode
  s18 --> s0: Close or Escape: the walk ends
  s18 --> s4: Back
  s18 --> s41: Compare
  s18 --> s42: a press on the frame in the request mode
  s19 --> s0: Close
  s19 --> s4: Compare or Escape: Compare ends
  s20 --> s0: Close or Escape: the walk ends
  s20 --> s1: Back
  s20 --> s17: a link click in the frame: assets
  s20 --> s18: a pick: state projects-failed
  s20 --> s22: a pick of a state with no frame
  s20 --> s43: Compare
  s20 --> s45: a press on the frame in the request mode
  s21 --> s4: Escape: the pin closes or Send
  s22 --> s0: Close or Escape: the walk ends
  s22 --> s1: Back
  s22 --> s17: a link click in the frame: assets
  s22 --> s20: a link click to a path with no frame
  s22 --> s44: Compare
  s22 --> s46: a press on the frame in the request mode
  s23 --> s0: Close or Escape: the walk ends
  s23 --> s7: Back
  s23 --> s47: Compare
  s23 --> s48: a press on the frame in the request mode
  s24 --> s0: Close
  s24 --> s7: Compare or Escape: Compare ends
  s25 --> s7: Escape: the pin closes or Send
  s26 --> s0: Close or Escape: the walk ends
  s26 --> s8: Back
  s26 --> s49: Compare
  s26 --> s50: a press on the frame in the request mode
  s27 --> s0: Close
  s27 --> s8: Compare or Escape: Compare ends
  s28 --> s0: Close or Escape: the walk ends
  s28 --> s2: Back
  s28 --> s26: a link click in the frame: assets
  s28 --> s51: Compare
  s28 --> s52: a press on the frame in the request mode
  s29 --> s8: Escape: the pin closes or Send
  s30 --> s0: Close
  s30 --> s10: Compare or Escape: Compare ends
  s31 --> s0: Close
  s31 --> s12: Compare or Escape: Compare ends
  s32 --> s10: Escape: the pin closes or Send
  s33 --> s12: Escape: the pin closes or Send
  s34 --> s0: Close or Escape: the walk ends
  s34 --> s13: Back
  s34 --> s53: Compare
  s34 --> s54: a press on the frame in the request mode
  s35 --> s0: Close
  s35 --> s13: Compare or Escape: Compare ends
  s36 --> s13: Escape: the pin closes or Send
  s37 --> s0: Close
  s37 --> s15: Compare or Escape: Compare ends
  s38 --> s15: Escape: the pin closes or Send
  s39 --> s0: Close
  s39 --> s17: Compare or Escape: Compare ends
  s40 --> s17: Escape: the pin closes or Send
  s41 --> s0: Close
  s41 --> s18: Compare or Escape: Compare ends
  s42 --> s18: Escape: the pin closes or Send
  s43 --> s0: Close
  s43 --> s20: Compare or Escape: Compare ends
  s44 --> s0: Close
  s44 --> s22: Compare or Escape: Compare ends
  s45 --> s20: Escape: the pin closes or Send
  s46 --> s22: Escape: the pin closes or Send
  s47 --> s0: Close
  s47 --> s23: Compare or Escape: Compare ends
  s48 --> s23: Escape: the pin closes or Send
  s49 --> s0: Close
  s49 --> s26: Compare or Escape: Compare ends
  s50 --> s26: Escape: the pin closes or Send
  s51 --> s0: Close
  s51 --> s28: Compare or Escape: Compare ends
  s52 --> s28: Escape: the pin closes or Send
  s53 --> s0: Close
  s53 --> s34: Compare or Escape: Compare ends
  s54 --> s34: Escape: the pin closes or Send
  classDef breaks fill:#ffecee,stroke:#e72e3b,stroke-width:2.5px,color:#cd2834
  class s0 tan
  class s0 bugPath
  class s1 teal
  class s2 teal
  class s2 bugPath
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
  class s12 bugPath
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
  class s33 pink
  class s33 breaks
  class s33 bugPath
  class s34 teal
  class s35 yellow
  class s36 blue
  class s37 yellow
  class s38 blue
  class s39 yellow
  class s40 blue
  class s41 yellow
  class s42 blue
  class s43 yellow
  class s44 yellow
  class s45 blue
  class s46 pink
  class s46 breaks
  class s47 yellow
  class s48 blue
  class s49 yellow
  class s50 blue
  class s51 yellow
  class s52 blue
  class s53 yellow
  class s54 blue
```
