--------------------------- MODULE CaretWindow ---------------------------
EXTENDS Naturals, FiniteSets
CONSTANT Policy
Edges == {"a", "b"}
Nil == "none"
Blank == [fresh |-> FALSE, full |-> FALSE, targets |-> {}, prefix |-> {}]
VARIABLES live, focus, switched, ranges, issued, count, phase, reply, frame
v == <<live, focus, switched, ranges, issued, count, phase, reply, frame>>

\* Two confirmed local occurrences outside a retained prefix, in one branch.
\* A current snapshot can follow an independent unlink. Each targeted range
\* returns its edge if still live; a partial prefix can also contain it.
Samples(keys) == [fresh: BOOLEAN, full: BOOLEAN, targets: SUBSET keys, prefix: SUBSET Edges]
Rows(r) == IF ~r.fresh THEN {} ELSE IF r.full THEN live ELSE live \cap (r.targets \cup r.prefix)
Effect(r) == CASE focus = Nil -> "released" [] ~r.fresh -> "overlay"
                 [] focus \in Rows(r) -> "ranked"
                 [] r.full \/ focus \in r.targets -> "withdrawn" [] OTHER -> "gap"

Init == /\ live \in SUBSET Edges /\ focus = "a" /\ switched = FALSE
        /\ ranges = {} /\ issued = {} /\ count = 0
        /\ phase = "waiting" /\ reply = Blank /\ frame = "overlay"

NeedsRange(r) == /\ focus # Nil /\ r.fresh /\ ~r.full /\ focus \notin Rows(r)
                 /\ Policy # "eager"
                 /\ (Policy = "repeatMiss" \/ focus \notin (IF Policy = "retag" THEN ranges ELSE r.targets))

Ask == /\ ranges' = ranges \cup {focus} /\ issued' = issued \cup {focus}
       /\ count' = IF count < 3 THEN count + 1 ELSE 3
       /\ phase' = "waiting" /\ reply' = Blank /\ UNCHANGED frame

\* Earlier branch reads retain the overlay. Replacing a request cancels its
\* result. The retag mutant misattributes an old prefix to the expanded query.
Receive(r) == /\ phase = "waiting" /\ (r.targets = ranges \/ Policy = "retag")
              /\ IF NeedsRange(r) THEN Ask
                 ELSE /\ phase' = "checking" /\ reply' = r /\ UNCHANGED <<ranges,issued,count,frame>>
              /\ UNCHANGED <<live,focus,switched>>
Fresh == \E r \in Samples(issued): r.fresh /\ Receive(r)
Older == \E r \in Samples(issued): ~r.fresh /\ Receive(r)

\* Document acquisition may yield. Recheck the real focus just before the
\* proposal replaces the current projection; the earlyFocus mutant skips it.
Seal == /\ phase = "checking"
        /\ IF Policy # "earlyFocus" /\ NeedsRange(reply) THEN Ask
           ELSE /\ frame' = Effect(reply) /\ phase' = IF reply.fresh THEN "done" ELSE "waiting"
                /\ reply' = Blank /\ UNCHANGED <<ranges,issued,count>>
        /\ UNCHANGED <<live,focus,switched>>
Switch == /\ phase # "done" /\ ~switched /\ focus' \in {"b", Nil} /\ switched' = TRUE
          /\ UNCHANGED <<live,ranges,issued,count,phase,reply,frame>>
\* The viewport may retire old demands. A pending range for the active
\* occurrence survives replanning, even before its first row is published.
Replan == /\ phase # "done" /\ \E e \in ranges:
               /\ (e # focus \/ Policy = "dropActive") /\ ranges' = ranges \ {e}
          /\ phase' = "waiting" /\ reply' = Blank /\ UNCHANGED <<live,focus,switched,issued,count,frame>>
Next == Fresh \/ Older \/ Seal \/ Switch \/ Replan \/ (phase = "done" /\ UNCHANGED v)
Spec == Init /\ [][Next]_v /\ SF_v(Fresh) /\ WF_v(Seal)

KeepsRankOrProvesRemoval == frame # "gap"
OneRequestPerFocus == count = Cardinality(issued)
Settles == <>(phase = "done")
=========================================================================
