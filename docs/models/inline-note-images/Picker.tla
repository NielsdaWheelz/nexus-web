------------------------------- MODULE Picker -------------------------------
\* One launcher. Two distinct request identities suffice to witness a late
\* result completing another request. A result can be either a URI or cancel.
CONSTANT Mode
VARIABLES slot, outstanding, delivered
vars == <<slot, outstanding, delivered>>
Owners == {"A", "B"}
None == <<"none", "none">>

Init == /\ slot = "idle" /\ outstanding = {} /\ delivered = None

\* An accepted Android launch allocates its slot. A launch failure stutters.
Choose(owner) ==
    /\ slot = "idle" /\ owner \notin outstanding
    /\ slot' = owner /\ outstanding' = outstanding \cup {owner}
    /\ UNCHANGED delivered

\* The caller cancels, or the Activity is recreated without its old waiter.
\* A recreated idle or already-draining launcher needs no further change.
Retire ==
    /\ slot \in Owners
    /\ slot' = IF Mode = "release_early" THEN "idle" ELSE "draining"
    /\ UNCHANGED <<outstanding, delivered>>

Result(origin) ==
    /\ origin \in outstanding
    /\ delivered' = IF slot \in Owners THEN <<origin, slot>> ELSE None
    /\ slot' = "idle" /\ outstanding' = outstanding \ {origin}

Next == Retire \/ (\E owner \in Owners : Choose(owner) \/ Result(owner))
Spec == Init /\ [][Next]_vars

SameOwner == delivered[1] = delivered[2]
SlotMatches == CASE slot = "idle" -> outstanding = {}
                 [] slot = "draining" -> \E owner \in Owners : outstanding = {owner}
                 [] OTHER -> outstanding = {slot}
=============================================================================
