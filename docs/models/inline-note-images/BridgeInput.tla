------------------------------- MODULE BridgeInput -------------------------------
EXTENDS Naturals, Sequences
CONSTANT Mode
VARIABLE s
vars == <<s>>

Requests == {"feed", "commit", "inline"}
Capacity == 2
Size(request) == IF request = "inline" THEN 1 ELSE 2
InputOwner == {r \in Requests : s.phase[r] \in {"begin", "chunks"}}
Reserved == IF s.reserved = {} THEN 0
            ELSE IF s.reserved \subseteq {"feed"} \/ s.reserved \subseteq {"commit"}
                 THEN 2 ELSE 4

Init == s = [phase |-> [r \in Requests |-> "idle"], wire |-> <<>>,
             reserved |-> {}, valid |-> TRUE]

Start(r) ==
    /\ s.phase[r] = "idle" /\ (InputOwner = {} \/ Mode = "unfenced")
    /\ s' = [s EXCEPT !.phase[r] = IF r = "inline" THEN "posted" ELSE "begin",
                     !.wire = Append(@, <<IF r = "inline" THEN "inline" ELSE "begin", r>>)]

\* Release the caller's input slot after posting invoke or discard.
Post(r, op) ==
    /\ IF op = "invoke" THEN s.phase[r] = "chunks" ELSE s.phase[r] \in {"begin", "chunks"}
    /\ s' = [s EXCEPT !.phase[r] = IF op = "invoke" THEN "posted" ELSE "done",
                     !.wire = IF op = "discard" /\ Mode = "skip_discard"
                              THEN @ ELSE Append(@, <<op, r>>)]

\* Native consumes messages on the port in send order. Both invoke and
\* discard remove the input reservation before a later admission.
Deliver ==
    /\ Len(s.wire) > 0
    /\ LET take == IF Mode = "reordered" THEN Len(s.wire) ELSE 1
           op == s.wire[take][1]
           r == s.wire[take][2]
           admit == Reserved + Size(r) <= Capacity
       IN s' = [s EXCEPT !.wire = SubSeq(@, 1, take - 1) \o SubSeq(@, take + 1, Len(@)),
             !.valid = @ /\ CASE op \in {"begin", "inline"} -> admit
                              [] op = "invoke" -> r \in s.reserved
                              [] OTHER -> TRUE,
             !.reserved = CASE op = "begin" /\ admit -> @ \cup {r}
                             [] op = "inline" -> @
                             [] OTHER -> @ \ {r},
             !.phase[r] = CASE op = "begin" /\ @ = "begin" -> "chunks"
                            [] op \in {"invoke", "inline"} -> "response"
                            [] OTHER -> @]

Receive(r) == s.phase[r] = "response" /\ s' = [s EXCEPT !.phase[r] = "done"]
Next == (\E r \in Requests : Start(r) \/ Post(r, "invoke") \/ Post(r, "discard") \/ Receive(r)) \/ Deliver
Spec == Init /\ [][Next]_vars

SafeInput == s.valid /\ Reserved <= Capacity
OneInputOwner == \A a, b \in InputOwner : a = b
NoConcurrentResponses == ~\E a, b \in Requests : a # b /\ s.phase[a] = "response" /\ s.phase[b] = "response"
===================================================================================
