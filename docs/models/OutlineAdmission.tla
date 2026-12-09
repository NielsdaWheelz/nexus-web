------------------------- MODULE OutlineAdmission -------------------------
EXTENDS Naturals
CONSTANT Branches
VARIABLES epoch, owner, urgent, ready, active, installed
vars == <<epoch, owner, urgent, ready, active, installed>>
Idle == [branch |-> "idle", token |-> 0]
Zero == [b \in Branches |-> 0]
Init == /\ epoch = Zero /\ owner = Zero /\ ready = Zero /\ installed = Zero
        /\ urgent = [b \in Branches |-> FALSE] /\ active = Idle

\* A new window request or invalidation has a new ownership token.
Request(b, immediate) ==
    /\ epoch[b] < 2
    /\ epoch' = [epoch EXCEPT ![b] = @ + 1]
    /\ owner' = [owner EXCEPT ![b] = epoch'[b]]
    /\ urgent' = [urgent EXCEPT ![b] = immediate]
    /\ ready' = [ready EXCEPT ![b] = 0]
    /\ installed' = [installed EXCEPT ![b] = 0]
    /\ UNCHANGED active

Retire(b) ==
    /\ owner[b] # 0
    /\ owner' = [owner EXCEPT ![b] = 0]
    /\ ready' = [ready EXCEPT ![b] = 0]
    /\ installed' = [installed EXCEPT ![b] = 0]
    /\ UNCHANGED <<epoch, urgent, active>>

Reply(b) ==
    /\ owner[b] # 0
    /\ ready' = [ready EXCEPT ![b] = owner[b]]
    /\ UNCHANGED <<epoch, owner, urgent, active, installed>>

Pending == {b \in Branches : ready[b] # 0}
Foreground == {b \in Pending : urgent[b]}

Start ==
    /\ active = Idle
    /\ \E b \in (IF Foreground = {} THEN Pending ELSE Foreground) :
         /\ active' = [branch |-> b, token |-> ready[b]]
         /\ ready' = [ready EXCEPT ![b] = 0]
    /\ UNCHANGED <<epoch, owner, urgent, installed>>

Finish(success) ==
    /\ active # Idle
    /\ LET b == active.branch IN
         IF success /\ active.token = owner[b]
           THEN /\ installed' = [installed EXCEPT ![b] = active.token]
                /\ urgent' = [urgent EXCEPT ![b] = FALSE]
           ELSE UNCHANGED <<installed, urgent>>
    /\ active' = Idle
    /\ UNCHANGED <<epoch, owner, ready>>

Next == Start \/ (\E success \in BOOLEAN : Finish(success)) \/
        (\E b \in Branches : Retire(b) \/ Reply(b) \/ \E immediate \in BOOLEAN : Request(b, immediate))
Spec == Init /\ [][Next]_vars
Owned == \A b \in Branches : /\ ready[b] \in {0, owner[b]} /\ installed[b] \in {0, owner[b]}
Priority == [][(active = Idle /\ active' # Idle /\ Foreground # {}) => active'.branch \in Foreground]_vars
=============================================================================
