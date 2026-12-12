----------------------------- MODULE MenuGesture -----------------------------
(* the menu host's gestures and faces in docs/menus.md, for one thing.
   touch: a hold opens the menu at HoldElapsed; a move past the slop first is a
   scroll; a draggable thing arms at the hold, drags on a move and opens on a
   release in place. tapping the overflow opens at release; its physical
   compatibility click can hit the new face. mouse: a press on `…` or a right-click opens; the release
   that ends the opening press chooses nothing; a release on a row chooses.
   keyboard: shift+F10 opens with the first row lit; enter chooses the lit row.
   danger turns the menu over. destroying by pointer needs a fresh down and up
   on the destroying row after the turn unlocks. positions are abstract: Row
   is a plain verb, Danger the last row, Above the row over it. *)
EXTENDS Naturals

CONSTANTS SlopCancel,      \* a move past the slop before the hold cancels it
          OpenDead,        \* the opening press's release chooses nothing
          TurnDead,        \* no release chooses for a moment after the turn
          DestroyDownAfterTurn, \* a down during that same interval cannot arm destruction
          KeepAtChosen,    \* keep takes the rectangle of the row that was chosen
          KeepLit,         \* the turned face lights keep
          TouchClickIsPhysical \* true even if a trusted touch click has detail zero

VARIABLES drag, host, via, down, moved, face, pos, lit,
          openDead, turnDead, pristine, ticked, turnPos, litMoved, destroyPress,
          flungOpen, rashOpen, rash

vars == <<drag, host, via, down, moved, face, pos, lit, openDead, turnDead,
          pristine, ticked, turnPos, litMoved, destroyPress, flungOpen, rashOpen, rash>>

Rows == {"Row", "Above", "Danger"}

Init ==
  /\ drag \in BOOLEAN
  /\ host = "idle" /\ via = "none" /\ down = FALSE /\ moved = FALSE
  /\ face = "none" /\ pos = "thing" /\ lit = "none"
  /\ openDead = FALSE /\ turnDead = FALSE /\ pristine = FALSE /\ ticked = FALSE
  /\ turnPos = "none" /\ litMoved = FALSE /\ destroyPress = "none"
  /\ flungOpen = FALSE /\ rashOpen = FALSE /\ rash = FALSE

\* what a position holds on the current face
At(p) ==
  IF face = "verbs" THEN (IF p = "Danger" THEN "danger" ELSE IF p \in Rows THEN "verb" ELSE "none")
  ELSE IF face = "turned"
       THEN IF KeepAtChosen
            THEN (IF p = "Danger" THEN "keep" ELSE IF p = "Above" THEN "destroy" ELSE "none")
            ELSE (IF p = "Danger" THEN "destroy" ELSE IF p = "Above" THEN "keep" ELSE "none")
       ELSE "none"

\* Admit only a down on this face's destroying row, after the gate.
\* "early" observes elapsed time independently of the configurable gates.
RecordDestroyPress(p) ==
  IF At(p) = "destroy" /\ (~turnDead \/ ~DestroyDownAfterTurn)
  THEN IF ticked THEN "ready" ELSE "early"
  ELSE "none"

