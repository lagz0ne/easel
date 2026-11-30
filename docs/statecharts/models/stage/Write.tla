---- MODULE Write ----
\* SPEC-stage.md, decisions 12 and 13: two agents write the stage of one canvas. A stage write is
\* one SQLite transaction: it reads the stage rev, checks the base, the dropped stage keys and the
\* change, and writes, with no step between them.
\* BaseCheck = FALSE is a write that skips the base check (chart stage-write-no-base): an agent
\* with an old base writes over a stage that it never read. Write.cfg has BaseCheck = TRUE.
EXTENDS Integers

CONSTANT BaseCheck

Agents == {"A", "B"}
Keys == {"k1", "k2"}    \* two stage keys
Docs == {"x", "y"}      \* two looks of the members
MaxRev == 3             \* model bound: no stage write past rev 3
Stages == {s \in SUBSET Keys : s # {}}

VARIABLES
  keys,     \* the stage keys of the canvas now
  doc,      \* the look of the members now: "x" | "y" | "-" before the first write
  rev,      \* the stage rev
  base,     \* base[a]: the rev that agent a read last; -1 = it must read the heads again
  madeOn,   \* the base of the write that made the rev now; -1 before the first write
  allowed   \* the write that made the rev now had --allow-drop

vars == <<keys, doc, rev, base, madeOn, allowed>>

Init ==
  /\ keys = {} /\ doc = "-" /\ rev = 0
  /\ base = [a \in Agents |-> -1] /\ madeOn = -1 /\ allowed = FALSE

\* easel stage put, step 1: stage.heads gives the rev now
Read(a) ==
  /\ base[a] # rev
  /\ base' = [base EXCEPT ![a] = rev]
  /\ UNCHANGED <<keys, doc, rev, madeOn, allowed>>

\* stage.apply on an old base answers changed, and writes nothing
Changed(a) ==
  /\ BaseCheck /\ base[a] # -1 /\ base[a] # rev
  /\ base' = [base EXCEPT ![a] = -1]
  /\ UNCHANGED <<keys, doc, rev, madeOn, allowed>>

CanWrite(a) == base[a] # -1 /\ (~BaseCheck \/ base[a] = rev)

\* stage.apply that drops a stage key with no allowDrop answers keyGone: no step (a stutter)
\* stage.apply with no change answers same: no step (a stutter)
Applied(a, s, d, allow) ==
  /\ CanWrite(a) /\ rev < MaxRev
  /\ (keys \ s = {} \/ allow)
  /\ (s # keys \/ d # doc)
  /\ keys' = s /\ doc' = d /\ rev' = rev + 1
  /\ madeOn' = base[a] /\ allowed' = allow
  /\ base' = [base EXCEPT ![a] = rev + 1]

\* the end: the bound of the model
Done ==
  /\ rev = MaxRev
  /\ UNCHANGED vars

Next ==
  \/ \E a \in Agents :
       \/ Read(a) \/ Changed(a)
       \/ \E s \in Stages, d \in Docs, allow \in BOOLEAN : Applied(a, s, d, allow)
  \/ Done

Spec == Init /\ [][Next]_vars

\* ---------- rules, in the reader's words ----------

\* SPEC-stage.md, decision 13 (changed): each rev is made on the rev before it, so a write on an
\* old base never changes the stage. Breaks with no base check: stage-write-no-base.
EachRevIsMadeOnTheRevBefore == rev > 0 => madeOn = rev - 1

\* SPEC-stage.md, decision 13 (same): a write with no change keeps the rev.
AWriteWithNoChangeKeepsTheRev == [][(keys' = keys /\ doc' = doc) => rev' = rev]_vars

\* SPEC-stage.md, decision 13 (applied): each change raises the rev by one.
EachChangeRaisesTheRevByOne == [][(keys' # keys \/ doc' # doc) => rev' = rev + 1]_vars

\* SPEC-stage.md, decision 13 (keyGone): a stage key leaves only by a write with allowDrop.
AKeyLeavesOnlyWithAllowDrop == [][(keys \ keys' # {}) => allowed']_vars

TypeOK ==
  /\ keys \subseteq Keys
  /\ doc \in Docs \cup {"-"}
  /\ rev \in 0..MaxRev
  /\ base \in [Agents -> -1..MaxRev]
  /\ madeOn \in -1..MaxRev
  /\ allowed \in BOOLEAN
====
