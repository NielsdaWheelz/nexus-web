---------------------------- MODULE EditorHandoff ----------------------------
EXTENDS Naturals
CONSTANT Kinds, Policy
ASSUME Kinds \subseteq BOOLEAN /\ Policy \in {"retain", "prune"}
VARIABLES birth, written, receipt, window, recovered, focused, visible
v == <<birth,written, receipt, window, recovered, focused, visible>>

\* One skipped placement. A birth has no stored edge. A move has a stored
\* source. A coherent window and the rejected-placement receipt may arrive in
\* either order. The move's repair may require an additional store read.
Init == /\ birth \in Kinds /\ written = FALSE /\ receipt = FALSE /\ window = FALSE
        /\ recovered = FALSE /\ focused = TRUE
        /\ visible = IF birth THEN "newborn" ELSE "destination"
Commit == /\ ~written /\ written' = TRUE
          /\ UNCHANGED <<birth,receipt,window,recovered,focused,visible>>
Read == /\ written /\ ~window /\ window' = TRUE
        /\ visible' = IF Policy = "prune" /\ birth /\ receipt
                       THEN "absent" ELSE visible
        /\ UNCHANGED <<birth,written,receipt,recovered,focused>>
Receive == /\ written /\ ~receipt /\ receipt' = TRUE
           /\ visible' = IF birth /\ ( ~focused \/ (Policy = "prune" /\ window))
                          THEN "absent" ELSE visible
           /\ UNCHANGED <<birth,written,window,recovered,focused>>
Repair == /\ ~birth /\ receipt /\ ~recovered /\ recovered' = TRUE
          /\ visible' = IF Policy = "prune" /\ window THEN visible ELSE "source"
          /\ UNCHANGED <<birth,written,receipt,window,focused>>
Blur == /\ focused /\ focused' = FALSE
        /\ visible' = IF birth /\ receipt THEN "absent" ELSE visible
        /\ UNCHANGED <<birth,written,receipt,window,recovered>>

Settled == written /\ receipt /\ window /\ (birth \/ recovered)
Next == Commit \/ Read \/ Receive \/ Repair \/ Blur \/ (Settled /\ UNCHANGED v)
Spec == Init /\ [][Next]_v /\ WF_v(Commit) /\ WF_v(Receive) /\ WF_v(Read) /\ WF_v(Repair)
KeepsCaret == (birth /\ focused) => visible = "newborn"
RepairsSource == (~birth /\ recovered) => visible = "source"
Settles == <>Settled
=============================================================================
