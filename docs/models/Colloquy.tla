------------------------------ MODULE Colloquy ------------------------------
EXTENDS Naturals, Sequences

\* One admitted turn, one mounted transcript owner. The durable index and the
\* tail can race. Reopening may reuse a generation name only once no read holds it.
CONSTANTS Frames, TailIsFailure, FoldReplay, AdoptStale, AcceptClosed
ASSUME Frames >= 2
VARIABLES server, committed, client, reads, online
vars == <<server, committed, client, reads, online>>

Terminal == {"complete", "error", "cancelled"}
Statuses == Terminal \cup {"pending"}
Links == {"Live", "Lost", "Failed"}
Stops == {"Idle", "Sending", "Sent"}
Advisories == {"None", "Running", "Permit", "Cancel"}  \* snapshots, not ordinals
Slots == {"index", "a", "b"}
Tails == Slots \ {"index"}
Generations == 1..3
Empty == [gen |-> 0, served |-> "none"]

Init ==
  /\ server = "pending" /\ committed = 0 /\ online = FALSE
  /\ \E pause \in BOOLEAN :
      client = [saved |-> "pending", gen |-> 0, folded |-> <<>>, advisory |-> "None",
                link |-> "Live", visible |-> TRUE, pauseHidden |-> pause,
                stop |-> "Idle", boundary |-> "None", repaired |-> FALSE]
  /\ reads = [r \in Slots |-> Empty]

\* The terminal write also appends done, in the same transaction. Neither the
\* done frame nor an EOF is itself a saved answer.
CommitFrame == /\ server = "pending" /\ committed < Frames - 1
          /\ committed' = committed + 1 /\ UNCHANGED <<server, client, reads, online>>
Settle == /\ server = "pending" /\ server' \in Terminal
          /\ committed' = committed + 1 /\ UNCHANGED <<client, reads, online>>
RestoreTransport == /\ ~online /\ online' = TRUE /\ UNCHANGED <<server, committed, client, reads>>

Fresh(g) == /\ g # client.gen /\ \A r \in Tails : reads[r].gen # g
Ready == client.visible \/ ~client.pauseHidden
Start(g) ==
  /\ client.saved = "pending" /\ client.gen = 0 /\ Ready /\ Fresh(g)
  /\ client' = [client EXCEPT !.gen = g, !.folded = <<>>, !.advisory = "None", !.link = "Live"]
  /\ UNCHANGED <<server, committed, reads, online>>
Repair(g) ==
  /\ client.saved = "pending" /\ client.gen # 0 /\ Ready /\ Fresh(g) /\ client.link # "Live"
  /\ client' = [client EXCEPT !.gen = g, !.folded = <<>>, !.advisory = "None", !.link = "Live",
                         !.repaired = @ \/ online]
  /\ UNCHANGED <<server, committed, reads, online>>
Visibility ==
  /\ client' = [client EXCEPT !.visible = ~@,
                 !.gen = IF client.visible /\ client.pauseHidden THEN 0 ELSE @]
  /\ UNCHANGED <<server, committed, reads, online>>

RangeFolded == {client.folded[i] : i \in 1..Len(client.folded)}
Receive(n) ==
  /\ client.gen # 0 /\ client.link = "Live" /\ n <= committed
  /\ \A r \in Tails : reads[r].gen # client.gen
  /\ n <= Len(client.folded) + 1
  /\ client' = [client EXCEPT !.folded = IF n \in RangeFolded /\ ~FoldReplay THEN @ ELSE Append(@, n)]
  /\ UNCHANGED <<server, committed, reads, online>>
Advisory(a) ==
  /\ client.gen # 0 /\ client.link = "Live" /\ a # client.advisory
  /\ \A r \in Tails : reads[r].gen # client.gen
  /\ client' = [client EXCEPT !.advisory = a]
  /\ UNCHANGED <<server, committed, reads, online>>

\* A tail can end early. Its read may overlap the index, a hide and return,
\* or a later tail. Record what that read was served before delivering it.
Index ==
  /\ reads["index"] = Empty
  /\ reads' = [reads EXCEPT !["index"] = [gen |-> 0, served |-> server]]
  /\ UNCHANGED <<server, committed, client, online>>
End(r) ==
  /\ reads[r] = Empty /\ client.gen # 0 /\ client.link = "Live"
  /\ \A s \in Tails : reads[s].gen # client.gen
  /\ reads' = [reads EXCEPT ![r] = [gen |-> client.gen, served |-> server]]
  /\ UNCHANGED <<server, committed, client, online>>

