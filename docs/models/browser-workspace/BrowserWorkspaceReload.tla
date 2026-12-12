------------------------- MODULE BrowserWorkspaceReload -------------------------
EXTENDS Naturals

CONSTANT Mutation
VARIABLES document, durable, seen, flight, checkpoint, entrance, recovered, refused, replayedFrom
vars == <<document, durable, seen, flight, checkpoint, entrance, recovered, refused, replayedFrom>>

Reloads == {"reload", "copied-reload", "different-address", "different-account"}
Entrances == Reloads \cup {"navigation", "copied-tab"}
TypeOK ==
  /\ document \in {"live", "departed"}
  /\ durable \in 0..3 /\ seen \in {0,1,3}
  /\ flight \in [phase: {"none", "pending", "committed"}, base: {0,1,3}, stamp: {0,1,3}]
  /\ checkpoint \in [pending: BOOLEAN, base: {0,1,3}, saving: {0,1}]
  /\ entrance \in Entrances \cup {"none"}
  /\ recovered \in BOOLEAN /\ refused \in BOOLEAN /\ replayedFrom \in 0..3

\* Distinct commit stamps for the starting layout (0), an older save (1),
\* another tab (2), and the departing layout (3). Model the admission window:
\* after its claim, future writes from a live document are separate edits.
Init ==
  /\ document = "live"
  /\ durable = 0
  /\ seen = 0
  /\ flight = [phase |-> "none", base |-> 0, stamp |-> 0]
  /\ checkpoint = [pending |-> FALSE, base |-> 0, saving |-> 0]
  /\ entrance = "none"
  /\ recovered = FALSE
  /\ refused = FALSE
  /\ replayedFrom = 0

StartSave ==
  /\ document = "live" /\ flight.phase = "none" /\ seen = 0
  /\ flight' = [phase |-> "pending", base |-> seen, stamp |-> 1]
  /\ UNCHANGED <<document,durable,seen,checkpoint,entrance,recovered,refused,replayedFrom>>

\* In ordinary navigation a departure still tries the existing asynchronous
\* save. On reload it and recovery publish exactly the same departure stamp.
SaveDeparture ==
  /\ document = "departed" /\ flight.phase = "none" /\ seen # 3
  /\ flight' = [phase |-> "pending", base |-> seen, stamp |-> 3]
  /\ UNCHANGED <<document,durable,seen,checkpoint,entrance,recovered,refused,replayedFrom>>

\* The transaction's guard and commit occur under the same object-store lock.
FinishSave ==
  /\ flight.phase = "pending"
  /\ IF document = "live" \/ durable = flight.base \/ Mutation = "stale-writer"
     THEN /\ durable' = flight.stamp
          /\ flight' = [flight EXCEPT !.phase = "committed"]
     ELSE /\ durable' = durable
          /\ flight' = [flight EXCEPT !.phase = "none"]
  /\ UNCHANGED <<document,seen,checkpoint,entrance,recovered,refused,replayedFrom>>

Acknowledge ==
  /\ flight.phase = "committed"
  /\ seen' = flight.stamp
  /\ flight' = [flight EXCEPT !.phase = "none"]
  /\ UNCHANGED <<document,durable,checkpoint,entrance,recovered,refused,replayedFrom>>

Depart ==
  /\ document = "live"
  /\ document' = "departed"
  /\ checkpoint' = [pending |-> TRUE, base |-> seen, saving |-> IF flight.phase = "none" THEN 0 ELSE 1]
  /\ UNCHANGED <<durable,seen,flight,entrance,recovered,refused,replayedFrom>>

Arrive(kind) ==
  /\ document = "departed" /\ entrance = "none"
  /\ entrance' = kind
  /\ UNCHANGED <<document,durable,seen,flight,checkpoint,recovered,refused,replayedFrom>>

AnotherTabSaves ==
  /\ ~recovered /\ ~refused /\ durable # 2
  /\ durable' = 2
  /\ UNCHANGED <<document,seen,flight,checkpoint,entrance,recovered,refused,replayedFrom>>

Replay ==
  /\ checkpoint.pending /\ entrance # "none"
  /\ checkpoint' = [checkpoint EXCEPT !.pending = FALSE]
  /\ recovered' =
      /\ (entrance \in Reloads \/ Mutation = "wrong-entry")
      /\ (entrance # "copied-reload" \/ Mutation = "wrong-history")
      /\ entrance # "different-address" /\ entrance # "different-account"
      /\ (durable \in {checkpoint.base, checkpoint.saving, 3} \/ Mutation = "wrong-stamp")
  /\ refused' = ~recovered'
  /\ replayedFrom' = durable
  /\ durable' = IF recovered' THEN 3 ELSE durable
  /\ UNCHANGED <<document,seen,flight,entrance>>

Next ==
  StartSave \/ SaveDeparture \/ FinishSave \/ Acknowledge \/ Depart \/ AnotherTabSaves \/ Replay
  \/ \E kind \in Entrances : Arrive(kind)
Spec == Init /\ [][Next]_vars

ReloadOnly == recovered => entrance \in Reloads
SameHistory == recovered => entrance # "copied-reload"
ExactBinding == recovered => entrance \notin {"different-address", "different-account"}
NoDurableRollback == recovered => durable = 3
OtherTabWins == recovered => replayedFrom # 2
AcceptsOwnWrite == (recovered \/ refused) /\ entrance = "reload" /\ durable # 2 => recovered
=============================================================================
