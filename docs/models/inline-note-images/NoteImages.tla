----------------------------- MODULE NoteImages -----------------------------
EXTENDS Naturals, Sequences

\* A local writer and one remote reader, one account and one immutable image.
\* Version numbers abbreviate six ordered, durable edits by the writer.
\* The remote feed replays those edits in order. Yjs internals are abstracted.
CONSTANT Mode
VARIABLE s
vars == <<s>>
Pic == "image-id"
Pixels == "original pixels"
None == "absent"
Last == 6

\* Inner sequences are bullets. Text tokens stand for arbitrary text runs.
Body(v) == CASE v = 0 -> <<<<"left", "right">>>>
             [] v = 1 -> <<<<"left", Pic, "right">>>>
             [] v = 2 -> <<<<"left", Pic, "typed", "right">>>>
             [] v = 3 -> <<<<"left">>, <<Pic, "typed", "right">>>>
             [] v = 4 -> <<<<"left", Pic>>, <<Pic, "typed", "right">>>>
             [] v = 5 -> <<<<"left">>, <<"typed", "right">>>>
             [] v = 6 -> <<<<"left", Pic>>, <<Pic, "typed", "right">>>>

Init == \E admits \in BOOLEAN : s = [admits |-> admits, refused |-> FALSE, active |-> TRUE, rev |-> 0, body |-> Body(0),
            localBytes |-> None, accountBytes |-> None, byteAck |-> FALSE,
            byteReply |-> FALSE, accepted |-> 0, editAck |-> 0, seen |-> 0,
            peerBytes |-> None, textUp |-> FALSE, bytesUp |-> FALSE]

Paste ==
    /\ s.active /\ s.rev = 0
    /\ s' = [s EXCEPT !.rev = 1, !.body = Body(1),
              !.localBytes = IF Mode = "torn" THEN None ELSE Pixels]

Edit ==
    /\ s.active /\ s.rev \in 1..(Last - 1)
    /\ s' = [s EXCEPT !.rev = @ + 1, !.body = Body(s.rev + 1)]

\* Request accepted and response received are separate events.
Put ==
    /\ s.active /\ s.bytesUp /\ s.admits /\ ~s.refused /\ ~s.byteAck /\ s.localBytes = Pixels
    /\ s' = [s EXCEPT !.accountBytes = Pixels, !.byteReply = TRUE]

RefusePut ==
    /\ s.active /\ s.bytesUp /\ ~s.admits /\ s.localBytes = Pixels /\ ~s.byteAck
    /\ s' = [s EXCEPT !.refused = TRUE]

\* A retryable database conflict never changes the durable transfer state.
BusyPut ==
    /\ s.active /\ s.bytesUp /\ s.admits /\ s.localBytes = Pixels
    /\ ~s.byteAck /\ ~s.byteReply
    /\ s' = IF Mode = "busy_refusal" THEN [s EXCEPT !.refused = TRUE] ELSE s

\* An explicit retry after fixing the input contract can succeed.
Repair ==
    /\ s.refused
    /\ s' = [s EXCEPT !.admits = TRUE, !.refused = FALSE]

ReceivePut ==
    /\ s.active /\ s.byteReply
    /\ s' = [s EXCEPT !.byteAck = TRUE, !.byteReply = FALSE,
              !.body = IF Mode = "callback" THEN Body(1) ELSE @]

\* A restart drops callbacks. Durable bytes, accepted edits and receipts survive.
Restart == s' = [s EXCEPT !.byteReply = FALSE]

PushNext ==
    /\ s.active /\ s.textUp /\ s.accepted < s.rev
    /\ (Mode # "barrier" \/ s.accountBytes = Pixels)
    /\ s' = [s EXCEPT !.accepted = @ + 1]

ReceiveEditAck ==
    /\ s.active /\ s.textUp /\ s.editAck < s.accepted
    /\ s' = [s EXCEPT !.editAck = s.accepted]

PullNext ==
    /\ s.textUp /\ s.seen < s.accepted
    /\ s' = [s EXCEPT !.seen = @ + 1]

\* Only demand fetches. A note reference with no local bytes has a stable
\* unavailable display. An inactive peer holding no reference need not fetch.
HasPic(v) == v \in {1, 2, 3, 4, 6}
Fetch ==
    /\ s.bytesUp /\ HasPic(s.seen) /\ s.accountBytes = Pixels
    /\ s' = [s EXCEPT !.peerBytes = Pixels]

\* Normal account retirement. Explicit user-authorized loss is out of scope.
Retire ==
    /\ s.active /\ s.rev > 0 /\ s.editAck = s.rev
    /\ (Mode = "retire_early" \/ s.byteAck)
    /\ s' = [s EXCEPT !.active = FALSE, !.localBytes = None,
              !.body = <<>>, !.byteReply = FALSE]

\* A request claiming the same key with other bytes must never overwrite it.
WrongPut ==
    /\ s.accountBytes = Pixels /\ s.bytesUp
    /\ s' = IF Mode = "overwrite" THEN [s EXCEPT !.accountBytes = "other"] ELSE s

TextLink == s' = [s EXCEPT !.textUp = ~@]
ByteLink == s' = [s EXCEPT !.bytesUp = ~@]

Next == Paste \/ Edit \/ Put \/ RefusePut \/ BusyPut \/ Repair \/ ReceivePut \/ Restart \/ PushNext
        \/ ReceiveEditAck \/ PullNext \/ Fetch \/ Retire \/ WrongPut
        \/ TextLink \/ ByteLink

Spec == Init /\ [][Next]_vars
Fair == Spec /\ WF_vars(PushNext) /\ WF_vars(PullNext) /\ WF_vars(ReceiveEditAck)
             /\ WF_vars(Put) /\ SF_vars(ReceivePut) /\ WF_vars(Fetch)

Ordered == s.seen <= s.accepted /\ s.editAck <= s.accepted /\ s.accepted <= s.rev
           /\ s.rev \in 0..Last
OwnsPixels == s.rev = 0 \/ s.localBytes = Pixels \/ s.accountBytes = Pixels
LocalDurable == s.active /\ s.rev > 0 => s.localBytes = Pixels
BodyIsUsersEdit == s.active => s.body = Body(s.rev)
Immutable == s.accountBytes \in {None, Pixels} /\ s.peerBytes \in {None, Pixels}
RefusalRetains == s.refused => s.active /\ s.localBytes = Pixels /\ ~s.byteAck
ReceiptTrue == s.byteAck => s.accountBytes = Pixels
SafeRetire == ~s.active => s.editAck = s.rev /\ s.byteAck /\ s.localBytes = None
              /\ s.body = <<>>
\* Under fair delivery on the text channel, any finite edit prefix converges
\* even if the byte endpoint never comes back. A retire already drained it.
TextProgress == (<>[]s.textUp) =>
                (\A k \in 1..Last : (s.rev >= k) ~> (s.seen >= k /\ s.editAck >= k))
ByteProgress == (<>[](s.bytesUp /\ s.admits)) => ((s.rev > 0) ~> s.byteAck)
PeerPixels == ((<>[](s.bytesUp /\ s.admits)) /\ (<>[]HasPic(s.seen)) /\ (s.rev > 0 \/ <>(s.rev > 0)))
              => <>(s.peerBytes = Pixels)
=============================================================================
