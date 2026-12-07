------------------------------ MODULE Resume ------------------------------
EXTENDS Naturals

\* Desktop resets once and can then save 5:00. The phone captures original
\* 30:00 (epoch 0) and backward 2:00 (epoch 1) facts. A lost reply allows
\* one duplicate delivery. Two load IDs and successive commands model
\* the host's independent guards on a delayed chapter callback.
CONSTANT None
VARIABLE s
Snapshot(epoch, position, revision) ==
    [epoch |-> epoch, position |-> position, revision |-> revision]

Init ==
    \E baseline \in {Snapshot(0, 0, 0), Snapshot(0, 4, 1)}:
        s = [account |-> baseline,
             phone |-> [observed |-> baseline, load |-> 1, command |-> 0,
                        place |-> baseline.position, paused |-> TRUE],
             desktopSaved |-> FALSE, online |-> FALSE, stopped |-> FALSE,
             captured |-> {}, pending |-> None, sent |-> 0,
             reply |-> None, chapter |-> None]

Reset ==
    /\ ~s.stopped
    /\ s.account.epoch = 0
    /\ s' = [s EXCEPT !.account = Snapshot(1, 0, s.account.revision + 1)]

SaveDesktop ==
    /\ ~s.stopped
    /\ s.account.epoch = 1
    /\ ~s.desktopSaved
    /\ s' = [s EXCEPT !.account = Snapshot(1, 5, s.account.revision + 1),
                       !.desktopSaved = TRUE]

CapturePhone ==
    LET epoch == s.phone.observed.epoch
        position == IF epoch = 0 THEN 30 ELSE 2
    IN /\ ~s.stopped
       /\ s.pending = None
       /\ epoch \notin s.captured
       /\ s' = [s EXCEPT !.pending = [epoch |-> epoch, position |-> position],
                          !.captured = @ \cup {epoch}, !.sent = 0]

Connect ==
    /\ ~s.online
    /\ s' = [s EXCEPT !.online = TRUE]

SendPhone ==
    /\ s.online
    /\ s.pending # None
    /\ s.reply = None
    /\ s.sent < 2
    /\ LET result == IF s.pending.epoch = s.account.epoch
                     THEN Snapshot(s.account.epoch, s.pending.position, s.account.revision + 1)
                     ELSE s.account
       IN s' = [s EXCEPT !.account = result, !.sent = @ + 1,
                         !.reply = [original |-> s.pending, snapshot |-> result]]

LoseReply ==
    /\ ~s.stopped
    /\ s.reply # None
    /\ (s.reply.original # s.pending \/ s.sent < 2)
    /\ s' = [s EXCEPT !.reply = None]

Adopt(phone, snapshot) ==
    IF snapshot.revision <= phone.observed.revision THEN phone
    ELSE IF snapshot.epoch > phone.observed.epoch
         THEN [phone EXCEPT !.observed = snapshot, !.place = snapshot.position, !.paused = TRUE]
         ELSE [phone EXCEPT !.observed = snapshot]

Retire(pending, snapshot) ==
    IF pending = None THEN None
    ELSE IF pending.epoch < snapshot.epoch THEN None ELSE pending

ReceiveReply ==
    /\ s.online
    /\ s.reply # None
    /\ s' = [s EXCEPT !.phone = Adopt(@, s.reply.snapshot), !.reply = None,
                       !.pending = IF @ = s.reply.original
                                   THEN None
                                   ELSE Retire(@, s.reply.snapshot)]

ReadAccount ==
    /\ s.online
    /\ s.account.revision > s.phone.observed.revision
    /\ s' = [s EXCEPT !.phone = Adopt(@, s.account), !.pending = Retire(@, s.account)]

PrepareChapter ==
    /\ ~s.stopped
    /\ s.chapter = None
    /\ s.phone.command = 0
    /\ s' = [s EXCEPT !.phone.command = 1,
                       !.chapter = [load |-> s.phone.load, command |-> 1,
                                    epoch |-> s.phone.observed.epoch]]

ReplaceLoad ==
    /\ ~s.stopped
    /\ s.phone.load = 1
    /\ s' = [s EXCEPT !.phone.load = 2, !.phone.place = s.phone.observed.position,
                       !.phone.paused = TRUE]

CancelChapter ==
    /\ ~s.stopped
    /\ s.phone.command = 1
    /\ s' = [s EXCEPT !.phone.command = 2]

CurrentChapter ==
    /\ s.chapter.load = s.phone.load
    /\ s.chapter.command = s.phone.command
    /\ s.chapter.epoch = s.phone.observed.epoch

FinishChapter ==
    /\ s.chapter # None
    /\ s' = [s EXCEPT !.chapter = None,
                       !.phone = IF CurrentChapter
                                 THEN [@ EXCEPT !.place = 90, !.paused = FALSE]
                                 ELSE @]

StopWrites ==
    /\ ~s.stopped
    /\ s' = [s EXCEPT !.stopped = TRUE, !.online = TRUE]

Next ==
    Reset \/ SaveDesktop \/ CapturePhone \/ Connect \/ SendPhone \/ LoseReply
    \/ ReceiveReply \/ ReadAccount \/ PrepareChapter \/ ReplaceLoad \/ CancelChapter
    \/ FinishChapter \/ StopWrites

Spec == Init /\ [][Next]_s
        /\ WF_s(SendPhone) /\ WF_s(ReceiveReply) /\ WF_s(ReadAccount) /\ WF_s(FinishChapter)

EpochSafety ==
    [][IF SendPhone THEN
           IF s.pending.epoch # s.account.epoch THEN s'.account = s.account
           ELSE s'.account = Snapshot(s.account.epoch, s.pending.position, s.account.revision + 1)
       ELSE s'.account.epoch >= s.account.epoch]_s

FreshObservation ==
    [][s'.phone.observed.revision >= s.phone.observed.revision]_s

AdoptionPauses ==
    [][s'.phone.observed.epoch > s.phone.observed.epoch =>
        /\ s'.phone.paused
        /\ s'.phone.place = s'.phone.observed.position
        /\ s'.captured = s.captured]_s

StaleCallbacks ==
    [][IF FinishChapter THEN IF CurrentChapter THEN TRUE ELSE s'.phone = s.phone ELSE TRUE]_s

Settled ==
    /\ s.pending = None
    /\ s.reply = None
    /\ s.chapter = None
    /\ s.phone.observed = s.account

Convergence == s.stopped ~> []Settled
=============================================================================
