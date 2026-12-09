------------------------- MODULE MarkedEnter -------------------------
EXTENDS Integers
CONSTANT Policy
VARIABLES keyed, open, held, latch, packet, delimiter, writes, splits, fresh
v == <<keyed,open,held,latch,packet,delimiter,writes,splits,fresh>>
\* One marked source ("cat"). The marked Enter originates before the end;
\* its delivery can arrive on either side of that end. An independent later
\* Enter is separate. A keyless newline packet belongs to the open mark.
Init == /\ keyed \in BOOLEAN /\ open=TRUE /\ held=keyed
        /\ latch=IF keyed THEN "pending" ELSE "none"
        /\ packet="waiting" /\ delimiter="none" /\ writes=0 /\ splits=0 /\ fresh=FALSE
Owns == Policy # "flags" /\ (open \/ latch # "none")
AwaitingDelivery == latch \in {"pending", "forgotten"}
Deliver == /\ AwaitingDelivery
           /\ latch'=IF open \/ (latch="pending" /\ Policy # "delivery") THEN "down" ELSE "none"
           /\ UNCHANGED <<keyed,open,held,packet,delimiter,writes,splits,fresh>>
Intervene == /\ ~open /\ latch="pending"
             /\ latch'=IF Policy="intervene" THEN "forgotten" ELSE latch
             /\ UNCHANGED <<keyed,open,held,packet,delimiter,writes,splits,fresh>>
Paragraph == /\ packet="waiting" /\ ~fresh /\ (open \/ held) /\ ~AwaitingDelivery
             /\ packet'="paragraph" /\ splits'=IF Owns THEN splits ELSE splits+1
             /\ UNCHANGED <<keyed,open,held,latch,delimiter,writes,fresh>>
Newline == /\ open /\ packet="waiting" /\ ~AwaitingDelivery
           /\ packet'="newline"
           /\ delimiter'=IF latch # "none" /\ Policy # "flags" THEN "confirm" ELSE "split"
           /\ UNCHANGED <<keyed,open,held,latch,writes,splits,fresh>>
Release == /\ held /\ ~AwaitingDelivery /\ held'=FALSE
           /\ latch'=IF open /\ Policy # "release" THEN "released" ELSE "none"
           /\ UNCHANGED <<keyed,open,packet,delimiter,writes,splits,fresh>>
End == /\ open /\ open'=FALSE
       /\ latch'=IF latch="released" THEN "none" ELSE latch
       /\ UNCHANGED <<keyed,held,packet,delimiter,writes,splits,fresh>>
Transfer == /\ ~open /\ writes=0 /\ writes'=1
            /\ splits'=IF delimiter="split" THEN splits+1 ELSE splits
            /\ UNCHANGED <<keyed,open,held,latch,packet,delimiter,fresh>>
\* A fresh keyed return can itself flush the deferred transfer.
Fresh == /\ ~held /\ ~open /\ ~fresh /\ fresh'=TRUE /\ writes'=1
         /\ splits'=splits+1+(IF writes=0 /\ delimiter="split" THEN 1 ELSE 0)
         /\ UNCHANGED <<keyed,open,held,latch,packet,delimiter>>
Next == Deliver \/ Intervene \/ Paragraph \/ Newline \/ Release \/ End \/ Transfer \/ Fresh
Spec == Init /\ [][Next]_v
Exact == /\ writes \in 0..1 /\ (open => writes=0)
         /\ splits=(IF ~keyed /\ packet="newline" /\ writes=1 THEN 1 ELSE 0)
                   +(IF fresh THEN 1 ELSE 0)
=============================================================================
