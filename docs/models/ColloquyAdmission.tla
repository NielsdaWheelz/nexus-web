-------------------------- MODULE ColloquyAdmission --------------------------
EXTENDS Naturals

\* One command. The index may confirm server admission without presenting that
\* turn in the invoking visit. An exact body can appear in either visit mode.
CONSTANTS IgnoreVisit, TreatIndexAsPaint, SkipHandoff
VARIABLES phase, view, origin, saved, indexed, shown, receipt
vars == <<phase, view, origin, saved, indexed, shown, receipt>>

Visits == {<<1, "Latest">>, <<1, "Centred">>, <<2, "Latest">>}
Init ==
  /\ phase = "Ready"
  /\ view \in Visits
  /\ origin = view
  /\ saved = FALSE /\ indexed = FALSE /\ shown = FALSE /\ receipt = FALSE

Press ==
  /\ phase = "Ready"
  /\ phase' = "Busy" /\ origin' = view
  /\ UNCHANGED <<view, saved, indexed, shown, receipt>>
Navigate ==
  /\ view' \in Visits \ {view}
  /\ UNCHANGED <<phase, origin, saved, indexed, shown, receipt>>
Save ==
  /\ phase \in {"Busy", "Unknown"} /\ ~saved
  /\ saved' = TRUE
  /\ UNCHANGED <<phase, view, origin, indexed, shown, receipt>>
Index ==
  /\ saved /\ ~indexed
  /\ indexed' = TRUE
  /\ UNCHANGED <<phase, view, origin, saved, shown, receipt>>
Present ==
  /\ indexed /\ view = origin /\ phase = "Busy" /\ ~shown
  /\ shown' = TRUE
  /\ UNCHANGED <<phase, view, origin, saved, indexed, receipt>>
Accept ==
  /\ saved /\ phase = "Busy"
  /\ receipt' = TRUE /\ phase' = "Done"
  /\ UNCHANGED <<view, origin, saved, indexed, shown>>
Lose ==
  /\ phase = "Busy" /\ phase' = "Unknown"
  /\ UNCHANGED <<view, origin, saved, indexed, shown, receipt>>
Resend ==
  /\ phase = "Unknown" /\ phase' = "Busy"
  /\ UNCHANGED <<view, origin, saved, indexed, shown, receipt>>
Refuse ==
  /\ phase = "Busy" /\ ~saved /\ phase' = "Done"
  /\ UNCHANGED <<view, origin, saved, indexed, shown, receipt>>

Next == Press \/ Navigate \/ Save \/ Index \/ Present \/ Accept \/ Lose \/ Resend \/ Refuse
Spec == Init /\ [][Next]_vars

Framed ==
  /\ phase = "Busy"
  /\ IF IgnoreVisit THEN view[1] = origin[1] ELSE view = origin
  /\ ~((shown /\ ~SkipHandoff) \/ (indexed /\ TreatIndexAsPaint))

TypeOK ==
  /\ phase \in {"Ready", "Busy", "Unknown", "Done"}
  /\ view \in Visits /\ origin \in Visits
  /\ saved \in BOOLEAN /\ indexed \in BOOLEAN /\ shown \in BOOLEAN /\ receipt \in BOOLEAN
OwnedFrame == Framed => view = origin
NoDuplicate == Framed => ~shown
ImmediateFeedback == phase = "Busy" /\ view = origin /\ ~shown => Framed
ServerAuthority == (indexed \/ shown \/ receipt) => saved
===========================================================================
