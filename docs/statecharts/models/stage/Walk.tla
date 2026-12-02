---- MODULE Walk ----
\* SPEC-stage-walk.md, design B: the person walks the stage frames of a canvas in the walk player.
\* Three frames: "projects" (screen projects, state shown), "projects-failed" (screen projects,
\* state failed) and "assets" (screen assets, state shown). The screen projects has a link to the
\* path of assets and a link to "/help", which no frame has. The screen assets has a link to the
\* path of projects. In the frame "projects", a call waits: the pick "failed" has a frame, and the
\* pick "empty" has none.
\*
\* A link click in the frame posts "go": the player shows the frame of that path, or keeps the step
\* and says that no frame has the path. A pick changes the state in the frame: the player shows the
\* frame of the new state, or keeps the step and says the state is off the stage. Compare shows the
\* frame of the step in each variant, and no step changes while it shows. Request opens a pin on
\* the frame that shows. Escape closes the pin first, then Compare, then the walk.
\*
\* PinOffStage = TRUE (chart stage-walk-pin-off-stage) lets the person pin a request while the
\* screen shows a state off the stage: the pin goes on the key of a frame that does not show.
EXTENDS Naturals, Sequences

CONSTANT PinOffStage

Frames == {"projects", "projects-failed", "assets"}
Links == {"/projects/p1/assets", "/projects", "/help"}
LinksOf(f) == IF f = "assets" THEN {"/projects"} ELSE {"/projects/p1/assets", "/help"}
FrameOfPath(h) == IF h = "/projects/p1/assets" THEN "assets" ELSE IF h = "/projects" THEN "projects" ELSE "-"
Picks == {"failed", "empty"}
FrameOfPick(s) == IF s = "failed" THEN "projects-failed" ELSE "-"
LinkMoves == UNION {{<<f, FrameOfPath(l)>> : l \in LinksOf(f)} : f \in Frames}
Moves == {m \in LinkMoves : m[2] # "-"} \cup {<<"projects", "projects-failed">>}
MaxSteps == 3

VARIABLES
  mode,   \* "canvas", "walk" or "compare"
  trail,  \* the frames of the steps; the last one shows
  told,   \* what the bar says: "none", "noFrame" (a link to a path with no frame), "offStage"
  ask     \* "off", or "open": a request pin open on the frame that shows

vars == <<mode, trail, told, ask>>

Shown == trail[Len(trail)]

Init == mode = "canvas" /\ trail = <<>> /\ told = "none" /\ ask = "off"

Free == mode = "walk" /\ ask = "off"

\* Walk on a stage frame.
StartWalk(f) ==
  /\ mode = "canvas"
  /\ mode' = "walk" /\ trail' = <<f>> /\ told' = "none" /\ ask' = "off"

\* A click on a link in the frame: the frame posts "go" with the path.
Go(h) ==
  /\ Free /\ Len(trail) < MaxSteps /\ h \in LinksOf(Shown)
  /\ IF FrameOfPath(h) # "-"
       THEN trail' = Append(trail, FrameOfPath(h)) /\ told' = "none"
       ELSE told' = "noFrame" /\ UNCHANGED trail
  /\ UNCHANGED <<mode, ask>>

\* A pick of an answer for the call that waits: the frame posts its new state.
Pick(s) ==
  /\ Free /\ Len(trail) < MaxSteps /\ Shown = "projects" /\ told # "offStage"
  /\ IF FrameOfPick(s) # "-"
       THEN trail' = Append(trail, FrameOfPick(s)) /\ told' = "none"
       ELSE told' = "offStage" /\ UNCHANGED trail
  /\ UNCHANGED <<mode, ask>>

\* Back: the step before, or the frame of the step again when the screen is off the stage.
Back ==
  /\ Free /\ (Len(trail) > 1 \/ told # "none")
  /\ trail' = IF Len(trail) > 1 THEN SubSeq(trail, 1, Len(trail) - 1) ELSE trail
  /\ told' = "none"
  /\ UNCHANGED <<mode, ask>>

Compare ==
  /\ mode \in {"walk", "compare"} /\ ask = "off"
  /\ mode' = IF mode = "walk" THEN "compare" ELSE "walk"
  /\ UNCHANGED <<trail, told, ask>>

\* Request: a press on the frame that shows opens a pin there.
Pin ==
  /\ Free /\ (PinOffStage \/ told # "offStage")
  /\ ask' = "open"
  /\ UNCHANGED <<mode, trail, told>>

Send ==
  /\ ask = "open"
  /\ ask' = "off"
  /\ UNCHANGED <<mode, trail, told>>

Close ==
  /\ mode # "canvas" /\ ask = "off"
  /\ mode' = "canvas" /\ trail' = <<>> /\ told' = "none"
  /\ UNCHANGED ask

Escape ==
  /\ mode # "canvas"
  /\ IF ask = "open" THEN ask' = "off" /\ UNCHANGED <<mode, trail, told>>
     ELSE IF mode = "compare" THEN mode' = "walk" /\ UNCHANGED <<trail, told, ask>>
     ELSE mode' = "canvas" /\ trail' = <<>> /\ told' = "none" /\ UNCHANGED ask

Next ==
  \/ \E f \in Frames : StartWalk(f)
  \/ \E h \in Links : Go(h)
  \/ \E s \in Picks : Pick(s)
  \/ Back \/ Compare \/ Pin \/ Send \/ Close \/ Escape

Spec == Init /\ [][Next]_vars

TypeOK ==
  /\ mode \in {"canvas", "walk", "compare"}
  /\ trail \in Seq(Frames) /\ Len(trail) <= MaxSteps
  /\ told \in {"none", "noFrame", "offStage"}
  /\ ask \in {"off", "open"}
  /\ (mode = "canvas") <=> (trail = <<>>)

\* "Each move comes from the code": each step is the target of a link or a pick in the step before.
EachStepFollowsTheStepBefore == \A i \in 1..(Len(trail) - 1) : <<trail[i], trail[i + 1]>> \in Moves

\* "Back goes one step back."
BackShowsTheStepBefore == [][(Back /\ Len(trail) > 1) => Shown' = trail[Len(trail) - 1]]_vars

\* "A link or a pick with no frame keeps the step, and the bar says so."
NoFrameKeepsTheStep == [][told' \in {"noFrame", "offStage"} => trail' = trail]_vars

\* "A pin in the player is a request on that frame": a pin opens only while the screen shows the
\* state of the frame of the step. Breaks with PinOffStage: stage-walk-pin-off-stage.
APinIsOnTheFrameThatShows == ask = "open" => told # "offStage"

\* "A request on a frame keeps its frame key": while a pin is open, no step changes the frame.
APinStaysOnItsFrame == [][(ask = "open" /\ mode' # "canvas") => Shown' = Shown]_vars

\* "Compare shows the same state": while Compare shows, no step changes.
CompareKeepsTheStep == [][(mode = "compare" /\ mode' # "canvas") => trail' = trail]_vars
====
