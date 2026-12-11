------------------------- MODULE MenuReloadHistory -------------------------
(* A selected reload closes the last sheet or has no closing traversal.
   Settle represents popstate and the following frame that reconciles the address.
   Fairness assumes that the browser delivers those callbacks. *)
CONSTANT WaitForTraversal
VARIABLES history, command, owner, remedy
vars == <<history, command, owner, remedy>>

Init ==
  /\ history \in {"Marked", "Traversing", "Stable"}
  /\ command = "Idle"
  /\ owner = TRUE
  /\ remedy = TRUE

Choose ==
  /\ command = "Idle" /\ owner /\ remedy
  /\ command' = "Waiting"
  /\ history' = IF history = "Marked" THEN "Scheduled" ELSE history
  /\ UNCHANGED <<owner, remedy>>

Reconcile ==
  /\ history = "Scheduled" /\ history' = "Traversing"
  /\ UNCHANGED <<command, owner, remedy>>

Settle ==
  /\ history = "Traversing" /\ history' = "Stable"
  /\ UNCHANGED <<command, owner, remedy>>

Retire == /\ owner /\ owner' = FALSE /\ UNCHANGED <<history, command, remedy>>
Remedy == /\ remedy' = ~remedy /\ UNCHANGED <<history, command, owner>>

Run ==
  /\ command = "Waiting" /\ (~WaitForTraversal \/ history = "Stable")
  /\ command' = IF ~owner \/ ~remedy THEN "Refused"
                ELSE IF history # "Stable" THEN "Collided"
                ELSE "Reload"
  /\ UNCHANGED <<history, owner, remedy>>

Next == Choose \/ Reconcile \/ Settle \/ Retire \/ Remedy \/ Run
Spec == Init /\ [][Next]_vars /\ WF_vars(Reconcile) /\ WF_vars(Settle) /\ WF_vars(Run)

TypeOK ==
  /\ history \in {"Marked", "Scheduled", "Traversing", "Stable"}
  /\ command \in {"Idle", "Waiting", "Refused", "Collided", "Reload"}
  /\ owner \in BOOLEAN /\ remedy \in BOOLEAN
NoReloadRace == command # "Collided"
CurrentReload == [][(command # "Reload" /\ command' = "Reload") => (owner /\ remedy)]_vars
Completes == (command = "Waiting") ~> (command # "Waiting")
=============================================================================