CanRelease(p) ==
  /\ p \in Rows /\ At(p) # "none" /\ ~turnDead
  /\ (At(p) # "destroy" \/ destroyPress # "none")

Shut == /\ host' = "idle" /\ face' = "none" /\ lit' = "none"
        /\ openDead' = FALSE /\ turnDead' = FALSE /\ pristine' = FALSE
        /\ destroyPress' = "none"

\* the menu shows its verbs; `pointer` says whether a pointer press opened it
Show(pointer, keyLit) ==
  /\ host' = "open" /\ face' = "verbs" /\ lit' = keyLit
  /\ openDead' = (pointer /\ OpenDead) /\ pristine' = pointer
  /\ destroyPress' = "none"
  /\ UNCHANGED <<turnDead, turnPos>>

\* act on what `what` names; `byKey` for the keyboard, `p` the pointer's place
Act(what, byKey, p) ==
  CASE what = "danger" ->
         /\ face' = "turned" /\ host' = "open"
         /\ turnDead' = TurnDead /\ turnPos' = p /\ ticked' = FALSE
         /\ lit' = (IF KeepLit THEN "keep" ELSE "destroy") /\ litMoved' = FALSE
         /\ destroyPress' = "none"
         /\ UNCHANGED <<openDead, pristine, rash>>
    [] what = "destroy" ->
         /\ rash' = (rash \/ (IF byKey THEN ~litMoved ELSE ~(ticked /\ p # turnPos /\ destroyPress = "ready")))
         /\ Shut /\ UNCHANGED <<ticked, turnPos, litMoved>>
    [] OTHER -> /\ Shut /\ UNCHANGED <<ticked, turnPos, litMoved, rash>>

TouchDown ==
  /\ host = "idle" /\ ~down
  /\ host' = "pressing" /\ via' = "touch" /\ down' = TRUE /\ moved' = FALSE /\ pos' = "thing"
  /\ UNCHANGED <<drag, face, lit, openDead, turnDead, pristine, ticked, turnPos, litMoved,
                 destroyPress, flungOpen, rashOpen, rash>>

TouchMove ==
  /\ down /\ via = "touch" /\ host \in {"pressing", "armed", "open"}
  /\ moved' = TRUE
  /\ host' = CASE host = "open" -> "open"
               [] host = "armed" -> "dragging"
               [] OTHER -> IF SlopCancel THEN "idle" ELSE "pressing"
  /\ UNCHANGED <<drag, via, down, face, pos, lit, openDead, turnDead, pristine, ticked,
                 turnPos, litMoved, destroyPress, flungOpen, rashOpen, rash>>

HoldElapsed ==
  /\ host = "pressing" /\ down
  /\ IF drag
     THEN /\ host' = "armed"
          /\ UNCHANGED <<face, lit, openDead, turnDead, pristine, turnPos, destroyPress, flungOpen>>
     ELSE /\ Show(FALSE, "none") /\ flungOpen' = (flungOpen \/ moved)
  /\ UNCHANGED <<drag, via, down, moved, pos, ticked, litMoved, rashOpen, rash>>

\* The release of an opening hold has pos = "thing" and cannot choose. A
\* separate unmoved touch on a menu row can complete its tap at release.
TouchUp ==
  /\ down /\ via = "touch" /\ down' = FALSE
  /\ IF host = "armed" /\ ~moved
     THEN /\ Show(FALSE, "none")
          /\ UNCHANGED <<ticked, litMoved, rash>>
     ELSE IF host = "open" /\ ~moved /\ CanRelease(pos)
          THEN Act(At(pos), FALSE, pos)
          ELSE /\ host' = IF host \in {"pressing", "dragging", "armed"} THEN "idle" ELSE host
               /\ destroyPress' = "none"
               /\ UNCHANGED <<face, lit, openDead, turnDead, pristine, turnPos, ticked, litMoved, rash>>
  /\ UNCHANGED <<drag, via, moved, pos, flungOpen, rashOpen>>

TouchRowDown(p) ==
  /\ host = "open" /\ ~down /\ via = "touch" /\ p \in Rows /\ At(p) # "none"
  /\ down' = TRUE /\ moved' = FALSE /\ pos' = p
  /\ destroyPress' = RecordDestroyPress(p)
  /\ UNCHANGED <<drag, host, via, face, lit, openDead, turnDead, pristine, ticked,
                 turnPos, litMoved, flungOpen, rashOpen, rash>>

TouchOverflow ==
  /\ host = "idle" /\ ~down
  /\ via' = "touch" /\ moved' = FALSE /\ pos' = "dots"
  /\ Show(FALSE, "none")
  /\ UNCHANGED <<drag, down, ticked, litMoved, flungOpen, rashOpen, rash>>

\* A browser can retarget the opening contact's click into its new menu.
\* A physical click has no semantic activation, so it stutters when classified correctly.
RetargetedTouchClick ==
  /\ ~TouchClickIsPhysical
  /\ host = "open" /\ face = "verbs" /\ via = "touch" /\ ~down /\ pos = "dots"
  /\ rashOpen' = TRUE /\ Act(At("Row"), TRUE, "Row")
  /\ UNCHANGED <<drag, via, down, moved, pos, flungOpen>>

MouseOpen(onRow) ==
  /\ host = "idle" /\ ~down
  /\ via' = "mouse" /\ down' = TRUE /\ moved' = FALSE
  /\ pos' = IF onRow THEN "Row" ELSE "dots"   \* a right-click opens under the pointer
  /\ Show(TRUE, "none")
  /\ UNCHANGED <<drag, ticked, litMoved, flungOpen, rashOpen, rash>>

MouseMove(p) ==
  /\ host = "open" /\ via = "mouse" /\ p \in Rows \cup {"dots"} /\ p # pos
  /\ pos' = p /\ openDead' = FALSE /\ pristine' = FALSE
  /\ UNCHANGED <<drag, host, via, down, moved, face, lit, turnDead, ticked, turnPos,
                 litMoved, destroyPress, flungOpen, rashOpen, rash>>

\* a second press lands where the first did, or a hair above it
MousePress ==
  /\ host = "open" /\ via = "mouse" /\ ~down
  /\ down' = TRUE
  /\ pos' \in IF pos = "Danger" THEN {"Danger", "Above"} ELSE {pos}
  /\ destroyPress' = RecordDestroyPress(pos')
  /\ UNCHANGED <<drag, host, via, moved, face, lit, openDead, turnDead, pristine, ticked,
                 turnPos, litMoved, flungOpen, rashOpen, rash>>

