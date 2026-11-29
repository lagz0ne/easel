---- MODULE ViewerCases ----
\* easel viewer: the two views of a case group (SPEC-cases.md decisions 6 to 8, X13, X14).
\* One case group: the source frame and the case frames of its 2 cases, "empty" (the first) and
\* "many". The frame "other" is a frame of the page out of the group. Two tabs show the page:
\* "a" is the tab where the person writes requests, "b" is another tab or another person.
\*
\* A tab has the spread view or the stack view of the group, and the values on the screen of
\* the source frame: the values of a case, or values that are no case ("own"). The address of
\* the tab holds both: cases.<source frame id>=stack, and the frame values (SPEC-pieces rule 13).
\* A click on Stack gives the source frame the values of the first case (the person, choice A).
\* A person can write a link with cases.<source frame id>=stack, board values, and no values of
\* the source frame. Its open loads the tab again, so no pick of the tab stays. When the board
\* values give a case on the screen, the tab shows that case. When they are no case, the tab gets
\* the first case, as a click on Stack does, and its values in the address. An address with
\* values of the source frame is the address of a tab (AnOpenOfTheAddress): it keeps them.
\* A change of a value in Data or a switch can give values that are no case. The section Cases
\* marks the row of the case on the screen.
\*
\* Each tab puts each box of the page at a place. The places are of the server, so a view
\* change keeps them. StackPacks is the wrong design: the stack view packs the group, so the
\* section gets a smaller box and the frame "other" moves up. With StackPacks = TRUE, NoBoxMoves
\* breaks (viewer-cases-packed).
\*
\* In the request mode of tab "a", a click on a frame opens a textbox. Its frame is the frame of
\* the new request: on the source frame in the stack view, the case frame of the case on the
\* screen, at the same point. With values that are no case, the form shows the text "not a case".
\* While the textbox is open, the view and the values of the tab stay; the person sends or
\* cancels it first. A click on a frame of the group while the textbox is open moves the pin: the
\* textbox keeps its text and goes to the frame of a request at the new point.
\*
\* PinMove is the frame of a moved pin. "frameOfARequest" is the design. "clickedFrame" is the
\* wrong design: the pin goes on the clicked frame, so in the stack view a move on the source
\* frame leaves the case frame on the screen. With "clickedFrame",
\* ARequestGoesOnTheCaseOnTheScreen breaks (viewer-cases-pin-on-the-clicked-frame).
EXTENDS Naturals

CONSTANTS StackPacks, PinMove

Tabs == {"a", "b"}
Writer == "a"
CaseList == <<"empty", "many">>
CaseNames == {CaseList[i] : i \in 1..2}
FirstCase == CaseList[1]
NoCase == "own"
ValueSets == CaseNames \union {NoCase}
Views == {"spread", "stack"}
Source == "source"
Other == "other"
Section == "section"
CaseFrameOf == [c \in CaseNames |-> IF c = "empty" THEN "case empty" ELSE "case many"]
CaseFrames == {CaseFrameOf[c] : c \in CaseNames}
Frames == {Source, Other} \union CaseFrames
Boxes == Frames \union {Section}
Points == {"p1", "p2"}
None == "none"
NotACase == "not a case"
NoBox == <<"hidden">>
NoDraft == [frame |-> None, at |-> None, text |-> None]

BoxOfTheServer(x) == <<"box of", x>>
PackedBox(x) == <<"packed", x>>
Places == {BoxOfTheServer(x) : x \in Boxes} \union {PackedBox(x) : x \in Boxes}

VARIABLES
  view,     \* the view of the group in each tab
  shows,    \* the values on the screen of the source frame in each tab
  address,  \* the address of each tab: [cases, values]
  place,    \* the place of each box of the page in each tab
  marked,   \* the marked row of the section Cases in each tab
  draft     \* the textbox of a new request in tab "a": its frame, its point and its text

vars == <<view, shows, address, place, marked, draft>>

AddressOf(v, s) == [cases |-> IF v = "stack" THEN "stack" ELSE None, values |-> s]
ViewOf(a) == IF a.cases = "stack" THEN "stack" ELSE "spread"
RowOf(s) == IF s \in CaseNames THEN s ELSE None

PlacesOf(v) ==
  [x \in Boxes |->
     IF StackPacks /\ v = "stack" /\ x \in {Section, Other} THEN PackedBox(x) ELSE BoxOfTheServer(x)]

Hidden(t) == IF view[t] = "stack" THEN CaseFrames ELSE {}
Box(t, x) == IF x \in Hidden(t) THEN NoBox ELSE place[t][x]
OnScreen(t) == IF view[t] = "stack" /\ shows[t] \in CaseNames THEN shows[t] ELSE None
InTheGroup(t) == ({Source} \union CaseFrames) \ Hidden(t)

