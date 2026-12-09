--------------------------- MODULE FittedCapture ---------------------------
EXTENDS Naturals

CONSTANT Mode
VARIABLE s
vars == <<s>>

\* One validated capture can finish after its account retires. The original
\* has independent custody. Only the dispatch of this occurrence takes its fit.
Init == s = [epoch |-> 0, phase |-> "reading", bitmap |-> "worker",
             view |-> "absent", uses |-> 0, disk |-> "empty", ack |-> FALSE]
WorkerReply ==
    /\ s.bitmap = "worker"
    /\ s' = IF s.phase = "reading" \/ Mode = "accept_retired"
           THEN [s EXCEPT !.phase = "prepared", !.bitmap = "editor"]
           ELSE [s EXCEPT !.bitmap = "closed"]
Insert ==
    /\ s.phase = "prepared" /\ s.bitmap = "editor"
    /\ s' = [s EXCEPT !.phase = "inserted", !.bitmap = "canvas",
                      !.view = "fitted", !.uses = @ + 1]
Cancel ==
    /\ s.phase \in {"reading", "prepared"}
    /\ s' = [s EXCEPT !.phase = "cancelled",
                      !.bitmap = IF @ = "editor" THEN "closed" ELSE @]
Save ==
    /\ s.phase = "inserted" /\ s.epoch = 0 /\ s.disk = "empty"
    /\ s' = [s EXCEPT !.disk = IF Mode = "store_fit" THEN "fitted" ELSE "original"]
Receipt ==
    /\ s.disk # "empty" /\ ~s.ack
    /\ s' = [s EXCEPT !.ack = TRUE,
                      !.bitmap = IF Mode = "receipt_closes_canvas" /\ @ = "canvas" THEN "closed" ELSE @]
Remove ==
    /\ s.view = "fitted"
    /\ s' = [s EXCEPT !.view = "absent", !.bitmap = "closed"]
Open ==
    /\ s.epoch = 0 /\ s.disk = "original" /\ s.view = "absent"
    /\ s' = IF Mode = "reuse_fit"
            THEN [s EXCEPT !.view = "fitted", !.bitmap = "canvas", !.uses = @ + 1]
            ELSE [s EXCEPT !.view = "original"]
RetireAccount ==
    /\ s.epoch = 0
    /\ s' = [s EXCEPT !.epoch = 1, !.phase = "cancelled", !.view = "absent",
                       !.bitmap = IF @ = "worker" THEN @ ELSE "closed"]

Next == WorkerReply \/ Insert \/ Cancel \/ Save \/ Receipt \/ Remove \/ Open \/ RetireAccount
Spec == Init /\ [][Next]_vars
Owned == (s.bitmap = "editor") = (s.phase = "prepared")
         /\ (s.bitmap = "canvas") = (s.view = "fitted")
         /\ s.uses <= 1
AccountLocal == s.epoch = 1 => s.phase = "cancelled" /\ s.view = "absent"
ExactCustody == s.disk \in {"empty", "original"} /\ (s.ack => s.disk = "original")
=============================================================================
