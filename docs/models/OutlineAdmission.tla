------------------------- MODULE OutlineAdmission -------------------------
EXTENDS Naturals, FiniteSets
CONSTANT Branches
VARIABLES epoch, owner, urgent, revision, ready, active, installed, solo
vars == <<epoch, owner, urgent, revision, ready, active, installed, solo>>
Absent == [token |-> 0, at |-> 0]
Empty == [b \in Branches |-> Absent]
Zero == [b \in Branches |-> 0]
Members(group) == {b \in Branches : group[b].token # 0}
Init == /\ epoch = Zero /\ owner = Zero /\ installed = Zero
        /\ ready = Empty /\ active = Empty /\ revision = 0 /\ solo = FALSE
        /\ urgent = [b \in Branches |-> FALSE]

Request(b, immediate) ==
    /\ epoch[b] < 2
    /\ epoch' = [epoch EXCEPT ![b] = @ + 1]
    /\ owner' = [owner EXCEPT ![b] = epoch'[b]]
    /\ urgent' = [urgent EXCEPT ![b] = immediate]
    /\ ready' = [ready EXCEPT ![b] = Absent]
    /\ installed' = [installed EXCEPT ![b] = 0]
    /\ UNCHANGED <<active, revision, solo>>

Retire(b) ==
    /\ owner[b] # 0
    /\ owner' = [owner EXCEPT ![b] = 0]
    /\ ready' = [ready EXCEPT ![b] = Absent]
    /\ installed' = [installed EXCEPT ![b] = 0]
    /\ UNCHANGED <<epoch, urgent, active, revision, solo>>

Reply(b) ==
    /\ owner[b] # 0
    /\ ready' = [ready EXCEPT ![b] = [token |-> owner[b], at |-> revision]]
    /\ UNCHANGED <<epoch, owner, urgent, active, installed, revision, solo>>

Advance == /\ revision = 0 /\ revision' = 1
           /\ UNCHANGED <<epoch, owner, urgent, ready, active, installed, solo>>
Pending == Members(ready)
Foreground == {b \in Pending : urgent[b]}

Start ==
    /\ active = Empty
    /\ \E group \in SUBSET Pending :
         /\ Cardinality(group) \in 1..2
         /\ Foreground # {} => Cardinality(group) = 1 /\ group \subseteq Foreground
         /\ solo => Cardinality(group) = 1
         /\ Cardinality({ready[b].at : b \in group}) = 1
         /\ active' = [b \in Branches |-> IF b \in group THEN ready[b] ELSE Absent]
         /\ ready' = [b \in Branches |-> IF b \in group THEN Absent ELSE ready[b]]
    /\ solo' = FALSE
    /\ UNCHANGED <<epoch, owner, urgent, installed, revision>>

Finish(success) ==
    LET group == Members(active)
        current == \A b \in group : active[b].token = owner[b] /\ active[b].at = revision
    IN /\ group # {}
       /\ IF success /\ current
             THEN /\ installed' = [b \in Branches |-> IF b \in group THEN active[b].token ELSE installed[b]]
                  /\ urgent' = [b \in Branches |-> IF b \in group THEN FALSE ELSE urgent[b]]
                  /\ solo' = FALSE /\ UNCHANGED ready
             ELSE /\ solo' = (Cardinality(group) > 1 /\ \E b \in group : active[b].at = revision)
                  /\ ready' = [b \in Branches |->
                         IF solo' /\ b \in group /\ active[b].token = owner[b] /\ active[b].at = revision /\ ready[b] = Absent
                           THEN active[b] ELSE ready[b]]
                  /\ UNCHANGED <<installed, urgent>>
       /\ active' = Empty
       /\ UNCHANGED <<epoch, owner, revision>>

Next == Start \/ Advance \/ (\E success \in BOOLEAN : Finish(success)) \/
        (\E b \in Branches : Retire(b) \/ Reply(b) \/ \E immediate \in BOOLEAN : Request(b, immediate))
Spec == Init /\ [][Next]_vars
Owned == \A b \in Branches : /\ ready[b].token \in {0, owner[b]} /\ installed[b] \in {0, owner[b]}
OneRevision == Cardinality({active[b].at : b \in Members(active)}) <= 1
Fresh == [][\A b \in Branches : (installed'[b] # 0 /\ installed'[b] # installed[b]) => active[b].at = revision]_vars
Priority == [][(active = Empty /\ active' # Empty /\ Foreground # {}) => Members(active') \subseteq Foreground]_vars
=============================================================================