FrameOfARequest(f) ==
  IF f = Source /\ OnScreen(Writer) # None THEN CaseFrameOf[OnScreen(Writer)] ELSE f

NoCaseOnTheSource(f) ==
  /\ FrameOfARequest(f) = Source
  /\ view[Writer] = "stack"
  /\ shows[Writer] \notin CaseNames

TextOf(f) == IF NoCaseOnTheSource(f) THEN NotACase ELSE None

TypeOK ==
  /\ view \in [Tabs -> Views]
  /\ shows \in [Tabs -> ValueSets]
  /\ address \in [Tabs -> [cases : {"stack", None}, values : ValueSets]]
  /\ place \in [Tabs -> [Boxes -> Places]]
  /\ marked \in [Tabs -> CaseNames \union {None}]
  /\ draft \in {NoDraft} \union [frame : Frames, at : Points, text : {None, NotACase}]

Init ==
  /\ view = [t \in Tabs |-> "spread"]
  /\ shows = [t \in Tabs |-> NoCase]
  /\ address = [t \in Tabs |-> AddressOf("spread", NoCase)]
  /\ place = [t \in Tabs |-> PlacesOf("spread")]
  /\ marked = [t \in Tabs |-> None]
  /\ draft = NoDraft

NoTextbox(t) == t # Writer \/ draft = NoDraft

Shown(t, v, s, row) ==
  /\ view' = [view EXCEPT ![t] = v]
  /\ shows' = [shows EXCEPT ![t] = s]
  /\ address' = [address EXCEPT ![t] = AddressOf(v, s)]
  /\ place' = [place EXCEPT ![t] = PlacesOf(v)]
  /\ marked' = [marked EXCEPT ![t] = row]
  /\ UNCHANGED draft

AStack(t) ==
  /\ view[t] = "spread" /\ NoTextbox(t)
  /\ Shown(t, "stack", FirstCase, FirstCase)

ASpread(t) ==
  /\ view[t] = "stack" /\ NoTextbox(t)
  /\ Shown(t, "spread", shows[t], marked[t])

APickOfACase(t, c) ==
  /\ view[t] = "stack" /\ NoTextbox(t) /\ shows[t] # c
  /\ Shown(t, "stack", c, c)

AChangeOfAValue(t, s) ==
  /\ NoTextbox(t) /\ shows[t] # s
  /\ Shown(t, view[t], s, RowOf(s))

AnOpenOfTheAddress(t, u) ==
  /\ t # u /\ NoTextbox(t) /\ address[t] # address[u]
  /\ Shown(t, ViewOf(address[u]), address[u].values, RowOf(address[u].values))

CaseOrTheFirstCase(s) == IF s \in CaseNames THEN s ELSE FirstCase

AnOpenOfAStackAddress(t, boardValues) ==
  /\ NoTextbox(t)
  /\ Shown(t, "stack", CaseOrTheFirstCase(boardValues), CaseOrTheFirstCase(boardValues))

AClick(t, f, p) ==
  /\ t = Writer /\ draft = NoDraft /\ f \in InTheGroup(Writer)
  /\ draft' = [frame |-> FrameOfARequest(f), at |-> p, text |-> TextOf(f)]
  /\ UNCHANGED <<view, shows, address, place, marked>>

FrameOfAMove(f) == IF PinMove = "clickedFrame" THEN f ELSE FrameOfARequest(f)

TextOfAMove(f) == IF PinMove = "clickedFrame" THEN draft.text ELSE TextOf(f)

AMoveOfThePin(t, f, p) ==
  /\ t = Writer /\ draft # NoDraft /\ f \in InTheGroup(Writer)
  /\ draft' = [frame |-> FrameOfAMove(f), at |-> p, text |-> TextOfAMove(f)]
  /\ UNCHANGED <<view, shows, address, place, marked>>

TheTextboxEnds(t) ==
  /\ t = Writer /\ draft # NoDraft
  /\ draft' = NoDraft
  /\ UNCHANGED <<view, shows, address, place, marked>>

StepOf(t) ==
  \/ AStack(t)
  \/ ASpread(t)
  \/ \E c \in CaseNames : APickOfACase(t, c)
  \/ \E s \in ValueSets : AChangeOfAValue(t, s)
  \/ \E u \in Tabs : AnOpenOfTheAddress(t, u)
  \/ \E s \in ValueSets : AnOpenOfAStackAddress(t, s)
  \/ \E f \in Frames, p \in Points : AClick(t, f, p)
  \/ \E f \in Frames, p \in Points : AMoveOfThePin(t, f, p)
  \/ TheTextboxEnds(t)

