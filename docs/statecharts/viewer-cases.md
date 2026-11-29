# cases: the spread view and the stack view of a case group in two tabs, and a new request

The chart shows one case group: the source frame and the case frames of its cases `empty` (the
first case) and `many` ([SPEC-cases](../../SPEC-cases.md), decisions 6 to 8, X13, X14). Two tabs
show the page. In tab `a` the person writes requests; tab `b` is another tab or another person.
A person changes the view with `Spread | Stack`, picks a row of the section `Cases`, changes a
value in Data or a switch, or opens the address of the other tab. A click on `Stack` gives the
source frame the values of the first case (choice A of the person, 2026-11-29). In the request
mode of tab `a`, a click on a frame opens a textbox for a new request. A click on a frame of the
group while the textbox is open moves the pin, and the textbox keeps its text. The model is
[models/cases/ViewerCases.tla](models/cases/ViewerCases.tla) with
[ViewerCases.cfg](models/cases/ViewerCases.cfg). TLC checks every rule below on all 180 of its
states, and each one holds. The chart does not show the point of a click: each point acts the
same. [viewer-cases-packed](viewer-cases-packed.md) shows a stack view that packs the group: then
the boxes move, and TLC finds it.
[viewer-cases-pin-on-the-clicked-frame](viewer-cases-pin-on-the-clicked-frame.md) shows a move of
the pin that puts the textbox on the clicked frame: then a request leaves the case on the screen,
and TLC finds it.

