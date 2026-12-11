------------------------------ MODULE HoldClock ------------------------------
EXTENDS Naturals

(* tracked menu presses. a frame or timer can deliver an old wake. a release
   also carries the hardware time, so an early release can arrive after the
   deadline. remove the matching press on cancellation or an invalid release. *)
CONSTANTS SameContact, AfterDeadline, WaitingOnly
VARIABLES id, phase, due, drag, opened, faults
vars == <<id, phase, due, drag, opened, faults>>

Contacts == 1..3
Phases == {"Idle", "Waiting", "Armed", "Open"}
Faults == {"Stale", "Early", "WrongPhase", "Duplicate"}

Init ==
  /\ id = 0 /\ phase = "Idle" /\ due = FALSE /\ drag = FALSE
  /\ opened = {} /\ faults = {}

Down ==
  /\ id < 3
  /\ id' = id + 1 /\ phase' = "Waiting" /\ due' = FALSE /\ drag' \in BOOLEAN
  /\ UNCHANGED <<opened, faults>>

Deadline ==
  /\ phase = "Waiting" /\ ~due /\ due' = TRUE
  /\ UNCHANGED <<id, phase, drag, opened, faults>>

Retire ==
  /\ phase # "Idle" /\ phase' = "Idle"
  /\ UNCHANGED <<id, due, drag, opened, faults>>

Open(contact) ==
  /\ phase' = "Open" /\ opened' = opened \cup {contact}
  /\ faults' = faults \cup {name \in {"Duplicate"} : contact \in opened}

Release(held) ==
  /\ phase \in {"Waiting", "Armed"}
  /\ (held => due)
  /\ IF held THEN Open(id)
     ELSE /\ phase' = "Idle" /\ UNCHANGED <<opened, faults>>
  /\ UNCHANGED <<id, due, drag>>

Wake(contact) ==
  /\ contact \in 1..id
  /\ ((contact = id /\ phase # "Idle") \/ ~SameContact)
  /\ (due \/ ~AfterDeadline)
  /\ (phase = "Waiting" \/ ~WaitingOnly)
  /\ phase' = IF drag THEN "Armed" ELSE "Open"
  /\ opened' = IF drag THEN opened ELSE opened \cup {contact}
  /\ faults' = faults \cup
       {name \in Faults :
          (name = "Stale" /\ (contact # id \/ phase = "Idle"))
          \/ (name = "Early" /\ ~due)
          \/ (name = "WrongPhase" /\ phase # "Waiting")
          \/ (name = "Duplicate" /\ ~drag /\ contact \in opened)}
  /\ UNCHANGED <<id, due, drag>>

Next == Down \/ Deadline \/ Retire \/ (\E held \in BOOLEAN : Release(held))
        \/ (\E contact \in Contacts : Wake(contact))
Spec == Init /\ [][Next]_vars

TypeOK ==
  /\ id \in 0..3 /\ phase \in Phases /\ due \in BOOLEAN /\ drag \in BOOLEAN
  /\ opened \subseteq Contacts /\ faults \subseteq Faults
Current == "Stale" \notin faults
Deliberate == "Early" \notin faults
Waiting == "WrongPhase" \notin faults
OneOpen == "Duplicate" \notin faults
=============================================================================
