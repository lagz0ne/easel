---- MODULE SiteSnapshot ----
\* The snapshot of a frame in a review build (SPEC-site.md rules 47 to 52). One frame on the canvas.
\* A snapshot is the HTML of its document after it painted, with no scripts. The snapshot is on top of
\* the shell, and the frame goes live only after a tap. After a frame with no snapshot paints, the
\* review build keeps its snapshot. The rules of the line (the centre first, one load at a time) are in
\* SiteCanvas.tla.

EXTENDS Naturals

Zones == {"in", "near", "far"}

VARIABLES gesture,  \* "rest" or "moving" (a drag, a scroll, a pinch, a zoom button, a jump)
          zone,     \* the frame is "in" view, "near" (within one view) or "far"
          zoom,     \* "read" (30% or more) or "small" (under 30%)
          live,     \* the frame has a document (the iframe has its src)
          painted,  \* the document of the frame has painted (its load event)
          top,      \* what is on top in the box of the frame: "shell", "snapshot" or "document"
          snapped,  \* the review build keeps a snapshot of the frame
          tapped    \* the person tapped the frame, and it did not stop since

vars == <<gesture, zone, zoom, live, painted, top, snapped, tapped>>

Cover == IF snapped THEN "snapshot" ELSE "shell"

Init ==
  /\ gesture = "rest"
  /\ zone = "in"
  /\ zoom = "read"
  /\ live = FALSE
  /\ painted = FALSE
  /\ snapped \in BOOLEAN
  /\ top = Cover
  /\ tapped = FALSE

\* A drag, a scroll, a pinch, a zoom button or a jump: the camera moves anywhere.
YouPanOrZoom ==
  /\ gesture' = "moving"
  /\ zone' \in Zones
  /\ zoom' \in {"read", "small"}
  /\ UNCHANGED <<live, painted, top, snapped, tapped>>

TheCanvasRests ==
  /\ gesture = "moving"
  /\ gesture' = "rest"
  /\ UNCHANGED <<zone, zoom, live, painted, top, snapped, tapped>>

\* At rest, the person taps the frame in view that shows its snapshot. It waits to go live.
YouTapTheFrame ==
  /\ gesture = "rest"
  /\ zone = "in" /\ snapped /\ ~live /\ ~tapped
  /\ tapped' = TRUE
  /\ UNCHANGED <<gesture, zone, zoom, live, painted, top, snapped>>

\* At rest, in view, at the read zoom: a frame with no snapshot goes live, and a frame with a snapshot
\* goes live after a tap. Its shell or its snapshot stays on top.
TheFrameGoesLive ==
  /\ gesture = "rest" /\ zone = "in" /\ zoom = "read" /\ ~live
  /\ ~snapped \/ tapped
  /\ live' = TRUE
  /\ top' = Cover
  /\ UNCHANGED <<gesture, zone, zoom, painted, snapped, tapped>>

\* The document paints; only then does it come on top.
ItPaints ==
  /\ live /\ ~painted
  /\ painted' = TRUE
  /\ top' = "document"
  /\ UNCHANGED <<gesture, zone, zoom, live, snapped, tapped>>

\* After the document paints, the review build keeps its snapshot.
TheSnapshotIsKept ==
  /\ painted /\ ~snapped
  /\ snapped' = TRUE
  /\ UNCHANGED <<gesture, zone, zoom, live, painted, top, tapped>>

\* At rest, a far frame stops: its document goes, and its snapshot or its shell shows. The tap ends.
TheFrameStops ==
  /\ gesture = "rest" /\ zone = "far" /\ live
  /\ live' = FALSE
  /\ painted' = FALSE
  /\ tapped' = FALSE
  /\ top' = Cover
  /\ UNCHANGED <<gesture, zone, zoom, snapped>>

Next == YouPanOrZoom \/ TheCanvasRests \/ YouTapTheFrame \/ TheFrameGoesLive \/ ItPaints
     \/ TheSnapshotIsKept \/ TheFrameStops

Spec == Init /\ [][Next]_vars

TypeOK ==
  /\ gesture \in {"rest", "moving"}
  /\ zone \in Zones /\ zoom \in {"read", "small"}
  /\ live \in BOOLEAN /\ painted \in BOOLEAN /\ snapped \in BOOLEAN /\ tapped \in BOOLEAN
  /\ top \in {"shell", "snapshot", "document"}

\* A white box never shows: a document is on top only when it painted.
NoBlankBox == top = "document" => live /\ painted

\* A frame that has a snapshot never shows a grey box: until its document paints, the snapshot is on top.
ASnapshotCoversTheShell == snapped => top # "shell"

\* The app of a frame with a snapshot starts only after a tap.
NoAppStartsUnasked == live /\ ~painted => ~snapped \/ tapped

\* A tap lasts only while the frame shows its snapshot or its document.
ATapNeedsASnapshot == tapped => snapped

====
