----------------------------- MODULE CardsVisit -----------------------------
EXTENDS Naturals

CONSTANTS MaxVisit, MaxRevision
VARIABLES visit, next, pending, due, floor, active, previous
vars == <<visit, next, pending, due, floor, active, previous>>

NullEvent == [kind |-> "Other", shown |-> 0, source |-> 0, revision |-> 0, beforeFloor |-> 0]

Init == /\ visit = 0 /\ next = 1 /\ pending = 0
        /\ due = 1 /\ floor = 0 /\ active = TRUE /\ previous = NullEvent

Present == /\ active /\ visit = 0 /\ next <= MaxVisit /\ due >= floor
           /\ visit' = next /\ next' = next + 1
           /\ previous' = [NullEvent EXCEPT !.kind = "Present"]
           /\ UNCHANGED <<pending, due, floor, active>>
Leave == /\ visit # 0 /\ visit' = 0 /\ previous' = NullEvent
         /\ UNCHANGED <<next, pending, due, floor, active>>
Begin == /\ active /\ visit # 0 /\ pending = 0 /\ pending' = visit
         /\ previous' = NullEvent /\ UNCHANGED <<visit, next, due, floor, active>>
Publish == /\ due < MaxRevision /\ due' = due + 1 /\ previous' = NullEvent
           /\ UNCHANGED <<visit, next, pending, floor, active>>
RetireAccount == /\ active /\ active' = FALSE /\ previous' = NullEvent
                 /\ UNCHANGED <<visit, next, pending, due, floor>>

Settle == /\ pending # 0
          /\ \E revision \in 1..MaxRevision:
                /\ visit' = IF active /\ visit = pending THEN 0 ELSE visit
                /\ floor' = IF active /\ floor < revision THEN revision ELSE floor
                /\ previous' = [kind |-> "Settle", shown |-> visit, source |-> pending, revision |-> revision, beforeFloor |-> floor]
          /\ pending' = 0 /\ UNCHANGED <<next, due, active>>

Next == Present \/ Leave \/ Begin \/ Publish \/ RetireAccount \/ Settle
Spec == Init /\ [][Next]_vars

MatchingVisit == previous.kind = "Settle" =>
  visit = IF active /\ previous.shown = previous.source THEN 0 ELSE previous.shown
AcceptedRevision == previous.kind = "Settle" =>
  IF active THEN floor >= previous.revision /\ floor >= previous.beforeFloor ELSE floor = previous.beforeFloor
AdmittedRead == previous.kind = "Present" => due >= floor
=============================================================================
