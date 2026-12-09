# site: one canvas, the menu moves the camera

The design site is one canvas (the person, 2026-12-09: "Go with A · one canvas, sections"). Each page of `design/pages` is a board on it, and each top folder is a section. The model follows two pages, A and B, each with one frame. The chart shows two parts that move at the same time: the camera with the menu and the address, and the frame of page B. The frame of page A is in the model, so `OneLoadAtATime` and "the centre first" are checked on two frames, but the chart does not draw it. A tap on the menu, Back or Forward moves the camera to the board of the page, at a zoom of 30% or more. No page loads again. At rest, the menu and the address show the page at the centre of the view. A frame goes live only at rest, in view, at 30% or more: the frame at the centre first, and one load at a time. Its shell stays on top until its document paints. A far frame stops at rest. The model is [models/site/SiteCanvas.tla](models/site/SiteCanvas.tla) with [SiteCanvas.cfg](models/site/SiteCanvas.cfg). TLC checks each rule below on all of its states, and each one holds.

```mermaid
---
title: "Site: one canvas, the menu moves the camera"
---
stateDiagram-v2
  direction LR
  state "At the same time" as all {
    state "Camera" as r0 {
      s0: At rest on page A, frame B near
      s1: Moving (pan or zoom), the menu shows A
      s2: Moving to the board of page B, the menu shows B
      s3: Moving to the board of page A, the menu shows A
      s4: Moving (pan or zoom), the menu shows B
      s5: At rest on page B
      s6: At rest on page B, zoom under 30%
      s7: At rest on page A, frame B far
      s8: At rest on page A, zoom under 30%, frame B far
      s9: At rest on page A, frame B in view
      s10: At rest on page A, zoom under 30%, frame B in view
      s11: At rest on page A, zoom under 30%, frame B near
      [*] --> s0
      s0 --> s1: you pan or zoom
      s0 --> s2: you tap page B in the menu (or Back)
      s0 --> s3: you tap page A in the menu (or Back)
      s1 --> s2: you tap page B in the menu (or Back)
      s1 --> s3: you tap page A in the menu (or Back)
      s1 --> s5: the canvas rests
      s1 --> s6: the canvas rests
      s2 --> s3: you tap page A in the menu (or Back)
      s2 --> s4: you pan or zoom
      s2 --> s5: the canvas rests
      s1 --> s7: the canvas rests
      s3 --> s1: you pan or zoom
      s3 --> s2: you tap page B in the menu (or Back)
      s3 --> s7: the canvas rests
      s1 --> s8: the canvas rests
      s1 --> s9: the canvas rests
      s3 --> s9: the canvas rests
      s1 --> s10: the canvas rests
      s1 --> s0: the canvas rests
      s3 --> s0: the canvas rests
      s1 --> s11: the canvas rests
      s4 --> s2: you tap page B in the menu (or Back)
      s4 --> s3: you tap page A in the menu (or Back)
      s4 --> s5: the canvas rests
      s5 --> s2: you tap page B in the menu (or Back)
      s5 --> s3: you tap page A in the menu (or Back)
      s5 --> s4: you pan or zoom
      s4 --> s6: the canvas rests
      s6 --> s2: you tap page B in the menu (or Back)
      s6 --> s3: you tap page A in the menu (or Back)
      s6 --> s4: you pan or zoom
      s7 --> s1: you pan or zoom
      s7 --> s2: you tap page B in the menu (or Back)
      s7 --> s3: you tap page A in the menu (or Back)
      s8 --> s1: you pan or zoom
      s8 --> s2: you tap page B in the menu (or Back)
      s8 --> s3: you tap page A in the menu (or Back)
      s4 --> s7: the canvas rests
      s4 --> s8: the canvas rests
      s9 --> s1: you pan or zoom
      s9 --> s2: you tap page B in the menu (or Back)
      s9 --> s3: you tap page A in the menu (or Back)
      s10 --> s1: you pan or zoom
      s10 --> s2: you tap page B in the menu (or Back)
      s10 --> s3: you tap page A in the menu (or Back)
      s4 --> s9: the canvas rests
      s4 --> s10: the canvas rests
      s11 --> s1: you pan or zoom
      s11 --> s2: you tap page B in the menu (or Back)
      s11 --> s3: you tap page A in the menu (or Back)
      s4 --> s0: the canvas rests
      s4 --> s11: the canvas rests
    }
    --
    state "Frame of B" as r1 {
      s12: Shell only
      s13: Shell on top, document loading
      s14: Live document
      [*] --> s12
      s12 --> s13: a frame in view goes live (the centre first, one at a time) [when At rest on page A, frame B in view or At rest on page B]
      s13 --> s14: a document paints
      s13 --> s12: a far frame stops [when At rest on page A, frame B far or At rest on page A, zoom under 30%, frame B far]
      s14 --> s12: a far frame stops [when At rest on page A, frame B far or At rest on page A, zoom under 30%, frame B far]
    }
  }
```

| Rule                        | In plain words                                                                                          | Spec line            |
| --------------------------- | ------------------------------------------------------------------------------------------------------- | -------------------- |
| `TypeOK`                    | Each value is one the page can hold.                                                                    | (model)              |
| `LiveSetOnlyAtRest`         | The set of live frames changes only at rest. By construction (judged in code).                          | SPEC-site.md rule 43 |
| `OneLoadAtATime`            | At most one frame loads at a time, so the frame at the centre gets the CPU of a phone.                  | SPEC-site.md rule 43 |
| `NoBlankBox`                | A document is on top only once it painted; until then the shell of the frame is.                        | SPEC-site.md rule 44 |
| `AtRestTheMenuShowsTheView` | At rest, the menu item and the address name the page at the centre of the view.                         | SPEC-site.md rule 41 |
| `AJumpLandsOnThePage`       | After a tap on the menu (or Back), until the next pan or zoom, the board of the page is in view at 30%. | SPEC-site.md rule 40 |
| `TheCentreIsInView`         | The board at the centre of the view is in view.                                                         | (model)              |
| `NoDeadlock`                | There is always a next step.                                                                            | (model)              |

## What the model leaves out

- Many pages and many frames on a board. The order of "nearest first" is one guard: a frame that is not at the centre waits while the frame at the centre waits. The browser tests check the order on more frames.
- Zoom levels and distances: "in view", "near" (within one view) and "far" are three places. "read" (30% or more) and "small" are two zooms. The fit of a board on a phone is checked in code.
- Time: rest (150 ms with no move) and the paint (the load event of the frame) are one step each.
- The verdict and "read again": they stay on each board as on its own page before (SPEC-site.md rule 46); [the compare grid](../../SPEC-site.md) has their rules.
- A page that fails: its board shows the finding, and it has no frame.
- Pictures: until the review build makes pictures, the shell is the title of the frame and a grey box.

## Steps the chart hides

- The view hides no step.
- Steps that stay in one chart state are not drawn, such as a pan during a move.

## Make it again

```sh
scripts/statecharts.sh site-canvas          # rewrite this page's mermaid block in place if it differs
scripts/statecharts.sh --check site-canvas  # change nothing; compare the block and the verdict in charts.tsv
```