Next == \E t \in Tabs : StepOf(t)

Spec == Init /\ [][Next]_vars

\* ---- Rules, in the reader's words ----

\* "The section, the source frame and each frame out of the group are at the place of the
\* server."
EachBoxIsTheBoxOfTheServer ==
  \A t \in Tabs : \A x \in Boxes \ CaseFrames : Box(t, x) = BoxOfTheServer(x)

\* "No box of the page moves when the view changes": a box that shows before and after a step
\* is at the same place.
NoBoxMoves ==
  [][\A t \in Tabs, x \in Boxes :
       (Box(t, x) # NoBox /\ Box(t, x)' # NoBox) => Box(t, x)' = Box(t, x)]_vars

\* "The address holds the view and the values of the tab": cases.<id>=stack only in the stack view.
TheAddressHoldsTheView == \A t \in Tabs : address[t] = AddressOf(view[t], shows[t])

\* "A tab that opens the address of another tab shows the same view and the same case."
TheAddressGivesTheSameView ==
  [][\A t, u \in Tabs :
       AnOpenOfTheAddress(t, u) => view'[t] = view[u] /\ shows'[t] = shows[u]]_vars

\* "A click on Stack shows the first case" (choice A).
StackShowsTheFirstCase == [][\A t \in Tabs : AStack(t) => OnScreen(t)' = FirstCase]_vars

\* "A tab that opens an address with the stack view and no values of the source frame shows the
\* case of its board values; with board values that are no case, it shows the first case, as a
\* click on Stack does."
AStackAddressShowsACase ==
  [][\A t \in Tabs, s \in ValueSets :
       AnOpenOfAStackAddress(t, s)
         => OnScreen(t)' = CaseOrTheFirstCase(s) /\ marked'[t] = OnScreen(t)']_vars

\* "A click on Spread keeps the values on the screen."
SpreadKeepsTheValues == [][\A t \in Tabs : ASpread(t) => shows'[t] = shows[t]]_vars

\* "The stack view shows values that are no case only after a change of a value, or an open of
\* an address with such values."
NoCaseOnlyAfterAChange ==
  [][\A t \in Tabs :
       (view'[t] = "stack" /\ shows'[t] = NoCase /\ ~(view[t] = "stack" /\ shows[t] = NoCase))
         => \/ \E s \in ValueSets : AChangeOfAValue(t, s)
            \/ \E u \in Tabs : AnOpenOfTheAddress(t, u)]_vars

\* "In the stack view, the marked row is the case on the screen; values that are no case mark
\* no row."
TheMarkedRowIsTheCaseOnTheScreen ==
  \A t \in Tabs : view[t] = "stack" => marked[t] = OnScreen(t)

\* "A request in the stack view with a case on the screen goes on that case frame."
ARequestGoesOnTheCaseOnTheScreen ==
  (draft # NoDraft /\ OnScreen(Writer) # None) => draft.frame = CaseFrameOf[OnScreen(Writer)]

\* "The request stays at the point of the last click": a click opens the textbox there, and a move
\* of the pin takes it to the new point.
ARequestStaysAtThePointOfTheClick ==
  [][\A f \in Frames, p \in Points :
       (AClick(Writer, f, p) \/ AMoveOfThePin(Writer, f, p)) => draft'.at = p]_vars

\* "With values that are no case, the request goes on the source frame, and the form says so."
ARequestOnNoCaseGoesOnTheSourceFrame ==
  (draft # NoDraft /\ view[Writer] = "stack" /\ shows[Writer] \notin CaseNames)
    => draft.frame = Source /\ draft.text = NotACase

\* "The form says that the values are not a case only on the source frame in the stack view,
\* with values that are no case."
TheNoCaseTextOnlyInTheStackView ==
  draft.text = NotACase =>
    /\ draft.frame = Source
    /\ view[Writer] = "stack"
    /\ OnScreen(Writer) = None

\* "The view of one tab never changes the view of another tab": each step of a tab keeps the
\* view, the values, the address, the places, the marked row and the textbox of each other tab.
OneTabNeverChangesAnother ==
  [][\A t \in Tabs : StepOf(t) =>
       \A u \in Tabs \ {t} :
         /\ view'[u] = view[u] /\ shows'[u] = shows[u] /\ address'[u] = address[u]
         /\ place'[u] = place[u] /\ marked'[u] = marked[u]
         /\ (u = Writer => draft' = draft)]_vars
====
