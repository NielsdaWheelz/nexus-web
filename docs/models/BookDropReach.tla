---------------------------- MODULE BookDropReach ----------------------------
(* states the model must be able to reach. each is written as an invariant that
   tlc must VIOLATE: run BookDrop.cfg without its PROPERTIES line and with
   INVARIANTS naming one of these. "no error" here is the failure: a model that
   cannot reach a state proves nothing about it. two clicks cannot reach the
   first three; that is why BookDrop.cfg has three. *)
EXTENDS BookDrop

ReachRefused        == ~(\E c \in Clicks : stage[c] = "Refused")
ReachRefusedCapture == ~(\E c \in Captures : stage[c] = "Refused")
ReachTwoVerdicts    == ~(Cardinality(judged) >= 2)
ReachAlready        == ~(\E c \in Clicks : lap[c] = 1 /\ stage[c] = "Kept" /\ ~mine[c])  \* rebound, then already
ReachRebound        == ~(\E c \in Clicks : lap[c] = 1 /\ stage[c] = "Kept" /\ mine[c])   \* rebound, then its own
ReachDoubtInUndo    == ~(\E c \in Clicks : doubt[c] /\ stage[c] = "Retracting")
ReachLandedInUndo   == ~(\E c \in Clicks : stage[c] = "Retracting" /\ Id(c) \in media)   \* undo waiting on a write that landed
ReachCaptureUndone  == ~(\E c \in Captures : stage[c] = "Undone" /\ pressed[c] /\ fence >= 1)
ReachTwoRemovals    == ~(fence = 2)
ReachBusyAllKept    == ~(busy = 1 /\ \A c \in Clicks : stage[c] = "Kept")
ReachBusyThenLanded == ~(\E c \in Clicks \ Captures :
                           stage[c] = "Kept" /\ mine[c] /\ busy = 1 /\ lap[c] = 0 /\ judged = {})
ReachBusyCapture    == ~(\E c \in Captures :
                           stage[c] = "Kept" /\ mine[c] /\ busy = 1 /\ lap[c] = 0 /\ sess[<<c, 0>>] = "pub" /\ judged = {})
ReachReopened       == ~(\E c \in Captures : <<c, 0>> \in judged /\ sess[<<c, 0>>] = "open")  \* a dead capture's session, reopened by a stray create
ReachStaleLookup    == ~(\E c \in Clicks : Cardinality(views[c]) >= 3)                    \* a lookup three worlds old
=============================================================================
