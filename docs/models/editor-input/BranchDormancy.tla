-------------------------- MODULE BranchDormancy --------------------------
EXTENDS Naturals
CONSTANTS KeepEmpty, UseCurrentGeometry
VARIABLES rawEmpty, projectedEmpty, near, phase, requests
vars == <<rawEmpty, projectedEmpty, near, phase, requests>>

\* One branch at a fixed viewport. Its last read and projected children can
\* differ after a local move. A branch with rows may begin asleep after a scroll.
Init == /\ rawEmpty \in BOOLEAN /\ projectedEmpty \in BOOLEAN /\ near \in BOOLEAN
        /\ phase \in IF projectedEmpty THEN {"loaded"} ELSE {"loaded", "dormant"}
        /\ requests = 0

Sleep == /\ phase = "loaded" /\ (projectedEmpty \/ ~near)
         /\ (~KeepEmpty \/ ~rawEmpty) /\ (~UseCurrentGeometry \/ ~projectedEmpty)
         /\ phase' = "dormant" /\ UNCHANGED <<rawEmpty, projectedEmpty, near, requests>>
Wake == /\ phase = "dormant" /\ near
        /\ phase' = "reading" /\ requests' = IF requests < 2 THEN requests + 1 ELSE 2
        /\ UNCHANGED <<rawEmpty, projectedEmpty, near>>
Receive == /\ phase = "reading" /\ phase' = "loaded"
           /\ UNCHANGED <<rawEmpty, projectedEmpty, near, requests>>
Next == Sleep \/ Wake \/ Receive \/ UNCHANGED vars
Spec == Init /\ [][Next]_vars

OneReadAtFixedViewport == requests <= 1
NoStaleSlot == projectedEmpty => phase = "loaded"
=============================================================================
