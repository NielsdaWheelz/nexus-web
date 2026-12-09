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
             owed |-> FALSE, ack |-> 0, held |-> 0, handle |-> "open"]

Begin ==
    /\ s.draft = 0
    /\ s' = [s EXCEPT !.draft = 1, !.view = Body(1)]
TypeAfter ==
    /\ s.draft = 1
    /\ s' = [s EXCEPT !.draft = 2, !.view = Body(2)]

\* The three durable facts are in one transaction. A retry with the same
\* admitted command identity reads its receipt if disk already advanced.
CommitPaste ==
    /\ s.handle = "open" /\ s.draft >= 1 /\ s.disk = 0
    /\ s' = [s EXCEPT !.disk = 1, !.bytes = TRUE, !.owed = TRUE, !.held = 0]
CommitType ==
    /\ s.handle = "open" /\ s.draft = 2 /\ s.disk = 1
    /\ s' = [s EXCEPT !.disk = 2, !.held = 0]
\* ENOSPC closes the physical connection. Keep the failed command's identity
\* while the same process accepts later typing. Space stays available through
\* this retry; a later command may independently exhaust it again.
Refuse ==
    /\ s.handle = "open" /\ s.held = 0 /\ s.draft > s.disk
    /\ s' = [s EXCEPT !.held = s.disk + 1, !.handle = "closed"]
FreeSpace ==
    /\ s.handle = "closed"
    /\ s' = [s EXCEPT !.handle = "space freed"]
Reconnect ==
    /\ s.handle = "space freed"
    /\ s' = IF Mode = "stale_handle" THEN s ELSE [s EXCEPT !.handle = "open"]

\* An acknowledgement proves only its own prefix.
Reply ==
    /\ s.ack < s.disk
    /\ s' = [s EXCEPT !.ack = @ + 1,
              !.view = IF Mode = "rewind" THEN Body(s.ack + 1) ELSE @]
\* A crash drops all volatile input including any unsaved keystrokes. On reopen
\* the store, not a late reply, determines what was actually committed.
CrashReopen ==
    s' = [s EXCEPT !.draft = s.disk, !.view = Body(s.disk),
                  !.held = 0, !.ack = s.disk, !.handle = "open"]
Next == Begin \/ TypeAfter \/ CommitPaste \/ CommitType \/ Refuse \/ FreeSpace \/ Reconnect
        \/ Reply \/ CrashReopen
Spec == Init /\ [][Next]_vars
Fair == Spec /\ WF_vars(Reconnect) /\ WF_vars(CommitPaste) /\ WF_vars(CommitType)
Receipt == 0 <= s.ack /\ s.ack <= s.disk /\ s.disk <= s.draft /\ s.draft <= 2
Atomic == (s.disk > 0) = s.bytes /\ s.bytes = s.owed
View == s.view = Body(s.draft)
HeldCommand == (s.handle # "open" => s.held # 0)
               /\ (s.held = 0 \/ (s.held = s.disk + 1 /\ s.held <= s.draft))
\* A physical reconnect changes only the connection. A process crash is
\* allowed to drop the uncommitted prefix, including the failed command.
ReconnectKeepsWriting == [][Reconnect =>
    UNCHANGED <<s.held, s.draft, s.view, s.disk, s.bytes, s.owed, s.ack>>]_vars
RetryProgress == \A cmd \in 1..2 :
    (s.handle = "space freed" /\ s.held = cmd) ~> (s.disk >= cmd \/ s.draft < cmd)
\* 'owed' is created at local commit. Remote settlement is in NoteImages.
=============================================================================
