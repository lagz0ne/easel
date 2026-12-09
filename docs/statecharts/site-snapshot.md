# site: the snapshot of a frame

In a review build, a frame of the design site can have a snapshot (the person, 2026-12-09: "Go with A · HTML snapshot per frame"). A snapshot is the HTML of the document of the frame after it painted, with no scripts, so it runs no code of the app. The snapshot is on top of the grey shell, and the frame goes live only when the person taps it. A frame with no snapshot goes live as in [site-canvas](site-canvas.md). After its document paints, the review build keeps its snapshot. A far frame stops at rest, and its snapshot shows again. The chart shows two parts that move at the same time: the camera, and the box of the frame. The rules of the line (the centre first, one load at a time) are in [site-canvas](site-canvas.md). The model is [models/site/SiteSnapshot.tla](models/site/SiteSnapshot.tla) with [SiteSnapshot.cfg](models/site/SiteSnapshot.cfg). TLC checks each rule below on all of its states, and each one holds.

```mermaid
---
title: "Site: the snapshot of a frame"
---
stateDiagram-v2
  direction LR
  state "At the same time" as all {
    state "Camera" as r0 {
      s0: At rest, the frame in view at 30% or more
      s1: Moving
      s2: At rest, the frame far
      s3: At rest, the frame near or under 30%
      [*] --> s0
      s0 --> s1: you pan or zoom
      s1 --> s2: the canvas rests
      s1 --> s0: the canvas rests
      s1 --> s3: the canvas rests
      s2 --> s1: you pan or zoom
      s3 --> s1: you pan or zoom
    }
    --
    state "Frame" as r1 {
      s4: Shell only
      s5: Snapshot only
      s6: Snapshot on top, tapped
      s7: Shell on top, document loading
      s8: Live document
      s9: Snapshot on top, document loading
      s10: Live document, snapshot kept
      s11: Live document, takes taps, snapshot kept
      [*] --> s4
      [*] --> s5
      s4 --> s7: the frame goes live [when At rest, the frame in view at 30% or more]
      s5 --> s6: you tap the snapshot [when At rest, the frame in view at 30% or more or At rest, the frame near or under 30%]
      s6 --> s9: the frame goes live [when At rest, the frame in view at 30% or more]
      s7 --> s8: the document paints
      s8 --> s10: the review build keeps the snapshot
      s9 --> s11: the document paints
      s7 --> s4: a far frame stops [when At rest, the frame far]
      s8 --> s4: a far frame stops [when At rest, the frame far]
      s9 --> s5: a far frame stops [when At rest, the frame far]
      s10 --> s5: a far frame stops [when At rest, the frame far]
      s11 --> s5: a far frame stops [when At rest, the frame far]
    }
  }
```

## Rules

- `NoBlankBox`: a white box never shows. A document is on top only when it painted.
- `ASnapshotCoversTheShell`: a frame that has a snapshot never shows a grey box. Until its document paints, the snapshot is on top.
- `NoAppStartsUnasked`: the app of a frame with a snapshot starts only after a tap.
- `ATapNeedsASnapshot`: a tap lasts only while the frame has a snapshot.
