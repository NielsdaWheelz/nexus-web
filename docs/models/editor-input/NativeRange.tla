----------------------------- MODULE NativeRange -----------------------------
EXTENDS Naturals, Sequences
CONSTANT AlsoDeletes
VARIABLES phase, text, writes
vars == <<phase, text, writes>>

\* a native delete selects x. the adjacent character retains its own identity.
\* each deletion and its save are one abstract effect.
Init == /\ phase = "beforeinput" /\ text = <<"x", "original">> /\ writes = 0

Route == /\ phase = "beforeinput" /\ phase' = "await-native"
         /\ IF AlsoDeletes = "application"
            THEN /\ text' = Tail(text) /\ writes' = writes + 1
            ELSE UNCHANGED <<text, writes>>

Fallback == /\ phase = "await-native" /\ AlsoDeletes = "fallback" /\ writes = 0
            /\ text' = Tail(text) /\ writes' = writes + 1 /\ UNCHANGED phase

Native == /\ phase = "await-native" /\ phase' = "done"
          /\ text' = Tail(text) /\ writes' = writes + 1

Next == Route \/ Fallback \/ Native \/ UNCHANGED vars
Spec == Init /\ [][Next]_vars

PreservesNeighbor == \E index \in DOMAIN text: text[index] = "original"
OneEffect == writes <= 1 /\ (phase = "done" => text = <<"original">> /\ writes = 1)
=============================================================================
