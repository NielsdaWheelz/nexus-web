-------------------------- MODULE BranchDormancy --------------------------
EXTENDS Naturals
CONSTANT KeepEmpty
VARIABLES empty, near, phase, requests
vars == <<empty, near, phase, requests>>

\* One open branch that previously occupied space. Store revision, contents,
\* and viewport stay fixed. A nonempty branch may begin asleep after a scroll.
Init == /\ empty \in BOOLEAN /\ near \in BOOLEAN
        /\ phase \in IF empty THEN {"loaded"} ELSE {"loaded", "dormant"}
        /\ requests = 0

Sleep == /\ phase = "loaded" /\ (empty \/ ~near) /\ (~KeepEmpty \/ ~empty)
         /\ phase' = "dormant" /\ UNCHANGED <<empty, near, requests>>
Wake == /\ phase = "dormant" /\ near
        /\ phase' = "reading" /\ requests' = IF requests < 2 THEN requests + 1 ELSE 2
        /\ UNCHANGED <<empty, near>>
Receive == /\ phase = "reading" /\ phase' = "loaded"
           /\ UNCHANGED <<empty, near, requests>>
Next == Sleep \/ Wake \/ Receive \/ UNCHANGED vars
Spec == Init /\ [][Next]_vars

OneReadAtFixedViewport == requests <= 1
=============================================================================
