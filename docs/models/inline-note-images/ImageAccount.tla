---------------------------- MODULE ImageAccount ----------------------------
EXTENDS Naturals
CONSTANT Mode
VARIABLE s
vars == <<s>>
A == "a"
B == "b"
None == "absent"
\* Both accounts have the same image key. Distinct values make confusion visible.
Pixels(a) == IF a = A THEN "a pixels" ELSE "b pixels"
Accounts == {A, B}
Init == s = [principal |-> A, lifetime |-> 1, display |-> None,
             ackEpoch |-> 0, applied |-> 0, replies |-> {}]

\* Private GET uses the bound principal. Delayed responses capture the lifetime.
Request ==
    LET owners == IF Mode = "unscoped" THEN Accounts ELSE {s.principal}
    IN  \E owner \in owners, action \in {"get","put"} :
        \E bytes \in (IF action = "get" THEN {Pixels(A), Pixels(B)} ELSE {Pixels(owner)}) :
          s' = [s EXCEPT !.replies = @ \cup
                {[action |-> action, epoch |-> s.lifetime, bytes |-> bytes, expected |-> Pixels(owner)]}]

\* Represents a completed retirement, followed by re-entry to the same or
\* another account. The byte custody precondition is checked in NoteImages.
Rebind ==
    /\ s.lifetime = 1
    /\ \E a \in Accounts : s' = [s EXCEPT !.principal = a, !.lifetime = 2,
                                  !.display = None, !.applied = 0, !.ackEpoch = 0]
Deliver ==
    \E r \in s.replies :
       LET consume == [s EXCEPT !.replies = @ \ {r}]
       IN s' = IF r.epoch = s.lifetime \/ Mode = "stale"
               THEN CASE r.action = "put" -> [consume EXCEPT !.ackEpoch = r.epoch]
                      [] r.bytes = r.expected \/ Mode = "wrong_content" ->
                            [consume EXCEPT !.display = r.bytes, !.applied = r.epoch]
                      [] OTHER -> consume
               ELSE consume
Next == Request \/ Rebind \/ Deliver
Spec == Init /\ [][Next]_vars
PrivateRead == s.display \in {None, Pixels(s.principal)}
LiveReply == {s.applied, s.ackEpoch} \subseteq {0, s.lifetime}
=============================================================================
