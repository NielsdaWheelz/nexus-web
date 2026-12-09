-------------------------- MODULE BranchDormancy --------------------------
EXTENDS Naturals
CONSTANTS KeepEmpty, UseCurrentGeometry
VARIABLES rawEmpty, projectedEmpty, near, phase, requests
vars == <<rawEmpty, projectedEmpty, near, phase, requests>>

\* One branch at a fixed viewport. The projection's rows and gaps count even
\* without mounted DOM. An asleep branch keeps an estimate until it can read.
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
MoveLastChild == /\ phase = "loaded" /\ ~projectedEmpty /\ projectedEmpty'=TRUE
                 /\ UNCHANGED <<rawEmpty, near, phase, requests>>
ObserveEmpty == /\ projectedEmpty /\ ~rawEmpty /\ rawEmpty'=TRUE
                /\ UNCHANGED <<projectedEmpty, near, phase, requests>>
Next == Sleep \/ Wake \/ Receive \/ MoveLastChild \/ ObserveEmpty \/ UNCHANGED vars
Spec == Init /\ [][Next]_vars

OneReadAtFixedViewport == requests <= 1
NoStaleSlot == projectedEmpty => phase = "loaded"
=============================================================================
