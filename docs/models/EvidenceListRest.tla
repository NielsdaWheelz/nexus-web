--------------------------- MODULE EvidenceListRest ---------------------------
(* One connections-list lifetime and one otherwise eligible note row.
   Time is measured from the window's observation of movement. A tick is
   50 ms in the checked instance: notes wait 3 ticks, layout waits 20.
   Timers cannot fire early; timers, frames and renders may all be delayed.
   An unobserved offset change wins over a due timer on the next frame.
   The two ports are collapsed to one pending-offset predicate. Equal
   sampled offsets have no observed movement. Layout's own acknowledged
   scroll adjustments do not count. Notes.tla owns request delivery. *)
EXTENDS Naturals

CONSTANTS NoteRest, LayoutRest,
          IgnoreOffset,         \* mutation: a passive effect trusts its old render
          ReleaseWithNotes      \* mutation: note rest also releases reservations

ASSUME /\ NoteRest \in Nat /\ LayoutRest \in Nat
       /\ 0 < NoteRest /\ NoteRest < LayoutRest

VARIABLES phase, elapsed, pendingOffset, renderedRest, intent

vars == <<phase, elapsed, pendingOffset, renderedRest, intent>>
mounted == phase # "closed"
noteRested == phase \in {"still", "waitLayout", "dueLayout"}
mayWant == renderedRest /\ noteRested /\ (~pendingOffset \/ IgnoreOffset)

Init ==
  /\ phase = "still"
  /\ elapsed = LayoutRest
  /\ pendingOffset = FALSE
  /\ renderedRest = TRUE
  /\ intent = "none"

TypeOK ==
  /\ phase \in {"still", "waitNotes", "dueNotes", "waitLayout", "dueLayout", "closed"}
  /\ elapsed \in 0..LayoutRest
  /\ pendingOffset \in BOOLEAN
  /\ renderedRest \in BOOLEAN
  /\ intent \in {"none", "passive", "press", "premature"}

Scroll ==
  /\ mounted
  /\ pendingOffset' = TRUE
  /\ UNCHANGED <<phase, elapsed, renderedRest>>

(* A scroll frame acknowledges the offsets; an aligned margin move
   restarts the same clock without acknowledging offsets. *)
Restart ==
  /\ mounted
  /\ IF pendingOffset THEN pendingOffset' \in BOOLEAN ELSE UNCHANGED pendingOffset
  /\ phase' = "waitNotes"
  /\ elapsed' = 0
  /\ UNCHANGED renderedRest

Advance ==
  /\ mounted /\ elapsed < LayoutRest
  /\ elapsed' = elapsed + 1
  /\ UNCHANGED <<phase, pendingOffset, renderedRest>>

Timer ==
  /\ \/ /\ phase = "waitNotes" /\ elapsed >= NoteRest
        /\ phase' = "dueNotes"
     \/ /\ phase = "waitLayout" /\ elapsed = LayoutRest
        /\ phase' = "dueLayout"
  /\ UNCHANGED <<elapsed, pendingOffset, renderedRest>>

Frame ==
  /\ ~pendingOffset
  /\ phase \in {"dueNotes", "dueLayout"}
  /\ phase' = IF phase = "dueNotes" /\ ~ReleaseWithNotes THEN "waitLayout" ELSE "still"
  /\ UNCHANGED <<elapsed, pendingOffset, renderedRest>>

Render ==
  /\ mounted
  /\ renderedRest' = noteRested
  /\ UNCHANGED <<phase, elapsed, pendingOffset>>

Passive ==
  /\ mounted /\ mayWant
  /\ intent' = IF ~pendingOffset /\ elapsed >= NoteRest THEN "passive" ELSE "premature"
  /\ UNCHANGED <<phase, elapsed, pendingOffset, renderedRest>>

(* The reader host survives a closed list and may press in the source. *)
Press ==
  /\ intent' = "press"
  /\ UNCHANGED <<phase, elapsed, pendingOffset, renderedRest>>

Cleanup ==
  /\ mounted
  /\ phase' = "closed"
  /\ pendingOffset' = FALSE /\ renderedRest' = FALSE
  /\ UNCHANGED elapsed

NoIntent == (Scroll \/ Restart \/ Advance \/ Timer \/ Frame \/ Render \/ Cleanup) /\ intent' = "none"
Next == NoIntent \/ Passive \/ Press
Spec ==
  /\ Init /\ [][Next]_vars
  /\ WF_vars(Timer /\ intent' = "none")
  /\ WF_vars(Frame /\ intent' = "none")
  /\ WF_vars(Render /\ intent' = "none")

PassiveOnlyAtRest == intent # "premature"
ReservationsHeld == phase = "still" => elapsed = LayoutRest
PressRemainsImmediate == ENABLED Press
ClosedQuiet == ~mounted => ~(ENABLED (NoIntent \/ Passive))

(* If movement ends and the environment advances time, the mounted window
   eventually publishes rest. This does not bound dispatch or paint delay. *)
RestPublishes ==
  (<>[](mounted /\ ~pendingOffset /\ elapsed = LayoutRest)) =>
    <>[](phase = "still" /\ renderedRest)
=============================================================================
