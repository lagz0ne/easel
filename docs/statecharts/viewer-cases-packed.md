# cases: a stack view that packs the case group

This chart has the model of [viewer-cases](viewer-cases.md) with
[ViewerCasesPacked.cfg](models/cases/ViewerCasesPacked.cfg) (`StackPacks = TRUE`): the stack
view packs the group, so the section gets a smaller box and the frame `other` moves up. TLC
finds that `EachBoxIsTheBoxOfTheServer` breaks in 1 step, and stops there:

1. Both tabs show the spread view, and each box is at the place of the server.
2. A click on `Stack` in one tab. The section and the frame `other` get a new place.

So the stack view hides the case frames only, and each other box keeps the place of the server
(SPEC-cases.md decision 6, X14).

```mermaid
---
title: "cases: the spread view and the stack view of a case group in two tabs, and a new request"
---
stateDiagram-v2
  direction LR
  state "Legend" as legend {
    lg0: Breaks EachBoxIsTheBoxOfTheServer
    lg1: Path to the EachBoxIsTheBoxOfTheServer or NoBoxMoves bug
  }
  class lg0 breaks
  class lg1 bugPath
  state "At the same time" as all {
    state "Tab a" as r0 {
      s0: spread, values that are no case#59; no textbox
      s1: spread, the case empty#59; no textbox
      s2: stack, the case empty#59; no textbox
      s3: spread, the case many#59; no textbox
      s4: spread, values that are no case#59; a textbox on the frame case empty
      s5: spread, values that are no case#59; a textbox on the frame case many
      s6: spread, values that are no case#59; a textbox on the frame source
      s7: spread, the case empty#59; a textbox on the frame case empty
      s8: spread, the case empty#59; a textbox on the frame case many
      s9: spread, the case empty#59; a textbox on the frame source
      s10: stack, the case empty#59; a textbox on the frame case empty
      s11: spread, the case many#59; a textbox on the frame case empty
      s12: spread, the case many#59; a textbox on the frame case many
      s13: spread, the case many#59; a textbox on the frame source
      s14: stack, the case many#59; no textbox
      s15: stack, values that are no case#59; no textbox
      s16: stack, the case many#59; a textbox on the frame case many
      s17: stack, values that are no case#59; a textbox on the frame source, with the text: not a case
      [*] --> s0
      s0 --> s1: a change in Data or a switch
      s0 --> s2: Stack: the values of the first case
      s0 --> s3: a change in Data or a switch
      s0 --> s4: a click on a frame in the request mode
      s0 --> s5: a click on a frame in the request mode
      s0 --> s6: a click on a frame in the request mode
      s1 --> s0: a change in Data or a switch
      s1 --> s0: an open of the address of the other tab [when spread, values that are no case]
      s1 --> s2: Stack: the values of the first case
      s1 --> s3: a change in Data or a switch
      s1 --> s7: a click on a frame in the request mode
      s1 --> s8: a click on a frame in the request mode
      s1 --> s9: a click on a frame in the request mode
      s2 --> s0: an open of the address of the other tab [when spread, values that are no case]
      s2 --> s1: Spread
      s2 --> s10: a click on a frame in the request mode
      s2 --> s14: a change in Data or a switch or a click on a row of Cases
      s2 --> s15: a change in Data or a switch
      s3 --> s0: a change in Data or a switch
      s3 --> s0: an open of the address of the other tab [when spread, values that are no case]
      s3 --> s1: a change in Data or a switch
      s3 --> s2: Stack: the values of the first case
      s3 --> s11: a click on a frame in the request mode
      s3 --> s12: a click on a frame in the request mode
      s3 --> s13: a click on a frame in the request mode
      s0 --> s1: an open of the address of the other tab [when spread, the case empty]
      s0 --> s2: an open of the address of the other tab [when stack, the case empty]
      s0 --> s3: an open of the address of the other tab [when spread, the case many]
      s4 --> s0: send or cancel
      s4 --> s5: a click on a frame with the textbox open: the pin moves
      s4 --> s6: a click on a frame with the textbox open: the pin moves
      s5 --> s0: send or cancel
      s5 --> s4: a click on a frame with the textbox open: the pin moves
      s5 --> s6: a click on a frame with the textbox open: the pin moves
      s6 --> s0: send or cancel
      s6 --> s4: a click on a frame with the textbox open: the pin moves
      s6 --> s5: a click on a frame with the textbox open: the pin moves
      s1 --> s2: an open of the address of the other tab [when stack, the case empty]
      s2 --> s1: an open of the address of the other tab [when spread, the case empty]
      s1 --> s3: an open of the address of the other tab [when spread, the case many]
      s2 --> s3: an open of the address of the other tab [when spread, the case many]
      s7 --> s1: send or cancel
      s7 --> s8: a click on a frame with the textbox open: the pin moves
      s7 --> s9: a click on a frame with the textbox open: the pin moves
      s8 --> s1: send or cancel
      s8 --> s7: a click on a frame with the textbox open: the pin moves
      s8 --> s9: a click on a frame with the textbox open: the pin moves
      s9 --> s1: send or cancel
      s9 --> s7: a click on a frame with the textbox open: the pin moves
      s9 --> s8: a click on a frame with the textbox open: the pin moves
      s10 --> s2: send or cancel
      s3 --> s1: an open of the address of the other tab [when spread, the case empty]
      s3 --> s2: an open of the address of the other tab [when stack, the case empty]
      s11 --> s3: send or cancel
      s11 --> s12: a click on a frame with the textbox open: the pin moves
      s11 --> s13: a click on a frame with the textbox open: the pin moves
      s12 --> s3: send or cancel
      s12 --> s11: a click on a frame with the textbox open: the pin moves
      s12 --> s13: a click on a frame with the textbox open: the pin moves
      s13 --> s3: send or cancel
      s13 --> s11: a click on a frame with the textbox open: the pin moves
      s13 --> s12: a click on a frame with the textbox open: the pin moves
      s14 --> s0: an open of the address of the other tab [when spread, values that are no case]
      s14 --> s2: a change in Data or a switch or a click on a row of Cases
      s14 --> s3: Spread
      s14 --> s15: a change in Data or a switch
      s14 --> s16: a click on a frame in the request mode
      s0 --> s14: an open of the address of the other tab [when stack, the case many]
      s0 --> s15: an open of the address of the other tab [when stack, values that are no case]
      s15 --> s0: Spread
      s15 --> s0: an open of the address of the other tab [when spread, values that are no case]
      s15 --> s2: a change in Data or a switch or a click on a row of Cases
      s15 --> s14: a change in Data or a switch or a click on a row of Cases
      s15 --> s17: a click on a frame in the request mode
      s1 --> s14: an open of the address of the other tab [when stack, the case many]
      s2 --> s14: an open of the address of the other tab [when stack, the case many]
      s1 --> s15: an open of the address of the other tab [when stack, values that are no case]
      s2 --> s15: an open of the address of the other tab [when stack, values that are no case]
      s14 --> s1: an open of the address of the other tab [when spread, the case empty]
      s14 --> s2: an open of the address of the other tab [when stack, the case empty]
      s3 --> s14: an open of the address of the other tab [when stack, the case many]
      s14 --> s3: an open of the address of the other tab [when spread, the case many]
      s3 --> s15: an open of the address of the other tab [when stack, values that are no case]
      s16 --> s14: send or cancel
      s15 --> s1: an open of the address of the other tab [when spread, the case empty]
      s15 --> s2: an open of the address of the other tab [when stack, the case empty]
      s15 --> s3: an open of the address of the other tab [when spread, the case many]
      s17 --> s15: send or cancel
      s14 --> s15: an open of the address of the other tab [when stack, values that are no case]
      s15 --> s14: an open of the address of the other tab [when stack, the case many]
    }
    --
    state "Tab b" as r1 {
      s18: spread, values that are no case
      s19: spread, the case empty
      s20: stack, the case empty
      s21: spread, the case many
      s22: stack, the case many
      s23: stack, values that are no case
      [*] --> s18
      s18 --> s19: a change in Data or a switch
      s18 --> s20: Stack: the values of the first case
      s18 --> s21: a change in Data or a switch
      s18 --> s19: an open of the address of the other tab [when spread, the case empty#59; a textbox on the frame case empty or spread, the case empty#59; a textbox on the frame case many or spread, the case empty#59; a textbox on the frame source or spread, the case empty#59; no textbox]
      s18 --> s20: an open of the address of the other tab [when stack, the case empty#59; a textbox on the frame case empty or stack, the case empty#59; no textbox]
      s18 --> s21: an open of the address of the other tab [when spread, the case many#59; a textbox on the frame case empty or spread, the case many#59; a textbox on the frame case many or spread, the case many#59; a textbox on the frame source or spread, the case many#59; no textbox]
      s19 --> s18: a change in Data or a switch
      s19 --> s18: an open of the address of the other tab [when spread, values that are no case#59; a textbox on the frame case empty or spread, values that are no case#59; a textbox on the frame case many or spread, values that are no case#59; a textbox on the frame source or spread, values that are no case#59; no textbox]
      s19 --> s20: Stack: the values of the first case
      s19 --> s21: a change in Data or a switch
      s20 --> s18: an open of the address of the other tab [when spread, values that are no case#59; a textbox on the frame case empty or spread, values that are no case#59; a textbox on the frame case many or spread, values that are no case#59; a textbox on the frame source or spread, values that are no case#59; no textbox]
      s20 --> s19: Spread
      s20 --> s22: a change in Data or a switch or a click on a row of Cases
      s20 --> s23: a change in Data or a switch
      s21 --> s18: a change in Data or a switch
      s21 --> s18: an open of the address of the other tab [when spread, values that are no case#59; a textbox on the frame case empty or spread, values that are no case#59; a textbox on the frame case many or spread, values that are no case#59; a textbox on the frame source or spread, values that are no case#59; no textbox]
      s21 --> s19: a change in Data or a switch
      s21 --> s20: Stack: the values of the first case
      s20 --> s19: an open of the address of the other tab [when spread, the case empty#59; a textbox on the frame case empty or spread, the case empty#59; a textbox on the frame case many or spread, the case empty#59; a textbox on the frame source or spread, the case empty#59; no textbox]
      s19 --> s20: an open of the address of the other tab [when stack, the case empty#59; a textbox on the frame case empty or stack, the case empty#59; no textbox]
      s21 --> s19: an open of the address of the other tab [when spread, the case empty#59; a textbox on the frame case empty or spread, the case empty#59; a textbox on the frame case many or spread, the case empty#59; a textbox on the frame source or spread, the case empty#59; no textbox]
      s21 --> s20: an open of the address of the other tab [when stack, the case empty#59; a textbox on the frame case empty or stack, the case empty#59; no textbox]
      s19 --> s21: an open of the address of the other tab [when spread, the case many#59; a textbox on the frame case empty or spread, the case many#59; a textbox on the frame case many or spread, the case many#59; a textbox on the frame source or spread, the case many#59; no textbox]
      s20 --> s21: an open of the address of the other tab [when spread, the case many#59; a textbox on the frame case empty or spread, the case many#59; a textbox on the frame case many or spread, the case many#59; a textbox on the frame source or spread, the case many#59; no textbox]
      s18 --> s22: an open of the address of the other tab [when stack, the case many#59; a textbox on the frame case many or stack, the case many#59; no textbox]
      s22 --> s18: an open of the address of the other tab [when spread, values that are no case#59; a textbox on the frame case empty or spread, values that are no case#59; a textbox on the frame case many or spread, values that are no case#59; a textbox on the frame source or spread, values that are no case#59; no textbox]
      s22 --> s20: a change in Data or a switch or a click on a row of Cases
      s22 --> s21: Spread
      s22 --> s23: a change in Data or a switch
      s23 --> s18: Spread
      s23 --> s18: an open of the address of the other tab [when spread, values that are no case#59; a textbox on the frame case empty or spread, values that are no case#59; a textbox on the frame case many or spread, values that are no case#59; a textbox on the frame source or spread, values that are no case#59; no textbox]
      s23 --> s20: a change in Data or a switch or a click on a row of Cases
      s23 --> s22: a change in Data or a switch or a click on a row of Cases
      s18 --> s23: an open of the address of the other tab [when stack, values that are no case#59; a textbox on the frame source, with the text: not a case or stack, values that are no case#59; no textbox]
      s22 --> s19: an open of the address of the other tab [when spread, the case empty#59; a textbox on the frame case empty or spread, the case empty#59; a textbox on the frame case many or spread, the case empty#59; a textbox on the frame source or spread, the case empty#59; no textbox]
      s22 --> s20: an open of the address of the other tab [when stack, the case empty#59; a textbox on the frame case empty or stack, the case empty#59; no textbox]
      s23 --> s19: an open of the address of the other tab [when spread, the case empty#59; a textbox on the frame case empty or spread, the case empty#59; a textbox on the frame case many or spread, the case empty#59; a textbox on the frame source or spread, the case empty#59; no textbox]
      s23 --> s20: an open of the address of the other tab [when stack, the case empty#59; a textbox on the frame case empty or stack, the case empty#59; no textbox]
      s19 --> s22: an open of the address of the other tab [when stack, the case many#59; a textbox on the frame case many or stack, the case many#59; no textbox]
      s20 --> s22: an open of the address of the other tab [when stack, the case many#59; a textbox on the frame case many or stack, the case many#59; no textbox]
      s22 --> s21: an open of the address of the other tab [when spread, the case many#59; a textbox on the frame case empty or spread, the case many#59; a textbox on the frame case many or spread, the case many#59; a textbox on the frame source or spread, the case many#59; no textbox]
      s21 --> s22: an open of the address of the other tab [when stack, the case many#59; a textbox on the frame case many or stack, the case many#59; no textbox]
      s23 --> s21: an open of the address of the other tab [when spread, the case many#59; a textbox on the frame case empty or spread, the case many#59; a textbox on the frame case many or spread, the case many#59; a textbox on the frame source or spread, the case many#59; no textbox]
      s19 --> s23: an open of the address of the other tab [when stack, values that are no case#59; a textbox on the frame source, with the text: not a case or stack, values that are no case#59; no textbox]
      s20 --> s23: an open of the address of the other tab [when stack, values that are no case#59; a textbox on the frame source, with the text: not a case or stack, values that are no case#59; no textbox]
      s21 --> s23: an open of the address of the other tab [when stack, values that are no case#59; a textbox on the frame source, with the text: not a case or stack, values that are no case#59; no textbox]
      s23 --> s22: an open of the address of the other tab [when stack, the case many#59; a textbox on the frame case many or stack, the case many#59; no textbox]
      s22 --> s23: an open of the address of the other tab [when stack, values that are no case#59; a textbox on the frame source, with the text: not a case or stack, values that are no case#59; no textbox]
    }
  }
  classDef breaks fill:#ffecee,stroke:#e72e3b,stroke-width:2.5px,color:#cd2834
  class s0 bugPath
  class s2 breaks
  class s2 bugPath
  class s10 breaks
  class s14 breaks
  class s15 breaks
  class s16 breaks
  class s17 breaks
  class s18 bugPath
  class s20 breaks
  class s22 breaks
  class s23 breaks
```

| Rule                                                                                                                                                                                                                                                                                                                                                              | In plain words                                                              | Spec anchor                     |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------- |
| `EachBoxIsTheBoxOfTheServer`                                                                                                                                                                                                                                                                                                                                      | Breaks: the section and the frame `other` leave the place of the server.    | decision 6; X14                 |
| `NoBoxMoves`                                                                                                                                                                                                                                                                                                                                                      | Breaks on the same step without `EachBoxIsTheBoxOfTheServer` in the config. | decision 6; X14; Success line 1 |
| `TypeOK`, `TheAddressHoldsTheView`, `TheMarkedRowIsTheCaseOnTheScreen`, `ARequestGoesOnTheCaseOnTheScreen`, `ARequestOnNoCaseGoesOnTheSourceFrame`, `TheNoCaseTextOnlyInTheStackView`, `TheAddressGivesTheSameView`, `StackShowsTheFirstCase`, `SpreadKeepsTheValues`, `NoCaseOnlyAfterAChange`, `ARequestStaysAtThePointOfTheClick`, `OneTabNeverChangesAnother` | Hold.                                                                       | [viewer-cases](viewer-cases.md) |

## What the model leaves out

The same as [viewer-cases](viewer-cases.md). TLC checks this config on 180 states.
