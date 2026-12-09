--------------------------- MODULE WorkMembership ---------------------------
\* One ref, two asynchronously delivered registers and one retained occurrence.
EXTENDS Naturals
CONSTANT MaxWrites
Registers == {"agenda", "waiting"}
None == "none"
VARIABLES history, revision, seen, hold
vars == <<history, revision, seen, hold>>

Listed(list) == history[seen[list]] = list
\* A hold overrides reads. If both list the ref, prefer the newer read.
Shown == IF hold # None THEN {hold}
         ELSE IF Listed("waiting") /\ (~Listed("agenda") \/ seen["waiting"] > seen["agenda"])
              THEN {"waiting"}
              ELSE IF Listed("agenda") THEN {"agenda"} ELSE {}

Init == /\ revision = 0
        /\ history = [i \in 0..MaxWrites |-> "agenda"]
        /\ seen = [list \in Registers |-> 0]
        /\ hold = None

Write == /\ revision < MaxWrites /\ revision' = revision + 1
         /\ \E next \in Registers \cup {None}: history' = [history EXCEPT ![revision'] = next]
         /\ UNCHANGED <<seen, hold>>
Read(list) == /\ seen[list] < revision
              /\ \E next \in (seen[list] + 1)..revision: seen' = [seen EXCEPT ![list] = next]
              /\ UNCHANGED <<history, revision, hold>>
Acquire == /\ hold = None /\ \E list \in Shown: hold' = list
           /\ UNCHANGED <<history, revision, seen>>
Release == /\ hold # None /\ hold' = None /\ UNCHANGED <<history, revision, seen>>
Next == Write \/ (\E list \in Registers: Read(list)) \/ Acquire \/ Release
Spec == Init /\ [][Next]_vars

Unique == ~("agenda" \in Shown /\ "waiting" \in Shown)
Retained == hold # None => Shown = {hold}
Settled == (hold = None /\ \A list \in Registers: seen[list] = revision) =>
           Shown = ({history[revision]} \intersect Registers)
=============================================================================
