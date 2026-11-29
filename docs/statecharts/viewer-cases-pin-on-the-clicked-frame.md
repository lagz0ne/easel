# cases: a move of the pin that puts the textbox on the clicked frame

This chart has the model of [viewer-cases](viewer-cases.md) with
[ViewerCasesPinOnTheClickedFrame.cfg](models/cases/ViewerCasesPinOnTheClickedFrame.cfg)
(`PinMove = "clickedFrame"`): a click with the textbox open moves the pin to the clicked frame,
not to the frame of a request at that point. TLC finds that `ARequestGoesOnTheCaseOnTheScreen`
breaks in 3 steps, and stops there:

1. Both tabs show the spread view, with values that are no case.
2. A click on `Stack` in tab `a`. The source frame shows the case `empty`.
3. A click on the source frame in the request mode. The textbox opens on the case frame
   `case empty`.
4. A click on the source frame again, with the textbox open. The textbox goes to the frame
   `source`, so the request leaves the case on the screen.

So a move of the pin gives the textbox the frame of a request at the new point, as a click does
(SPEC-cases.md decision 8, X13). In the code, `viewer.pickPlace` runs `viewer.placeOnCase` for
a move too.

```mermaid
---
title: "cases: the spread view and the stack view of a case group in two tabs, and a new request"
---
stateDiagram-v2
  direction LR
  state "Legend" as legend {
    lg0: Breaks ARequestGoesOnTheCaseOnTheScreen
    lg1: Path to the ARequestGoesOnTheCaseOnTheScreen bug
  }
  class lg0 breaks
  class lg1 bugPath
  state "At the same time" as all {
    state "Tab a" as r0 {
      s0: spread, values that are no case#59; no textbox
      s1: spread, the case empty#59; no textbox
      s2: stack, the case empty#59; no textbox
      s3: spread, the case many#59; no textbox
      s4: stack, the case many#59; no textbox
      s5: spread, values that are no case#59; a textbox on the frame case empty
      s6: spread, values that are no case#59; a textbox on the frame case many
      s7: spread, values that are no case#59; a textbox on the frame source
      s8: spread, the case empty#59; a textbox on the frame case empty
      s9: spread, the case empty#59; a textbox on the frame case many
      s10: spread, the case empty#59; a textbox on the frame source
      s11: stack, the case empty#59; a textbox on the frame case empty
      s12: spread, the case many#59; a textbox on the frame case empty
      s13: spread, the case many#59; a textbox on the frame case many
      s14: spread, the case many#59; a textbox on the frame source
      s15: stack, the case many#59; a textbox on the frame case many
      s16: stack, values that are no case#59; no textbox
      s17: stack, the case empty#59; a textbox on the frame source
      s18: stack, the case many#59; a textbox on the frame source
      s19: stack, values that are no case#59; a textbox on the frame source, with the text: not a case
      [*] --> s0
      s0 --> s1: a change in Data or a switch
      s0 --> s2: Stack: the values of the first case or an open of a stack address with board values and no values of the source frame
      s0 --> s3: a change in Data or a switch
      s0 --> s4: an open of a stack address with board values and no values of the source frame
      s0 --> s5: a click on a frame in the request mode
      s0 --> s6: a click on a frame in the request mode
      s0 --> s7: a click on a frame in the request mode
      s1 --> s0: a change in Data or a switch
      s1 --> s0: an open of the address of the other tab [when spread, values that are no case]
      s1 --> s2: Stack: the values of the first case or an open of a stack address with board values and no values of the source frame
      s1 --> s3: a change in Data or a switch
      s1 --> s4: an open of a stack address with board values and no values of the source frame
      s1 --> s8: a click on a frame in the request mode
      s1 --> s9: a click on a frame in the request mode
      s1 --> s10: a click on a frame in the request mode
      s2 --> s0: an open of the address of the other tab [when spread, values that are no case]
      s2 --> s1: Spread
      s2 --> s4: a change in Data or a switch or a click on a row of Cases or an open of a stack address with board values and no values of the source frame
      s2 --> s11: a click on a frame in the request mode
      s2 --> s16: a change in Data or a switch
      s3 --> s0: a change in Data or a switch
      s3 --> s0: an open of the address of the other tab [when spread, values that are no case]
      s3 --> s1: a change in Data or a switch
      s3 --> s2: Stack: the values of the first case or an open of a stack address with board values and no values of the source frame
      s3 --> s4: an open of a stack address with board values and no values of the source frame
      s3 --> s12: a click on a frame in the request mode
      s3 --> s13: a click on a frame in the request mode
      s3 --> s14: a click on a frame in the request mode
      s4 --> s0: an open of the address of the other tab [when spread, values that are no case]
      s4 --> s2: a change in Data or a switch or a click on a row of Cases or an open of a stack address with board values and no values of the source frame
      s4 --> s3: Spread
      s4 --> s15: a click on a frame in the request mode
      s4 --> s16: a change in Data or a switch
      s0 --> s1: an open of the address of the other tab [when spread, the case empty]
      s0 --> s2: an open of the address of the other tab [when stack, the case empty]
      s0 --> s3: an open of the address of the other tab [when spread, the case many]
      s0 --> s4: an open of the address of the other tab [when stack, the case many]
      s5 --> s0: send or cancel
      s5 --> s6: a click on a frame with the textbox open: the pin moves
      s5 --> s7: a click on a frame with the textbox open: the pin moves
      s6 --> s0: send or cancel
      s6 --> s5: a click on a frame with the textbox open: the pin moves
      s6 --> s7: a click on a frame with the textbox open: the pin moves
      s7 --> s0: send or cancel
      s7 --> s5: a click on a frame with the textbox open: the pin moves
      s7 --> s6: a click on a frame with the textbox open: the pin moves
      s1 --> s2: an open of the address of the other tab [when stack, the case empty]
      s2 --> s1: an open of the address of the other tab [when spread, the case empty]
      s1 --> s3: an open of the address of the other tab [when spread, the case many]
      s1 --> s4: an open of the address of the other tab [when stack, the case many]
      s2 --> s3: an open of the address of the other tab [when spread, the case many]
      s2 --> s4: an open of the address of the other tab [when stack, the case many]
      s8 --> s1: send or cancel
      s8 --> s9: a click on a frame with the textbox open: the pin moves
      s8 --> s10: a click on a frame with the textbox open: the pin moves
      s9 --> s1: send or cancel
      s9 --> s8: a click on a frame with the textbox open: the pin moves
      s9 --> s10: a click on a frame with the textbox open: the pin moves
      s10 --> s1: send or cancel
      s10 --> s8: a click on a frame with the textbox open: the pin moves
      s10 --> s9: a click on a frame with the textbox open: the pin moves
      s11 --> s2: send or cancel
      s11 --> s17: a click on a frame with the textbox open: the pin moves
      s3 --> s1: an open of the address of the other tab [when spread, the case empty]
      s3 --> s2: an open of the address of the other tab [when stack, the case empty]
      s4 --> s1: an open of the address of the other tab [when spread, the case empty]
      s4 --> s2: an open of the address of the other tab [when stack, the case empty]
      s3 --> s4: an open of the address of the other tab [when stack, the case many]
      s4 --> s3: an open of the address of the other tab [when spread, the case many]
      s12 --> s3: send or cancel
      s12 --> s13: a click on a frame with the textbox open: the pin moves
      s12 --> s14: a click on a frame with the textbox open: the pin moves
      s13 --> s3: send or cancel
      s13 --> s12: a click on a frame with the textbox open: the pin moves
      s13 --> s14: a click on a frame with the textbox open: the pin moves
      s14 --> s3: send or cancel
      s14 --> s12: a click on a frame with the textbox open: the pin moves
      s14 --> s13: a click on a frame with the textbox open: the pin moves
      s15 --> s4: send or cancel
      s15 --> s18: a click on a frame with the textbox open: the pin moves
      s0 --> s16: an open of the address of the other tab [when stack, values that are no case]
      s16 --> s0: Spread
      s16 --> s0: an open of the address of the other tab [when spread, values that are no case]
      s16 --> s2: a change in Data or a switch or a click on a row of Cases or an open of a stack address with board values and no values of the source frame
      s16 --> s4: a change in Data or a switch or a click on a row of Cases or an open of a stack address with board values and no values of the source frame
      s16 --> s19: a click on a frame in the request mode
      s1 --> s16: an open of the address of the other tab [when stack, values that are no case]
      s17 --> s2: send or cancel
      s2 --> s16: an open of the address of the other tab [when stack, values that are no case]
      s3 --> s16: an open of the address of the other tab [when stack, values that are no case]
      s18 --> s4: send or cancel
      s4 --> s16: an open of the address of the other tab [when stack, values that are no case]
      s16 --> s1: an open of the address of the other tab [when spread, the case empty]
      s16 --> s2: an open of the address of the other tab [when stack, the case empty]
      s16 --> s3: an open of the address of the other tab [when spread, the case many]
      s16 --> s4: an open of the address of the other tab [when stack, the case many]
      s19 --> s16: send or cancel
    }
    --
    state "Tab b" as r1 {
      s20: spread, values that are no case
      s21: spread, the case empty
      s22: stack, the case empty
      s23: spread, the case many
      s24: stack, the case many
      s25: stack, values that are no case
      [*] --> s20
      s20 --> s21: a change in Data or a switch
      s20 --> s22: Stack: the values of the first case or an open of a stack address with board values and no values of the source frame
      s20 --> s23: a change in Data or a switch
      s20 --> s24: an open of a stack address with board values and no values of the source frame
      s20 --> s21: an open of the address of the other tab [when spread, the case empty#59; a textbox on the frame case empty or spread, the case empty#59; a textbox on the frame case many or spread, the case empty#59; a textbox on the frame source or spread, the case empty#59; no textbox]
      s20 --> s22: an open of the address of the other tab [when stack, the case empty#59; a textbox on the frame case empty or stack, the case empty#59; a textbox on the frame source or stack, the case empty#59; no textbox]
      s20 --> s23: an open of the address of the other tab [when spread, the case many#59; a textbox on the frame case empty or spread, the case many#59; a textbox on the frame case many or spread, the case many#59; a textbox on the frame source or spread, the case many#59; no textbox]
      s20 --> s24: an open of the address of the other tab [when stack, the case many#59; a textbox on the frame case many or stack, the case many#59; a textbox on the frame source or stack, the case many#59; no textbox]
      s21 --> s20: a change in Data or a switch
      s21 --> s20: an open of the address of the other tab [when spread, values that are no case#59; a textbox on the frame case empty or spread, values that are no case#59; a textbox on the frame case many or spread, values that are no case#59; a textbox on the frame source or spread, values that are no case#59; no textbox]
      s21 --> s22: Stack: the values of the first case or an open of a stack address with board values and no values of the source frame
      s21 --> s23: a change in Data or a switch
      s21 --> s24: an open of a stack address with board values and no values of the source frame
      s22 --> s20: an open of the address of the other tab [when spread, values that are no case#59; a textbox on the frame case empty or spread, values that are no case#59; a textbox on the frame case many or spread, values that are no case#59; a textbox on the frame source or spread, values that are no case#59; no textbox]
      s22 --> s21: Spread
      s22 --> s24: a change in Data or a switch or a click on a row of Cases or an open of a stack address with board values and no values of the source frame
      s22 --> s25: a change in Data or a switch
      s23 --> s20: a change in Data or a switch
      s23 --> s20: an open of the address of the other tab [when spread, values that are no case#59; a textbox on the frame case empty or spread, values that are no case#59; a textbox on the frame case many or spread, values that are no case#59; a textbox on the frame source or spread, values that are no case#59; no textbox]
      s23 --> s21: a change in Data or a switch
      s23 --> s22: Stack: the values of the first case or an open of a stack address with board values and no values of the source frame
      s23 --> s24: an open of a stack address with board values and no values of the source frame
      s24 --> s20: an open of the address of the other tab [when spread, values that are no case#59; a textbox on the frame case empty or spread, values that are no case#59; a textbox on the frame case many or spread, values that are no case#59; a textbox on the frame source or spread, values that are no case#59; no textbox]
      s24 --> s22: a change in Data or a switch or a click on a row of Cases or an open of a stack address with board values and no values of the source frame
      s24 --> s23: Spread
      s24 --> s25: a change in Data or a switch
      s22 --> s21: an open of the address of the other tab [when spread, the case empty#59; a textbox on the frame case empty or spread, the case empty#59; a textbox on the frame case many or spread, the case empty#59; a textbox on the frame source or spread, the case empty#59; no textbox]
      s21 --> s22: an open of the address of the other tab [when stack, the case empty#59; a textbox on the frame case empty or stack, the case empty#59; a textbox on the frame source or stack, the case empty#59; no textbox]
      s23 --> s21: an open of the address of the other tab [when spread, the case empty#59; a textbox on the frame case empty or spread, the case empty#59; a textbox on the frame case many or spread, the case empty#59; a textbox on the frame source or spread, the case empty#59; no textbox]
      s24 --> s21: an open of the address of the other tab [when spread, the case empty#59; a textbox on the frame case empty or spread, the case empty#59; a textbox on the frame case many or spread, the case empty#59; a textbox on the frame source or spread, the case empty#59; no textbox]
      s23 --> s22: an open of the address of the other tab [when stack, the case empty#59; a textbox on the frame case empty or stack, the case empty#59; a textbox on the frame source or stack, the case empty#59; no textbox]
      s24 --> s22: an open of the address of the other tab [when stack, the case empty#59; a textbox on the frame case empty or stack, the case empty#59; a textbox on the frame source or stack, the case empty#59; no textbox]
      s21 --> s23: an open of the address of the other tab [when spread, the case many#59; a textbox on the frame case empty or spread, the case many#59; a textbox on the frame case many or spread, the case many#59; a textbox on the frame source or spread, the case many#59; no textbox]
      s22 --> s23: an open of the address of the other tab [when spread, the case many#59; a textbox on the frame case empty or spread, the case many#59; a textbox on the frame case many or spread, the case many#59; a textbox on the frame source or spread, the case many#59; no textbox]
      s21 --> s24: an open of the address of the other tab [when stack, the case many#59; a textbox on the frame case many or stack, the case many#59; a textbox on the frame source or stack, the case many#59; no textbox]
      s22 --> s24: an open of the address of the other tab [when stack, the case many#59; a textbox on the frame case many or stack, the case many#59; a textbox on the frame source or stack, the case many#59; no textbox]
      s24 --> s23: an open of the address of the other tab [when spread, the case many#59; a textbox on the frame case empty or spread, the case many#59; a textbox on the frame case many or spread, the case many#59; a textbox on the frame source or spread, the case many#59; no textbox]
      s23 --> s24: an open of the address of the other tab [when stack, the case many#59; a textbox on the frame case many or stack, the case many#59; a textbox on the frame source or stack, the case many#59; no textbox]
      s25 --> s20: Spread
      s25 --> s20: an open of the address of the other tab [when spread, values that are no case#59; a textbox on the frame case empty or spread, values that are no case#59; a textbox on the frame case many or spread, values that are no case#59; a textbox on the frame source or spread, values that are no case#59; no textbox]
      s25 --> s22: a change in Data or a switch or a click on a row of Cases or an open of a stack address with board values and no values of the source frame
      s25 --> s24: a change in Data or a switch or a click on a row of Cases or an open of a stack address with board values and no values of the source frame
      s20 --> s25: an open of the address of the other tab [when stack, values that are no case#59; a textbox on the frame source, with the text: not a case or stack, values that are no case#59; no textbox]
      s25 --> s21: an open of the address of the other tab [when spread, the case empty#59; a textbox on the frame case empty or spread, the case empty#59; a textbox on the frame case many or spread, the case empty#59; a textbox on the frame source or spread, the case empty#59; no textbox]
      s25 --> s22: an open of the address of the other tab [when stack, the case empty#59; a textbox on the frame case empty or stack, the case empty#59; a textbox on the frame source or stack, the case empty#59; no textbox]
      s25 --> s23: an open of the address of the other tab [when spread, the case many#59; a textbox on the frame case empty or spread, the case many#59; a textbox on the frame case many or spread, the case many#59; a textbox on the frame source or spread, the case many#59; no textbox]
      s25 --> s24: an open of the address of the other tab [when stack, the case many#59; a textbox on the frame case many or stack, the case many#59; a textbox on the frame source or stack, the case many#59; no textbox]
      s21 --> s25: an open of the address of the other tab [when stack, values that are no case#59; a textbox on the frame source, with the text: not a case or stack, values that are no case#59; no textbox]
      s22 --> s25: an open of the address of the other tab [when stack, values that are no case#59; a textbox on the frame source, with the text: not a case or stack, values that are no case#59; no textbox]
      s23 --> s25: an open of the address of the other tab [when stack, values that are no case#59; a textbox on the frame source, with the text: not a case or stack, values that are no case#59; no textbox]
      s24 --> s25: an open of the address of the other tab [when stack, values that are no case#59; a textbox on the frame source, with the text: not a case or stack, values that are no case#59; no textbox]
    }
  }
  classDef breaks fill:#ffecee,stroke:#e72e3b,stroke-width:2.5px,color:#cd2834
  class s0 bugPath
  class s2 bugPath
  class s11 bugPath
  class s17 breaks
  class s17 bugPath
  class s18 breaks
  class s20 bugPath
```

| Rule                               | In plain words                                                                          | Spec anchor                     |
| ---------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------- |
| `ARequestGoesOnTheCaseOnTheScreen` | Breaks: after a move of the pin on the source frame, the textbox leaves the case frame. | decision 8; X13                 |
| Each other rule                    | Holds.                                                                                  | [viewer-cases](viewer-cases.md) |

## What the model leaves out

The same as [viewer-cases](viewer-cases.md). TLC reaches 204 states with this config.
