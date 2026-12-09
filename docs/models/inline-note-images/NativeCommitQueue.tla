-------------------------- MODULE NativeCommitQueue --------------------------
\* One earlier serialized operation, a prepared image write, an ordinary
\* write and one read submitted after the image. Finishing a promise includes
\* rejection. The SQLite revision and ownership checks still decide admission
\* to durable storage; this model checks only the adapter's scheduling.
CONSTANT Mode
VARIABLE s
vars == <<s>>
Writers == {"image", "ordinary"}
Jobs == Writers \cup {"prior", "read"}
Settled == {j \in Jobs : s.job[j] = "settled"}
LeaseHolders == {w \in Writers : s.job[w] \in {"held", "posted"}}

Init == s = [job |-> [j \in Jobs |-> IF j = "prior" THEN "posted" ELSE "idle"],
             waits |-> [j \in Jobs |-> {}], tail |-> {"prior"},
             life |-> "open", closeWait |-> {}]

Begin(w) ==
    /\ s.life = "open" /\ s.job[w] = "idle"
    /\ s' = [s EXCEPT !.job[w] = "requested"]

\* command_begin may reply after close starts. A complete first snapshot is
\* already in memory. Reading it adds no dependency on the old JS queue.
Grant(w) ==
    /\ s.job[w] = "requested" /\ LeaseHolders = {}
    /\ s' = [s EXCEPT !.job[w] = "held"]

Post(w) ==
    /\ s.job[w] = "held"
    /\ IF s.life # "open" /\ Mode # "late_admission"
       THEN s' = [s EXCEPT !.job[w] = "rejected"]
       ELSE s' = [s EXCEPT !.job[w] = "posted",
                  !.waits[w] = IF w = "image" THEN {} ELSE s.tail,
                  !.tail = IF w = "ordinary" THEN {w}
                           ELSE IF Mode = "drop_write" THEN s.tail ELSE s.tail \cup {w}]

Read ==
    /\ s.job["read"] = "idle" /\ s.job["image"] \in {"posted", "settled"}
    /\ s' = [s EXCEPT !.job["read"] = "posted", !.waits["read"] = s.tail, !.tail = {"read"}]

Finish(j) ==
    /\ s.job[j] = "posted" /\ s.waits[j] \subseteq Settled
    /\ s' = [s EXCEPT !.job[j] = "settled"]

\* close sets the flag before waiting for sync to stop. 'await queue' then
\* captures one promise. It cannot acquire dependencies installed afterward.
StartClose == /\ s.life = "open" /\ s' = [s EXCEPT !.life = "stopping"]
JoinClose == /\ s.life = "stopping" /\ s' = [s EXCEPT !.life = "joining", !.closeWait = s.tail]
FinishClose == /\ s.life = "joining" /\ s.closeWait \subseteq Settled
               /\ s' = [s EXCEPT !.life = "closed"]

Next == (\E w \in Writers : Begin(w) \/ Grant(w) \/ Post(w))
        \/ (\E j \in Jobs : Finish(j)) \/ Read \/ StartClose \/ JoinClose \/ FinishClose
Spec == Init /\ [][Next]_vars

OneWriter == \A first, second \in LeaseHolders : first = second
ReadAfterBoth == s.job["read"] = "settled" => {"prior", "image"} \subseteq Settled
OrdinaryFIFO == s.job["ordinary"] = "settled" => "prior" \in Settled
CloseDrains == s.life = "closed" => "prior" \in Settled /\ \A w \in Writers : s.job[w] # "posted"
NoLateWrites == [][s.life # "open" => \A w \in Writers : s.job[w] = "held" => s'.job[w] # "posted"]_vars
=============================================================================
