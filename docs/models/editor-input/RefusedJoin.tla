---------------------------- MODULE RefusedJoin ----------------------------
EXTENDS Naturals, Sequences
CONSTANT Policy
VARIABLES seen, items, hidden
v == <<seen, items, hidden>>
Messages == {"join","x","y"}
IDs(s) == {s[i] : i \in DOMAIN s}
Put(s, id) == IF id \in IDs(s) THEN s ELSE Append(s, id)

\* The ordinary source was filed independently before commit and keeps its
\* text. A local join copied that text to its destination under exact id "t".
\* Its following two admitted inserts name "t" and "x" as their anchors.
\* Model the durable reader. The accepted input order is fixed. Delivery can
\* reorder or duplicate any frame. Only the join's own copied item is hidden.
Init == /\ seen = [m \in Messages |-> 0] /\ items = <<>> /\ hidden = FALSE
Deliver(m) ==
  /\ seen[m] < 2
  /\ LET count == [seen EXCEPT ![m] = @ + 1]
         transfer == IF m = "join" /\ Policy # "drop" THEN Put(items,"t") ELSE items
         first == IF count["x"] > 0 /\ "t" \in IDs(transfer) THEN Put(transfer,"x") ELSE transfer
     IN /\ seen' = count
        /\ items' = IF count["y"] > 0 /\ "x" \in IDs(first) THEN Put(first,"y") ELSE first
        /\ hidden' = (hidden \/ (m = "join" /\ Policy = "paired"))

Next == \E m \in Messages : Deliver(m)
Spec == Init /\ [][Next]_v /\ \A m \in Messages : WF_v(Deliver(m))
Visible == SelectSeq(items, LAMBDA id : id # "t" \/ ~hidden)
AllDelivered == \A m \in Messages : seen[m] > 0
NoSecondCopy == "t" \notin IDs(Visible)
Once == \A i, j \in DOMAIN items : i # j => items[i] # items[j]
Anchors == /\ ("x" \in IDs(items) => "t" \in IDs(items))
           /\ ("y" \in IDs(items) => "x" \in IDs(items))
Writing == AllDelivered => Visible = <<"x","y">>
Settles == <>(AllDelivered /\ Visible = <<"x","y">>)
=============================================================================
