---- MODULE Pin ----
\* SPEC-stage-requests.md: a person pins a request on a stage frame while agents write the stage.
\* A request add is one SQLite transaction: it reads the stage keys, checks the key and saves, with
\* no step between them. The stage layer of the person shows the keys of its last read.
\* KeyCheck = FALSE is an add that skips the key check (chart stage-pin-no-key-check): a pin is
\* saved on a stage key that a write dropped. Pin.cfg has KeyCheck = TRUE.
EXTENDS Integers

CONSTANT KeyCheck

Keys == {"k1", "k2"}      \* two stage keys
Places == {"p1", "p2"}    \* two places in a frame
MaxRev == 3               \* model bound: no stage write past rev 3
Stages == {s \in SUBSET Keys : s # {}}

VARIABLES
  keys,      \* the stage keys of the canvas now
  rev,       \* the stage rev
  seen,      \* the stage keys that the stage layer of the person shows
  pinKey,    \* the stage key of the request; "-" when there is no request
  pinAt,     \* the place of the pin in its frame; "-" when there is no request
  pinThere,  \* the stage key was on the canvas when the add saved the request
  shown,     \* what the stage layer shows of the request: "none" | "on" | "gone"
  agentKey   \* the stage key that request.next gave to the agent; "-" before a claim

vars == <<keys, rev, seen, pinKey, pinAt, pinThere, shown, agentKey>>

ShownFor(k, s) == IF k = "-" THEN "none" ELSE IF k \in s THEN "on" ELSE "gone"

Init ==
  /\ keys = Keys /\ rev = 1 /\ seen = Keys
  /\ pinKey = "-" /\ pinAt = "-" /\ pinThere = FALSE
  /\ shown = "none" /\ agentKey = "-"

\* easel stage put: a write changes the members, and can drop a stage key (--allow-drop)
StageWrite(s) ==
  /\ rev < MaxRev
  /\ keys' = s /\ rev' = rev + 1
  /\ UNCHANGED <<seen, pinKey, pinAt, pinThere, shown, agentKey>>

\* the stage layer gets the stage again, and draws the pin on its key or as gone
Sync ==
  /\ seen # keys \/ shown # ShownFor(pinKey, keys)
  /\ seen' = keys /\ shown' = ShownFor(pinKey, keys)
  /\ UNCHANGED <<keys, rev, pinKey, pinAt, pinThere, agentKey>>

\* Request, a click on a stage frame that the layer shows, a text and Send
Add(k, p) ==
  /\ pinKey = "-" /\ k \in seen
  /\ IF KeyCheck /\ k \notin keys
       THEN UNCHANGED vars
       ELSE /\ pinKey' = k /\ pinAt' = p /\ pinThere' = (k \in keys)
            /\ shown' = ShownFor(k, seen)
            /\ UNCHANGED <<keys, rev, seen, agentKey>>

\* request.next as an agent: the claim gives the stage key of the request
Claim ==
  /\ pinKey # "-" /\ agentKey = "-"
  /\ agentKey' = pinKey
  /\ UNCHANGED <<keys, rev, seen, pinKey, pinAt, pinThere, shown>>

\* the person closes the request
Close ==
  /\ pinKey # "-"
  /\ pinKey' = "-" /\ pinAt' = "-" /\ pinThere' = FALSE /\ shown' = "none" /\ agentKey' = "-"
  /\ UNCHANGED <<keys, rev, seen>>

Done ==
  /\ rev = MaxRev
  /\ UNCHANGED vars

Next ==
  \/ \E s \in Stages : StageWrite(s)
  \/ Sync
  \/ \E k \in Keys, p \in Places : Add(k, p)
  \/ Claim
  \/ Close
  \/ Done

Spec == Init /\ [][Next]_vars

\* ---------- rules, in the reader's words ----------

\* SPEC-stage-requests.md, decision 3: a stage write never moves a pin.
APinKeepsItsPlace ==
  [][(pinKey # "-" /\ pinKey' # "-") => (pinKey' = pinKey /\ pinAt' = pinAt)]_vars

\* SPEC-stage-requests.md, decision 3: after the layer reads the stage, a pin on a dropped key shows gone.
APinOnAGoneKeyShowsGone == (pinKey # "-" /\ seen = keys /\ pinKey \notin keys) => shown = "gone"

\* SPEC-stage-requests.md, decision 2: an add on a stage key that the canvas does not have saves nothing.
\* Breaks with no key check: stage-pin-no-key-check.
AnAddOnAGoneKeySavesNothing == pinKey # "-" => pinThere

\* SPEC-stage-requests.md, decision 4: the agent gets the stage key of the pin.
TheAgentGetsTheKeyOfThePin == agentKey # "-" => agentKey = pinKey

TypeOK ==
  /\ keys \in Stages
  /\ rev \in 1..MaxRev
  /\ seen \in Stages
  /\ pinKey \in Keys \cup {"-"}
  /\ pinAt \in Places \cup {"-"}
  /\ pinThere \in BOOLEAN
  /\ shown \in {"none", "on", "gone"}
  /\ agentKey \in Keys \cup {"-"}
====
