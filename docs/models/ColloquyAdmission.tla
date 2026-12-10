-------------------------- MODULE ColloquyAdmission --------------------------
EXTENDS Naturals

\* One command. The index may confirm server admission without presenting that
\* turn in a visit centred on older messages. The receipt ends the command.
CONSTANTS IgnoreVisit, TreatIndexAsPaint, IgnoreIndex
VARIABLES phase, view, origin, saved, indexed, receipt
vars == <<phase, view, origin, saved, indexed, receipt>>

Visits == {<<1, "Latest">>, <<1, "Centred">>, <<2, "Latest">>}
Init ==
  /\ phase = "Ready"
  /\ view \in Visits
  /\ origin = view
  /\ saved = FALSE /\ indexed = FALSE /\ receipt = FALSE

Press ==
  /\ phase = "Ready"
  /\ phase' = "Busy" /\ origin' = view
  /\ UNCHANGED <<view, saved, indexed, receipt>>
Navigate ==
  /\ view' \in Visits \ {view}
  /\ UNCHANGED <<phase, origin, saved, indexed, receipt>>
Save ==
  /\ phase \in {"Busy", "Unknown"} /\ ~saved
  /\ saved' = TRUE
  /\ UNCHANGED <<phase, view, origin, indexed, receipt>>
Index ==
  /\ saved /\ ~indexed
  /\ indexed' = TRUE
  /\ UNCHANGED <<phase, view, origin, saved, receipt>>
Accept ==
  /\ saved /\ phase = "Busy"
  /\ receipt' = TRUE /\ phase' = "Done"
  /\ UNCHANGED <<view, origin, saved, indexed>>
Lose ==
  /\ phase = "Busy" /\ phase' = "Unknown"
  /\ UNCHANGED <<view, origin, saved, indexed, receipt>>
Resend ==
  /\ phase = "Unknown" /\ phase' = "Busy"
  /\ UNCHANGED <<view, origin, saved, indexed, receipt>>
Refuse ==
  /\ phase = "Busy" /\ ~saved /\ phase' = "Done"
  /\ UNCHANGED <<view, origin, saved, indexed, receipt>>

Next == Press \/ Navigate \/ Save \/ Index \/ Accept \/ Lose \/ Resend \/ Refuse
Spec == Init /\ [][Next]_vars

Presented == indexed /\ origin[2] = "Latest"
Framed ==
  /\ phase = "Busy"
  /\ IF IgnoreVisit THEN view[1] = origin[1] ELSE view = origin
  /\ ~(indexed /\ ~IgnoreIndex /\ (TreatIndexAsPaint \/ origin[2] = "Latest"))

TypeOK ==
  /\ phase \in {"Ready", "Busy", "Unknown", "Done"}
  /\ view \in Visits /\ origin \in Visits
  /\ saved \in BOOLEAN /\ indexed \in BOOLEAN /\ receipt \in BOOLEAN
OwnedFrame == Framed => view = origin
NoDuplicate == Framed => ~Presented
ImmediateFeedback == phase = "Busy" /\ view = origin /\ ~Presented => Framed
ServerAuthority == (indexed \/ receipt) => saved
===========================================================================
