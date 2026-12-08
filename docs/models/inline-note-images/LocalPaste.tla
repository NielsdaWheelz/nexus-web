----------------------------- MODULE LocalPaste -----------------------------
EXTENDS Naturals, Sequences

\* Focus on the local admission boundary: one nonempty selection, one paste
\* and one independent following keystroke. Each version is one ordered edit.
\* A newer draft is immediately editable even if the previous commit is pending.
CONSTANT Mode
VARIABLE s
vars == <<s>>
Body(i) == CASE i = 0 -> <<"left", "selected", "right">>
             [] i = 1 -> <<"left", "image-id", "right">>
             [] i = 2 -> <<"left", "image-id", "typed", "right">>

Init == s = [draft |-> 0, view |-> Body(0), disk |-> 0, bytes |-> FALSE,
             owed |-> FALSE, ack |-> 0, held |-> FALSE]

Begin ==
    /\ s.draft = 0
    /\ s' = [s EXCEPT !.draft = 1, !.view = Body(1)]
TypeAfter ==
    /\ s.draft = 1
    /\ s' = [s EXCEPT !.draft = 2, !.view = Body(2)]

\* The three durable facts are in one transaction. A retry with the same
\* admitted command identity reads its receipt if disk already advanced.
CommitPaste ==
    /\ ~s.held /\ s.draft >= 1 /\ s.disk = 0
    /\ s' = [s EXCEPT !.disk = 1, !.bytes = TRUE, !.owed = TRUE]
CommitType ==
    /\ ~s.held /\ s.draft = 2 /\ s.disk = 1
    /\ s' = [s EXCEPT !.disk = 2]
Refuse ==
    /\ ~s.held /\ s.draft > s.disk
    /\ s' = [s EXCEPT !.held = TRUE]
Retry == s.held /\ s' = [s EXCEPT !.held = FALSE]

\* An acknowledgement proves only its own prefix.
Reply ==
    /\ s.ack < s.disk
    /\ s' = [s EXCEPT !.ack = @ + 1,
              !.view = IF Mode = "rewind" THEN Body(s.ack + 1) ELSE @]
\* A crash drops all volatile input including any unsaved keystrokes. On reopen
\* the store, not a late reply, determines what was actually committed.
Reopen ==
    s' = [s EXCEPT !.draft = s.disk, !.view = Body(s.disk),
                  !.held = FALSE, !.ack = s.disk]
Next == Begin \/ TypeAfter \/ CommitPaste \/ CommitType \/ Refuse \/ Retry
        \/ Reply \/ Reopen
Spec == Init /\ [][Next]_vars
Receipt == 0 <= s.ack /\ s.ack <= s.disk /\ s.disk <= s.draft /\ s.draft <= 2
Atomic == (s.disk > 0) = s.bytes /\ s.bytes = s.owed
View == s.view = Body(s.draft)
\* 'owed' is created at local commit. Remote settlement is in NoteImages.
=============================================================================
