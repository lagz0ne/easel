---- MODULE SiteCanvas ----
\* The design site as one canvas (SPEC-site.md "The canvas of the site", rules 39 to 46). Two pages,
\* A and B, each one board with one frame. The camera, the menu with the address, and the frame of
\* each page move at the same time. A tap on the menu or a new address moves the camera to the board
\* of its page; no page loads again. A frame goes live only at rest, in view, at the read zoom
\* (30% or more), nearest first, one at a time. Its shell stays on top until it paints. A far frame
\* stops at rest.

EXTENDS FiniteSets, Naturals

CONSTANTS Together  \* how many frames load at the same time (1)

Pages == {"A", "B"}

Zones == {"in", "near", "far"}

VARIABLES gesture,  \* "rest" or "moving" (a drag, a scroll, a pinch, a zoom button, a jump)
          view,     \* the page whose board is at the centre of the view
          zoom,     \* "read" (30% or more) or "small" (under 30%)
          zone,     \* for the frame of each page: "in" (in view), "near" (within one view), "far"
          shown,    \* the page that the menu marks and the address names (one value: they never differ)
          jumped,   \* the camera is where the last jump put it: no pan or zoom since
          live,     \* for each page: its frame has a document (the iframe has its src)
          painted,  \* for each page: the document of its frame has painted (its load event)
          top,      \* for each page: what is on top in the box of its frame: "shell" or "document"
          jolt      \* what changed the live set while the camera moved: "none" or "other"

vars == <<gesture, view, zoom, zone, shown, jumped, live, painted, top, jolt>>

Moving == gesture = "moving"

Loading == {p \in Pages : live[p] /\ ~painted[p]}

\* A frame waits to go live: in view at the read zoom, with no document yet.
Waits(p) == zoom = "read" /\ zone[p] = "in" /\ ~live[p]

Init ==
  /\ gesture = "rest"
  /\ view = "A"
  /\ zoom = "read"
  /\ zone = [p \in Pages |-> IF p = "A" THEN "in" ELSE "near"]
  /\ shown = "A"
  /\ jumped = TRUE
  /\ live = [p \in Pages |-> FALSE]
  /\ painted = [p \in Pages |-> FALSE]
  /\ top = [p \in Pages |-> "shell"]
  /\ jolt = "none"

\* A drag, a scroll, a pinch or a zoom button: the camera moves anywhere. The board at the centre
\* is in view. The menu and the address wait for rest.
YouPanOrZoom ==
  /\ gesture' = "moving"
  /\ view' \in Pages
  /\ zoom' \in {"read", "small"}
  /\ zone' \in [Pages -> Zones]
  /\ zone'[view'] = "in"
  /\ jumped' = FALSE
  /\ jolt' = IF Moving THEN jolt ELSE "none"
  /\ UNCHANGED <<shown, live, painted, top>>

\* A tap on the menu, Back, Forward or a link: the menu and the address show the page at once, and
\* the camera moves to its board at the read zoom.
YouGoToAPage(p) ==
  /\ gesture' = "moving"
  /\ shown' = p
  /\ view' = p
  /\ zoom' = "read"
  /\ zone' \in [Pages -> Zones]
  /\ zone'[p] = "in"
  /\ jumped' = TRUE
  /\ jolt' = IF Moving THEN jolt ELSE "none"
  /\ UNCHANGED <<live, painted, top>>

\* The camera stops. The menu and the address show the page at the centre of the view.
TheCanvasRests ==
  /\ Moving
  /\ gesture' = "rest"
  /\ shown' = view
  /\ jolt' = "none"
  /\ UNCHANGED <<view, zoom, zone, jumped, live, painted, top>>

\* At rest, a waiting frame goes live: the frame at the centre first, one load at a time.
\* Its shell stays on top.
TheFrameGoesLive(p) ==
  /\ gesture = "rest"
  /\ Waits(p)
  /\ p # view => ~Waits(view)
  /\ Cardinality(Loading) < Together
  /\ live' = [live EXCEPT ![p] = TRUE]
  /\ painted' = [painted EXCEPT ![p] = FALSE]
  /\ top' = [top EXCEPT ![p] = "shell"]
  /\ jolt' = IF Moving THEN "other" ELSE "none"
  /\ UNCHANGED <<gesture, view, zoom, zone, shown, jumped>>

\* The document of a live frame paints; only then does it come on top of its shell.
ItPaints(p) ==
  /\ live[p] /\ ~painted[p]
  /\ painted' = [painted EXCEPT ![p] = TRUE]
  /\ top' = [top EXCEPT ![p] = "document"]
  /\ jolt' = "none"
  /\ UNCHANGED <<gesture, view, zoom, zone, shown, jumped, live>>

\* At rest, a far frame stops: its document goes, and its shell shows.
TheFrameStops(p) ==
  /\ gesture = "rest"
  /\ zone[p] = "far" /\ live[p]
  /\ live' = [live EXCEPT ![p] = FALSE]
  /\ painted' = [painted EXCEPT ![p] = FALSE]
  /\ top' = [top EXCEPT ![p] = "shell"]
  /\ jolt' = IF Moving THEN "other" ELSE "none"
  /\ UNCHANGED <<gesture, view, zoom, zone, shown, jumped>>

Next == YouPanOrZoom \/ TheCanvasRests
     \/ \E p \in Pages : YouGoToAPage(p) \/ TheFrameGoesLive(p) \/ ItPaints(p) \/ TheFrameStops(p)

Spec == Init /\ [][Next]_vars

TypeOK ==
  /\ gesture \in {"rest", "moving"}
  /\ view \in Pages /\ shown \in Pages
  /\ zoom \in {"read", "small"}
  /\ zone \in [Pages -> Zones]
  /\ jumped \in BOOLEAN
  /\ live \in [Pages -> BOOLEAN] /\ painted \in [Pages -> BOOLEAN]
  /\ top \in [Pages -> {"shell", "document"}]
  /\ jolt \in {"none", "other"}

\* The live set changes only at rest. (judged in code: the start and the stop run after the rest)
LiveSetOnlyAtRest == jolt = "none"

\* At most Together frames load at the same time.
OneLoadAtATime == Cardinality(Loading) <= Together

\* A white box never shows: a document is on top only when it painted.
NoBlankBox == \A p \in Pages : top[p] = "document" => live[p] /\ painted[p]

\* At rest, the menu and the address show the page at the centre of the view.
AtRestTheMenuShowsTheView == gesture = "rest" => shown = view

\* After a jump, until the next pan or zoom, the board of the page is in view at the read zoom.
AJumpLandsOnThePage == jumped => view = shown /\ zone[view] = "in" /\ zoom = "read"

\* The board at the centre of the view is always in view.
TheCentreIsInView == zone[view] = "in"

====