MouseUp ==
  /\ down /\ via = "mouse" /\ down' = FALSE
  /\ IF host = "open" /\ ~openDead /\ CanRelease(pos)
     THEN /\ rashOpen' = (rashOpen \/ pristine)
          /\ Act(At(pos), FALSE, pos)
     ELSE /\ pristine' = FALSE
          /\ destroyPress' = "none"
          /\ UNCHANGED <<host, face, lit, openDead, turnDead, ticked, turnPos, litMoved,
                         rashOpen, rash>>
  /\ UNCHANGED <<drag, via, moved, pos, flungOpen>>

KeyOpen ==
  /\ host = "idle" /\ ~down
  /\ via' = "key" /\ Show(FALSE, "Row")
  /\ UNCHANGED <<drag, down, moved, pos, ticked, litMoved, flungOpen, rashOpen, rash>>

KeyMove ==
  /\ host = "open" /\ lit # "none"
  /\ lit' = CASE face = "turned" -> (IF lit = "keep" THEN "destroy" ELSE "keep")
              [] OTHER -> (IF lit = "Row" THEN "Danger" ELSE "Row")
  /\ litMoved' = (face = "turned")
  /\ UNCHANGED <<drag, host, via, down, moved, face, pos, openDead, turnDead, pristine,
                 ticked, turnPos, destroyPress, flungOpen, rashOpen, rash>>

\* enter chooses the lit row; a held enter repeats this step
KeyEnter ==
  /\ host = "open" /\ lit # "none"
  /\ Act(IF face = "turned" THEN lit ELSE At(lit), TRUE, "key")
  /\ UNCHANGED <<drag, via, down, moved, pos, flungOpen, rashOpen>>

Tick ==
  /\ (openDead \/ turnDead \/ (face = "turned" /\ ~ticked))
  /\ openDead' = FALSE /\ turnDead' = FALSE /\ pristine' = FALSE
  /\ ticked' = (ticked \/ face = "turned")
  /\ UNCHANGED <<drag, host, via, down, moved, face, pos, lit, turnPos, litMoved,
                 destroyPress, flungOpen, rashOpen, rash>>

Escape ==
  /\ host = "open" /\ Shut
  /\ UNCHANGED <<drag, via, down, moved, pos, ticked, turnPos, litMoved, flungOpen, rashOpen, rash>>

Next ==
  \/ TouchDown \/ TouchMove \/ HoldElapsed \/ TouchUp \/ \E p \in Rows : TouchRowDown(p)
  \/ TouchOverflow \/ RetargetedTouchClick
  \/ MouseOpen(TRUE) \/ MouseOpen(FALSE) \/ \E p \in Rows \cup {"dots"} : MouseMove(p)
  \/ MousePress \/ MouseUp \/ KeyOpen \/ KeyMove \/ KeyEnter \/ Tick \/ Escape

Spec == Init /\ [][Next]_vars

TypeOK ==
  /\ host \in {"idle", "pressing", "armed", "dragging", "open"}
  /\ face \in {"none", "verbs", "turned"}
  /\ (host = "open") = (face # "none")
  /\ destroyPress \in {"none", "early", "ready"}
  /\ (destroyPress # "none" => down /\ face = "turned")

\* a scroll never opens a menu
FlingSafe == ~flungOpen
\* the release that ends the opening press chooses nothing
OpeningInert == ~rashOpen
\* destroying takes a second, deliberate act: down and up after unlock on the
\* destroying row away from the original position, or a moved key highlight
Deliberate == ~rash
\* a drag is never a menu
DragNoMenu == host = "dragging" => face = "none"
=============================================================================
