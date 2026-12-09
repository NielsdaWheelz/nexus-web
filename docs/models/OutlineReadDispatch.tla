------------------------ MODULE OutlineReadDispatch -------------------------
EXTENDS FiniteSets, Naturals, Sequences
CONSTANTS Passive, Direct, Writes, Idle
Jobs == Passive \cup Direct \cup Writes
VARIABLES offered, waiting, fifo, active, settled, stopped, delivered, ordinary
vars == <<offered, waiting, fifo, active, settled, stopped, delivered, ordinary>>
Items(seq) == {seq[i] : i \in 1..Len(seq)}
Ordinary(seq) == SelectSeq(seq, LAMBDA j: j \notin Passive)
Lent == Passive \cap (Items(fifo) \cup {active})

Init == /\ offered = {} /\ waiting = <<>> /\ fifo = <<>> /\ active = Idle
        /\ settled = <<>> /\ stopped = {} /\ delivered = {} /\ ordinary = <<>>

Offer(j) ==
    /\ j \in Jobs \ offered
    /\ offered' = offered \cup {j}
    /\ IF j \in Passive
          THEN /\ waiting' = Append(waiting, j) /\ UNCHANGED <<fifo, ordinary>>
          ELSE /\ fifo' = Append(fifo, j) /\ ordinary' = Append(ordinary, j) /\ UNCHANGED waiting
    /\ UNCHANGED <<active, settled, stopped, delivered>>

Release ==
    /\ waiting # <<>> /\ Lent = {}
    /\ fifo' = Append(fifo, Head(waiting)) /\ waiting' = Tail(waiting)
    /\ UNCHANGED <<offered, active, settled, stopped, delivered, ordinary>>

Stop(j) ==
    /\ j \in (Direct \cup Passive) \cap (offered \ (stopped \cup Items(settled)))
    /\ stopped' = stopped \cup {j}
    /\ UNCHANGED <<offered, waiting, fifo, active, settled, delivered, ordinary>>

Start ==
    /\ active = Idle /\ fifo # <<>>
    /\ LET j == Head(fifo) IN
          IF j \in stopped
             THEN /\ settled' = Append(settled, j) /\ UNCHANGED active
             ELSE /\ active' = j /\ UNCHANGED settled
    /\ fifo' = Tail(fifo)
    /\ UNCHANGED <<offered, waiting, stopped, delivered, ordinary>>

Finish(ok) ==
    /\ active # Idle
    /\ settled' = Append(settled, active) /\ active' = Idle
    /\ delivered' = IF ok /\ active \notin stopped THEN delivered \cup {active} ELSE delivered
    /\ UNCHANGED <<offered, waiting, fifo, stopped, ordinary>>

Next == Release \/ Start \/ (\E ok \in BOOLEAN : Finish(ok)) \/
        (\E j \in Jobs : Offer(j) \/ Stop(j))
Spec == Init /\ [][Next]_vars /\ WF_vars(Release) /\ WF_vars(Start) /\ WF_vars(\E ok \in BOOLEAN : Finish(ok))

Accounted ==
    LET running == IF active = Idle THEN <<>> ELSE <<active>>
        positions == waiting \o fifo \o running \o settled
    IN Items(positions) = offered /\ Len(positions) = Cardinality(offered)
OnePassive == Cardinality(Lent) <= 1
OrdinaryOrder == Ordinary(settled \o (IF active = Idle THEN <<>> ELSE <<active>>) \o fifo) = ordinary
LiveDispatch == [][(active' # Idle /\ active' # active) => active' \notin stopped]_vars
LiveDelivery == [][(delivered' \ delivered) \cap stopped = {}]_vars
EveryOfferSettles == \A j \in Jobs : (j \in offered) ~> (j \in Items(settled))
=============================================================================
