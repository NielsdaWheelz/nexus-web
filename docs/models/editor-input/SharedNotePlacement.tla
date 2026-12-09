------------------------ MODULE SharedNotePlacement ------------------------
EXTENDS Integers, Sequences
CONSTANT RestoreAnchor
VARIABLES n, body, live, removed, placed, moved, sourceLink, targetLink, reordered
v == <<n,body,live,removed,placed,moved,sourceLink,targetLink,reordered>>
Facts == {"ancestor","anchor","parent","targetParent"}
\* The accepted burst is fixed: split S at a|b, type x into K, move K from P
\* to D, reorder K under D, edit independent U. K's stable id is fixed at input.
\* R--ancestor-->P--anchor-->S and Q-->S are two appearances of one body.
Standalone(ref) == body[ref]
Mirror == Standalone("S")
OriginalVisible == live["ancestor"] /\ live["parent"] /\ live["anchor"]
Original == [visible |-> OriginalVisible, text |-> IF OriginalVisible THEN Mirror ELSE <<>>]
Init == /\ n=0 /\ body=[S |-> <<"a","b">>, U |-> <<>>]
        /\ live=[f \in Facts |-> TRUE] /\ removed="none" /\ placed="waiting" /\ moved="waiting"
        /\ sourceLink=FALSE /\ targetLink=FALSE /\ reordered=FALSE

\* One peer change at any writer boundary. Removing the newborn's own
\* membership requires that membership to have been written first.
Peer(f) == /\ removed="none" /\ f \in Facts \cup {"newbornLink"}
           /\ (f="newbornLink" => sourceLink)
           /\ removed'=f /\ live'=IF f \in Facts THEN [live EXCEPT ![f]=FALSE] ELSE live
           /\ sourceLink'=IF f="newbornLink" THEN FALSE ELSE sourceLink
           /\ UNCHANGED <<n,body,placed,moved,targetLink,reordered>>
Split == /\ n=0 /\ n'=1
         /\ body'=[S |-> SubSeq(body["S"],1,1), K |-> SubSeq(body["S"],2,Len(body["S"])), U |-> body["U"]]
         /\ live'=IF RestoreAnchor /\ live["parent"] THEN [live EXCEPT !["anchor"]=TRUE] ELSE live
         /\ sourceLink'=(live'["parent"] /\ live'["anchor"])
         /\ placed'=IF sourceLink' THEN "applied" ELSE "skipped"
         /\ UNCHANGED <<removed,moved,targetLink,reordered>>
TypeK == /\ n=1 /\ n'=2 /\ body'=[body EXCEPT !["K"]= <<"x">> \o @]
         /\ UNCHANGED <<live,removed,placed,moved,sourceLink,targetLink,reordered>>
CanMove == placed="applied" /\ sourceLink /\ live["parent"] /\ live["targetParent"]
Move == /\ n=2 /\ n'=3 /\ moved'=IF CanMove THEN "applied" ELSE "skipped"
        /\ sourceLink'=IF CanMove THEN FALSE ELSE sourceLink
        /\ targetLink'=IF CanMove THEN TRUE ELSE targetLink
        /\ UNCHANGED <<body,live,removed,placed,reordered>>
Reorder == /\ n=3 /\ n'=4 /\ reordered'=(moved="applied" /\ targetLink /\ live["targetParent"])
           /\ UNCHANGED <<body,live,removed,placed,moved,sourceLink,targetLink>>
Other == /\ n=4 /\ n'=5 /\ body'=[body EXCEPT !["U"]=Append(@,"z")]
         /\ UNCHANGED <<live,removed,placed,moved,sourceLink,targetLink,reordered>>
Flush == Split \/ TypeK \/ Move \/ Reorder \/ Other
Next == Flush \/ (\E f \in Facts \cup {"newbornLink"} : Peer(f))
Spec == Init /\ [][Next]_v /\ WF_v(Flush)

OriginalKept == removed \notin {"ancestor","anchor","parent"}
Writing == /\ Mirror=(IF n=0 THEN <<"a","b">> ELSE <<"a">>)
           /\ Original=[visible |-> OriginalKept, text |-> IF OriginalKept THEN Mirror ELSE <<>>]
           /\ ("K" \in DOMAIN body)=(n>0)
           /\ (n>0 => Standalone("K")=(IF n=1 THEN <<"b">> ELSE <<"x","b">>))
           /\ Standalone("U")=(IF n=5 THEN <<"z">> ELSE <<>>)
PeerWins == /\ (removed \in Facts => ~live[removed])
            /\ (removed="newbornLink" => ~sourceLink)
Depends == /\ (placed="skipped" => moved # "applied")
           /\ (reordered => moved="applied") /\ ~(sourceLink /\ targetLink)
SplitWitness == [][(n=0 /\ n'=1 =>
  (placed'="applied") = (live["parent"] /\ live["anchor"]))]_v
MoveAtomic == [][(n=2 /\ n'=3 =>
  IF CanMove THEN moved'="applied" /\ ~sourceLink' /\ targetLink'
  ELSE moved'="skipped" /\ UNCHANGED <<sourceLink,targetLink>>)]_v
ReorderWitness == [][(n=3 /\ n'=4 =>
  reordered' = (moved="applied" /\ targetLink /\ live["targetParent"]))]_v
Finishes == <>(n=5)
=============================================================================
