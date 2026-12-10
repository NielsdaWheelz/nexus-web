---------------------------- MODULE LegendCommit -----------------------------
(* The local authored snapshot is the serialization point. A card freezes an
   exact answer at admission. A note on an existing mark changes its text. *)
EXTENDS TLC

CONSTANTS IgnoreAnswer, RestoreColour, ReviveDeleted
VARIABLES mark, colour, card, note

vars == <<mark, colour, card, note>>
Revisions == {"A", "B"}
Colours == {"Yellow", "Pink"}
Write(phase, seen) == [phase |-> phase, seen |-> seen]
Idle == Write("Idle", "None")
Stored == Write("Stored", "None")
Refused == Write("Refused", "None")

TypeOK ==
  /\ mark \in Revisions \cup {"Gone"}
  /\ colour \in Colours
  /\ card \in {Idle, Stored, Refused} \cup {Write("Queued", r) : r \in Revisions}
  /\ note \in {Idle, Stored, Refused} \cup {Write("Queued", c) : c \in Colours}

Init == mark = "A" /\ colour = "Yellow" /\ card = Idle /\ note = Idle

QueueCard ==
  /\ card = Idle /\ mark \in Revisions /\ card' = Write("Queued", mark)
  /\ UNCHANGED <<mark, colour, note>>
QueueNote ==
  /\ note = Idle /\ mark \in Revisions /\ note' = Write("Queued", colour)
  /\ UNCHANGED <<mark, colour, card>>

Delete == mark \in Revisions /\ mark' = "Gone" /\ UNCHANGED <<colour, card, note>>
Relocate == mark = "A" /\ mark' = "B" /\ UNCHANGED <<colour, card, note>>
Recolour == mark \in Revisions /\ colour' \in Colours \ {colour} /\ UNCHANGED <<mark, card, note>>

CommitCard ==
  /\ card.phase = "Queued"
  /\ card' = IF mark = card.seen \/ IgnoreAnswer THEN Stored ELSE Refused
  /\ UNCHANGED <<mark, colour, note>>
CommitNote ==
  /\ note.phase = "Queued"
  /\ note' = IF mark # "Gone" \/ ReviveDeleted THEN Stored ELSE Refused
  /\ IF mark = "Gone" /\ ReviveDeleted THEN mark' \in Revisions ELSE UNCHANGED mark
  /\ colour' = IF RestoreColour /\ note' = Stored THEN note.seen ELSE colour
  /\ UNCHANGED card

Next == QueueCard \/ QueueNote \/ Delete \/ Relocate \/ Recolour \/ CommitCard \/ CommitNote
Spec == Init /\ [][Next]_vars

ExactAnswer == [][card.phase = "Queued" /\ card' = Stored => mark = card.seen]_vars
NoteLeavesColour == [][note.phase = "Queued" /\ note' = Stored => UNCHANGED colour]_vars
NoRevival == [][mark = "Gone" => mark' = "Gone"]_vars
=============================================================================
