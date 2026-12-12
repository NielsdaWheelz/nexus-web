----------------------------- MODULE ReaderArrival -----------------------------
EXTENDS Naturals
CONSTANTS AlwaysSaved, MoveAfterRead

\* One mounted reader. Two separate pending resources: the saved place and a link target.
VARIABLES admission, answer, motion, first, cursor, movement, paint, inputWon, lateMove
vars == <<admission, answer, motion, first, cursor, movement, paint, inputWon, lateMove>>
Init == /\ admission = "Waiting" /\ answer = "Pending" /\ motion = "None"
        /\ first = "None" /\ cursor = "Start" /\ movement = 0 /\ paint = FALSE
        /\ inputWon = FALSE /\ lateMove = FALSE

Reply == /\ answer = "Pending" /\ answer' = "Ready"
         /\ motion' = IF admission = "Bound" /\ (~inputWon \/ MoveAfterRead) THEN "Link" ELSE motion
         /\ UNCHANGED <<admission, first, cursor, movement, paint, inputWon, lateMove>>

Bind == /\ admission = "Waiting" /\ admission' = "Bound"
        /\ motion' = IF answer = "Ready" /\ ~AlwaysSaved THEN "Link" ELSE "Saved"
        /\ first' = IF answer = "Ready" THEN "Resolved" ELSE "Unresolved"
        /\ UNCHANGED <<answer, cursor, movement, paint, inputWon, lateMove>>

Land == /\ motion # "None"
        /\ cursor' = motion /\ motion' = "None"
        /\ movement' = IF motion = "Link" THEN movement + 1 ELSE movement
        /\ lateMove' = (lateMove \/ (motion = "Link" /\ inputWon))
        /\ UNCHANGED <<admission, answer, first, paint, inputWon>>

Read == /\ admission = "Bound" /\ ~inputWon
        /\ cursor' = "Input" /\ motion' = "None" /\ inputWon' = TRUE
        /\ UNCHANGED <<admission, answer, first, movement, paint, lateMove>>

Paint == /\ admission = "Bound" /\ answer = "Ready" /\ motion = "None"
         /\ (movement > 0 \/ inputWon) /\ ~paint /\ paint' = TRUE
         /\ UNCHANGED <<admission, answer, motion, first, cursor, movement, inputWon, lateMove>>

Next == Reply \/ Bind \/ Land \/ Read \/ Paint
Spec == Init /\ [][Next]_vars
FirstClaim == first = "Resolved" => cursor # "Saved" /\ motion # "Saved"
InputWins == ~lateMove
AtMostOnce == movement <= 1
PaintRequiresAcceptedResult == paint => (movement = 1 \/ inputWon)
=============================================================================