Closed(r) == r \in Tails /\ reads[r].gen # client.gen
Adopt(saved, served) == IF saved \in Terminal /\ served = "pending" /\ ~AdoptStale THEN saved ELSE served
Answer(r, outcome) ==
  /\ reads[r] # Empty
  /\ outcome \in IF online THEN {"Read", "SignIn", "Defect"} ELSE {"FailedRead", "SignIn", "Defect"}
  /\ reads' = [reads EXCEPT ![r] = Empty]
  /\ client' =
       IF Closed(r) /\ ~AcceptClosed THEN client
       ELSE CASE outcome \in {"SignIn", "Defect"} -> [client EXCEPT !.boundary = outcome]
             [] outcome = "Read" ->
                LET adopted == Adopt(client.saved, reads[r].served) IN
                  [client EXCEPT !.saved = adopted,
                     !.gen = IF adopted \in Terminal THEN 0 ELSE @,
                     !.link = IF r \in Tails /\ adopted = "pending" THEN "Lost" ELSE @]
             [] OTHER -> IF r \in Tails THEN [client EXCEPT !.link = "Failed"] ELSE client
  /\ UNCHANGED <<server, committed, online>>

Press ==
  /\ client.saved = "pending" /\ client.stop = "Idle" /\ client.advisory # "Cancel"
  /\ client' = [client EXCEPT !.stop = "Sending"]
  /\ UNCHANGED <<server, committed, reads, online>>
CancelAnswer ==
  /\ client.stop = "Sending"
  /\ \E reply \in {"Idle", "Sent"} : client' = [client EXCEPT !.stop = reply]
  /\ UNCHANGED <<server, committed, reads, online>>

Open == \E g \in Generations : Start(g)
Ending == \E r \in Tails : End(r)
Delivery(r) == \E outcome \in {"Read", "FailedRead", "SignIn", "Defect"} : Answer(r, outcome)
Next == \/ CommitFrame \/ Settle \/ RestoreTransport \/ Open \/ Visibility \/ Index \/ Ending \/ Press \/ CancelAnswer
        \/ \E g \in Generations : Repair(g)
        \/ \E r \in Slots : Delivery(r)
        \/ \E n \in 1..Frames : Receive(n)
        \/ \E a \in Advisories : Advisory(a)
Spec == Init /\ [][Next]_vars /\ WF_vars(Open) /\ WF_vars(Ending) /\ \A r \in Tails : WF_vars(Delivery(r))

FaceKind ==
  IF TailIsFailure /\ client.link # "Live" THEN "Failed"
  ELSE CASE client.saved = "pending" -> "Pending" [] client.saved = "complete" -> "Settled"
         [] client.saved = "cancelled" -> "Cut" [] OTHER -> "Failed"
OffersCheck == FaceKind = "Pending" /\ client.link = "Lost"
TypeOK ==
  /\ server \in Statuses /\ committed \in 0..Frames /\ online \in BOOLEAN
  /\ client.saved \in Statuses /\ client.gen \in {0} \cup Generations
  /\ client.folded \in UNION {[1..n -> 1..Frames] : n \in 0..Frames}
  /\ client.link \in Links /\ client.advisory \in Advisories /\ client.stop \in Stops
  /\ client.visible \in BOOLEAN /\ client.pauseHidden \in BOOLEAN /\ client.repaired \in BOOLEAN
  /\ client.boundary \in {"None", "SignIn", "Defect"}
  /\ reads \in [Slots -> {Empty} \cup [gen : {0} \cup Generations, served : Statuses]]
Ordered == client.folded = [i \in 1..Len(client.folded) |-> i] /\ Len(client.folded) <= committed
FaceAuthority == (FaceKind = "Failed") <=> (client.saved = "error")
NoPendingRegression == [][client.saved \in Terminal => client'.saved = client.saved]_vars
ClosedReadsDoNothing == [][\A r \in Tails : (reads[r] # Empty /\ Closed(r) /\ reads'[r] = Empty) => client' = client]_vars

\* Sign-in and defects hand ownership away. A hidden pane no longer owes a
\* visible result. After a repair demand on restored transport, a visible
\* terminal answer is eventually adopted or asks the owner to check.
Recoverable ==
  (server \in Terminal /\ client.visible /\ client.boundary = "None" /\ client.repaired)
  ~> (client.saved = server \/ OffersCheck \/ ~client.visible \/ client.boundary # "None")
=============================================================================
