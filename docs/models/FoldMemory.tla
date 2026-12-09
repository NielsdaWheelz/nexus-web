---------------------------- MODULE FoldMemory ----------------------------
EXTENDS Naturals, Sequences, FiniteSets
CONSTANTS Tabs, Rows
VARIABLES seen, opened, keyed, copies, issued, pending, device
vars == <<seen, opened, keyed, copies, issued, pending, device>>
Choices == {"open", "shut"}
EmptySets == [t \in Tabs |-> {}]
Init == /\ seen = EmptySets /\ opened = EmptySets /\ keyed = EmptySets
        /\ copies = [t \in Tabs |-> "unset"] /\ device = "unset"
        /\ issued = EmptySets /\ pending = [t \in Tabs |-> <<>>]

\* Rows are occurrences of the same note. A single edge is stored across tabs.
\* "proven" abstracts the current structural proof and eligibility by kind.
See(t, r, proven) ==
    /\ r \in keyed[t] \ seen[t]
    /\ seen' = [seen EXCEPT ![t] = @ \cup {r}]
    /\ opened' = [opened EXCEPT ![t] =
         IF copies[t] = "open" \/ (copies[t] = "unset" /\ proven /\ @ = {})
           THEN @ \cup {r} ELSE @]
    /\ UNCHANGED <<keyed, copies, issued, pending, device>>

Keep(t, choice) ==
    /\ Len(pending[t]) < 2
    /\ copies' = [copies EXCEPT ![t] = choice]
    /\ issued' = [issued EXCEPT ![t] = @ \cup {choice}]
    /\ pending' = [pending EXCEPT ![t] = Append(@, choice)]

Press(t, r) ==
    LET choice == IF r \in opened[t] THEN "shut" ELSE "open"
    IN /\ opened' = [opened EXCEPT ![t] =
             IF choice = "open" THEN @ \cup {r} ELSE @ \ {r}]
       /\ IF r \in keyed[t]
             THEN /\ seen' = [seen EXCEPT ![t] = @ \cup {r}]
                  /\ Keep(t, choice)
             ELSE UNCHANGED <<seen, copies, issued, pending>>
       /\ UNCHANGED <<keyed, device>>

Settle(t, r) ==
    /\ r \notin keyed[t]
    /\ keyed' = [keyed EXCEPT ![t] = @ \cup {r}]
    /\ IF r \in opened[t]
          THEN /\ seen' = [seen EXCEPT ![t] = @ \cup {r}]
               /\ Keep(t, "open")
          ELSE UNCHANGED <<seen, copies, issued, pending>>
    /\ UNCHANGED <<opened, device>>

Write(t, success) ==
    /\ pending[t] # <<>>
    /\ pending' = [pending EXCEPT ![t] = Tail(@)]
    /\ device' = IF success THEN Head(pending[t]) ELSE device
    /\ UNCHANGED <<seen, opened, keyed, copies, issued>>

Visit(t) ==
    /\ seen' = [seen EXCEPT ![t] = {}]
    /\ opened' = [opened EXCEPT ![t] = {}]
    /\ UNCHANGED <<keyed, copies, issued, pending, device>>

Next ==
    \/ \E t \in Tabs, r \in Rows :
         Press(t, r) \/ Settle(t, r) \/ \E proven \in BOOLEAN : See(t, r, proven)
    \/ \E t \in Tabs : Visit(t) \/ \E success \in BOOLEAN : Write(t, success)

Spec == Init /\ [][Next]_vars
Sound ==
    /\ \A t \in Tabs :
         /\ seen[t] \subseteq keyed[t] /\ opened[t] \subseteq Rows
         /\ copies[t] \in issued[t] \cup {"unset"}
         /\ \A i \in 1..Len(pending[t]) : pending[t][i] \in issued[t]
         /\ Len(pending[t]) > 0 => pending[t][Len(pending[t])] = copies[t]
    /\ device \in (UNION {issued[t] : t \in Tabs}) \cup {"unset"}
Passive == [][\A t \in Tabs, r \in Rows, proven \in BOOLEAN :
    See(t, r, proven) => UNCHANGED <<keyed, copies, issued, pending, device>>]_vars
OneFirstSight == [][\A t \in Tabs, r \in Rows, proven \in BOOLEAN :
    (copies[t] = "unset" /\ opened[t] # {} /\ See(t, r, proven)) => opened' = opened]_vars
=============================================================================