```mermaid
---
title: "cases: the spread view and the stack view of a case group in two tabs, and a new request"
---
stateDiagram-v2
  direction LR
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
      s17: stack, values that are no case#59; a textbox on the frame source, with the text: not a case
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
      s0 --> s16: an open of the address of the other tab [when stack, values that are no case]
      s16 --> s0: Spread
      s16 --> s0: an open of the address of the other tab [when spread, values that are no case]
      s16 --> s2: a change in Data or a switch or a click on a row of Cases or an open of a stack address with board values and no values of the source frame
      s16 --> s4: a change in Data or a switch or a click on a row of Cases or an open of a stack address with board values and no values of the source frame
      s16 --> s17: a click on a frame in the request mode
      s1 --> s16: an open of the address of the other tab [when stack, values that are no case]
      s2 --> s16: an open of the address of the other tab [when stack, values that are no case]
      s3 --> s16: an open of the address of the other tab [when stack, values that are no case]
      s4 --> s16: an open of the address of the other tab [when stack, values that are no case]
      s16 --> s1: an open of the address of the other tab [when spread, the case empty]
      s16 --> s2: an open of the address of the other tab [when stack, the case empty]
      s16 --> s3: an open of the address of the other tab [when spread, the case many]
      s16 --> s4: an open of the address of the other tab [when stack, the case many]
      s17 --> s16: send or cancel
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
      s18 --> s20: Stack: the values of the first case or an open of a stack address with board values and no values of the source frame
      s18 --> s21: a change in Data or a switch
      s18 --> s22: an open of a stack address with board values and no values of the source frame
      s18 --> s19: an open of the address of the other tab [when spread, the case empty#59; a textbox on the frame case empty or spread, the case empty#59; a textbox on the frame case many or spread, the case empty#59; a textbox on the frame source or spread, the case empty#59; no textbox]
      s18 --> s20: an open of the address of the other tab [when stack, the case empty#59; a textbox on the frame case empty or stack, the case empty#59; no textbox]
      s18 --> s21: an open of the address of the other tab [when spread, the case many#59; a textbox on the frame case empty or spread, the case many#59; a textbox on the frame case many or spread, the case many#59; a textbox on the frame source or spread, the case many#59; no textbox]
      s18 --> s22: an open of the address of the other tab [when stack, the case many#59; a textbox on the frame case many or stack, the case many#59; no textbox]
      s19 --> s18: a change in Data or a switch
      s19 --> s18: an open of the address of the other tab [when spread, values that are no case#59; a textbox on the frame case empty or spread, values that are no case#59; a textbox on the frame case many or spread, values that are no case#59; a textbox on the frame source or spread, values that are no case#59; no textbox]
      s19 --> s20: Stack: the values of the first case or an open of a stack address with board values and no values of the source frame
      s19 --> s21: a change in Data or a switch
      s19 --> s22: an open of a stack address with board values and no values of the source frame
      s20 --> s18: an open of the address of the other tab [when spread, values that are no case#59; a textbox on the frame case empty or spread, values that are no case#59; a textbox on the frame case many or spread, values that are no case#59; a textbox on the frame source or spread, values that are no case#59; no textbox]
      s20 --> s19: Spread
      s20 --> s22: a change in Data or a switch or a click on a row of Cases or an open of a stack address with board values and no values of the source frame
      s20 --> s23: a change in Data or a switch
      s21 --> s18: a change in Data or a switch
      s21 --> s18: an open of the address of the other tab [when spread, values that are no case#59; a textbox on the frame case empty or spread, values that are no case#59; a textbox on the frame case many or spread, values that are no case#59; a textbox on the frame source or spread, values that are no case#59; no textbox]
      s21 --> s19: a change in Data or a switch
      s21 --> s20: Stack: the values of the first case or an open of a stack address with board values and no values of the source frame
      s21 --> s22: an open of a stack address with board values and no values of the source frame
      s22 --> s18: an open of the address of the other tab [when spread, values that are no case#59; a textbox on the frame case empty or spread, values that are no case#59; a textbox on the frame case many or spread, values that are no case#59; a textbox on the frame source or spread, values that are no case#59; no textbox]
      s22 --> s20: a change in Data or a switch or a click on a row of Cases or an open of a stack address with board values and no values of the source frame
      s22 --> s21: Spread
      s22 --> s23: a change in Data or a switch
      s20 --> s19: an open of the address of the other tab [when spread, the case empty#59; a textbox on the frame case empty or spread, the case empty#59; a textbox on the frame case many or spread, the case empty#59; a textbox on the frame source or spread, the case empty#59; no textbox]
      s19 --> s20: an open of the address of the other tab [when stack, the case empty#59; a textbox on the frame case empty or stack, the case empty#59; no textbox]
      s21 --> s19: an open of the address of the other tab [when spread, the case empty#59; a textbox on the frame case empty or spread, the case empty#59; a textbox on the frame case many or spread, the case empty#59; a textbox on the frame source or spread, the case empty#59; no textbox]
      s22 --> s19: an open of the address of the other tab [when spread, the case empty#59; a textbox on the frame case empty or spread, the case empty#59; a textbox on the frame case many or spread, the case empty#59; a textbox on the frame source or spread, the case empty#59; no textbox]
      s21 --> s20: an open of the address of the other tab [when stack, the case empty#59; a textbox on the frame case empty or stack, the case empty#59; no textbox]
      s22 --> s20: an open of the address of the other tab [when stack, the case empty#59; a textbox on the frame case empty or stack, the case empty#59; no textbox]
      s19 --> s21: an open of the address of the other tab [when spread, the case many#59; a textbox on the frame case empty or spread, the case many#59; a textbox on the frame case many or spread, the case many#59; a textbox on the frame source or spread, the case many#59; no textbox]
      s20 --> s21: an open of the address of the other tab [when spread, the case many#59; a textbox on the frame case empty or spread, the case many#59; a textbox on the frame case many or spread, the case many#59; a textbox on the frame source or spread, the case many#59; no textbox]
      s19 --> s22: an open of the address of the other tab [when stack, the case many#59; a textbox on the frame case many or stack, the case many#59; no textbox]
      s20 --> s22: an open of the address of the other tab [when stack, the case many#59; a textbox on the frame case many or stack, the case many#59; no textbox]
      s22 --> s21: an open of the address of the other tab [when spread, the case many#59; a textbox on the frame case empty or spread, the case many#59; a textbox on the frame case many or spread, the case many#59; a textbox on the frame source or spread, the case many#59; no textbox]
      s21 --> s22: an open of the address of the other tab [when stack, the case many#59; a textbox on the frame case many or stack, the case many#59; no textbox]
      s23 --> s18: Spread
      s23 --> s18: an open of the address of the other tab [when spread, values that are no case#59; a textbox on the frame case empty or spread, values that are no case#59; a textbox on the frame case many or spread, values that are no case#59; a textbox on the frame source or spread, values that are no case#59; no textbox]
      s23 --> s20: a change in Data or a switch or a click on a row of Cases or an open of a stack address with board values and no values of the source frame
      s23 --> s22: a change in Data or a switch or a click on a row of Cases or an open of a stack address with board values and no values of the source frame
      s18 --> s23: an open of the address of the other tab [when stack, values that are no case#59; a textbox on the frame source, with the text: not a case or stack, values that are no case#59; no textbox]
      s23 --> s19: an open of the address of the other tab [when spread, the case empty#59; a textbox on the frame case empty or spread, the case empty#59; a textbox on the frame case many or spread, the case empty#59; a textbox on the frame source or spread, the case empty#59; no textbox]
      s23 --> s20: an open of the address of the other tab [when stack, the case empty#59; a textbox on the frame case empty or stack, the case empty#59; no textbox]
      s23 --> s21: an open of the address of the other tab [when spread, the case many#59; a textbox on the frame case empty or spread, the case many#59; a textbox on the frame case many or spread, the case many#59; a textbox on the frame source or spread, the case many#59; no textbox]
      s23 --> s22: an open of the address of the other tab [when stack, the case many#59; a textbox on the frame case many or stack, the case many#59; no textbox]
      s19 --> s23: an open of the address of the other tab [when stack, values that are no case#59; a textbox on the frame source, with the text: not a case or stack, values that are no case#59; no textbox]
      s20 --> s23: an open of the address of the other tab [when stack, values that are no case#59; a textbox on the frame source, with the text: not a case or stack, values that are no case#59; no textbox]
      s21 --> s23: an open of the address of the other tab [when stack, values that are no case#59; a textbox on the frame source, with the text: not a case or stack, values that are no case#59; no textbox]
      s22 --> s23: an open of the address of the other tab [when stack, values that are no case#59; a textbox on the frame source, with the text: not a case or stack, values that are no case#59; no textbox]
    }
  }
```

