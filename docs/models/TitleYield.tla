----------------------------- MODULE TitleYield -----------------------------
EXTENDS Naturals
CONSTANT MaxOwners
VARIABLES epoch, mounted, observing, armed, yielded, pending
vars == <<epoch, mounted, observing, armed, yielded, pending>>

Init == /\ epoch = 0 /\ pending = {}
        /\ mounted = FALSE /\ observing = FALSE /\ armed = FALSE /\ yielded = FALSE

Observe == /\ epoch < MaxOwners
           /\ epoch' = epoch + 1 /\ mounted' = TRUE /\ observing' = TRUE
           /\ pending' = pending \cup {epoch'}
           /\ UNCHANGED <<armed, yielded>>

Withdraw == /\ observing /\ observing' = FALSE
            /\ UNCHANGED <<epoch, mounted, armed, yielded, pending>>

Schedule == /\ observing /\ pending' = pending \cup {epoch}
            /\ UNCHANGED <<epoch, mounted, observing, armed, yielded>>

Attention == /\ observing /\ ~armed /\ armed' = TRUE
             /\ UNCHANGED <<epoch, mounted, observing, yielded, pending>>

Measure(owner, visible) ==
    /\ owner \in pending /\ pending' = pending \ {owner}
    /\ yielded' = IF observing /\ owner = epoch THEN visible ELSE yielded
    /\ UNCHANGED <<epoch, mounted, observing, armed>>

Unmount == /\ mounted /\ mounted' = FALSE /\ observing' = FALSE /\ armed' = FALSE /\ yielded' = FALSE
           /\ UNCHANGED <<epoch, pending>>

Next == Observe \/ Withdraw \/ Schedule \/ Attention \/ Unmount \/
        (\E owner \in pending, visible \in BOOLEAN : Measure(owner, visible))
Spec == Init /\ [][Next]_vars
Unmounted == ~mounted => ~observing /\ ~armed /\ ~yielded
ArmingPersists == [][(armed /\ mounted') => armed']_vars
MeasureOwned == [][(mounted' /\ yielded' # yielded) => observing /\ epoch \in pending \ pending']_vars
=============================================================================