| Rule                                   | In plain words                                                                                                                    | Spec anchor                          |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| `TypeOK`                               | Each value is one that the tabs can hold.                                                                                         | (model)                              |
| `EachBoxIsTheBoxOfTheServer`           | The section, the source frame and each frame out of the group keep the box of the server.                                         | decision 6; X14                      |
| `NoBoxMoves`                           | No box of the page moves when the view changes: a box that shows before and after a step is at the same place.                    | decision 6; X14; Success line 1      |
| `TheAddressHoldsTheView`               | The address of a tab has `cases.<id>=stack` only in the stack view, and it holds the values on the screen.                        | decision 6; Success line 2           |
| `TheAddressGivesTheSameView`           | A tab that opens the address of another tab shows the same view and the same values.                                              | decision 6; X14; Success line 2      |
| `StackShowsTheFirstCase`               | A click on `Stack` shows the first case.                                                                                          | choice A; Success line 1             |
| `SpreadKeepsTheValues`                 | A click on `Spread` keeps the values on the screen.                                                                               | decision 6; the decision of the lead |
| `NoCaseOnlyAfterAChange`               | The stack view shows values that are no case only after a change in Data or a switch, or an open of an address with such values.  | decision 7; choice A                 |
| `TheMarkedRowIsTheCaseOnTheScreen`     | In the stack view, the marked row of `Cases` is the case on the screen. Values that are no case mark no row.                      | decision 7; Success line 3           |
| `ARequestGoesOnTheCaseOnTheScreen`     | In the stack view with a case on the screen, the textbox of a new request is on the case frame of that case.                      | decision 8; X13; Success line 4      |
| `ARequestStaysAtThePointOfTheClick`    | The textbox of a new request is at the point of the last click: a move of the pin takes it to the new point.                      | decision 8; Success line 4           |
| `ARequestOnNoCaseGoesOnTheSourceFrame` | In the stack view with values that are no case, the textbox is on the source frame, and the form shows the text of decision 8.    | decision 8; Success line 4           |
| `TheNoCaseTextOnlyInTheStackView`      | The form shows the text `These values are not a case.` only on the source frame, in the stack view, with values that are no case. | decision 8; Success line 4           |
| `OneTabNeverChangesAnother`            | Each step of one tab keeps the view, the values, the address, the places, the marked row and the textbox of each other tab.       | decision 6; X14; Success line 2      |
| `NoDeadlock`                           | There is always a next step.                                                                                                      | (model)                              |

## What the model leaves out

- The request record (`frameId`, `version`, `x`, `y`), the places of the server, the matrix, the
  board value and the frame value. The model has a box for each frame, and the server gives it.
- The answers of calls in a case (ship 3, X15), and `Keep as a case` (ship 4, X16).
- More case groups and more cases. Each group has its own address key, and each case acts as
  `many` does.
- A change of the view or of the values while a textbox is open. The person sends or cancels the
  textbox first.
- The edges, the head text `<case> · <n> of <count>` and the counts of open requests. The browser
  test proves them.
- The pixels of each box. The model proves that a view gives no new place; the browser test
  proves that the boxes on the screen stay.

## What the chart shows

- `Stack` always shows the first case, and `Spread` keeps the values on the screen.
- Only a change in Data or a switch gives values that are no case in the stack view. Then a
  textbox on the source frame shows the text `not a case`.
- In the stack view, a click on the source frame opens the textbox on the case frame of the case
  on the screen. A move of the pin on the source frame keeps the textbox on that case frame.
- A step of tab `a` never changes tab `b`. Tab `b` gets the view of tab `a` only when it opens
  the address of tab `a`.
