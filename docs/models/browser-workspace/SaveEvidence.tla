-------------------------- MODULE SaveEvidence --------------------------
EXTENDS Naturals
CONSTANT MaxSeq, Copies, LocalMeansSaved, TrustOtherReplica, RepeatEffect, KeepClaimOnGrantLoss
ASSUME Copies >= 1 /\ MaxSeq >= 1
Replicas == 1..Copies
Keys == Replicas \X (1..MaxSeq)

\* A key denotes one immutable client command. One account, successive replica
\* lifetimes. Local commits serialize, though later edits may start before ACK.
\* Each prefix denotes its entire preceding history. Sent requests may arrive
\* after eviction; any already-accepted prefix may be returned late or twice.
VARIABLES current, protected, local, observed, sent, accepted, applications, shown
vars == <<current, protected, local, observed, sent, accepted, applications, shown>>
zeros == [r \in Replicas |-> 0]
Init ==
    /\ current = 1 /\ protected \in BOOLEAN /\ local = 0 /\ observed = 0
    /\ sent = zeros /\ accepted = zeros /\ shown = zeros
    /\ applications = [k \in Keys |-> 0]

LocalCommit ==
    /\ local < MaxSeq /\ local' = local + 1
    /\ shown' = IF protected \/ LocalMeansSaved
                THEN [shown EXCEPT ![current] = local + 1] ELSE shown
    /\ UNCHANGED <<current, protected, observed, sent, accepted, applications>>

Send ==
    /\ sent[current] < local
    /\ sent' = [sent EXCEPT ![current] = local]
    /\ UNCHANGED <<current, protected, local, observed, accepted, applications, shown>>

Deliver(r, n) ==
    /\ n <= sent[r] /\ n <= accepted[r] + 1
    /\ accepted' = IF n > accepted[r] THEN [accepted EXCEPT ![r] = n] ELSE accepted
    /\ applications' = IF n > accepted[r] \/ RepeatEffect
                       THEN [applications EXCEPT ![<<r,n>>] = @ + 1] ELSE applications
    /\ UNCHANGED <<current, protected, local, observed, sent, shown>>

Receive(r, n) ==
    /\ (r = current \/ TrustOtherReplica)
    /\ observed < n /\ n <= accepted[r] /\ n <= local
    /\ observed' = n
    /\ shown' = IF n > shown[current] THEN [shown EXCEPT ![current] = n] ELSE shown
    /\ UNCHANGED <<current, protected, local, sent, accepted, applications>>

EvictAndReopen ==
    /\ ~protected /\ current < Copies
    /\ current' = current + 1 /\ protected' \in BOOLEAN
    /\ local' = 0 /\ observed' = 0
    /\ UNCHANGED <<sent, accepted, applications, shown>>

ObserveGrantLoss ==
    /\ protected /\ protected' = FALSE
    /\ shown' = IF KeepClaimOnGrantLoss THEN shown
                ELSE [shown EXCEPT ![current] = observed]
    /\ UNCHANGED <<current, local, observed, sent, accepted, applications>>

Next ==
    \/ LocalCommit \/ Send \/ EvictAndReopen \/ ObserveGrantLoss
    \/ \E r \in Replicas, n \in 1..MaxSeq : Deliver(r,n) \/ Receive(r,n)

Spec == Init /\ [][Next]_vars
Types ==
    /\ current \in Replicas /\ protected \in BOOLEAN
    /\ local \in 0..MaxSeq /\ observed \in 0..local
    /\ sent \in [Replicas -> 0..MaxSeq] /\ accepted \in [Replicas -> 0..MaxSeq]
    /\ shown \in [Replicas -> 0..MaxSeq] /\ applications \in [Keys -> Nat]
EvictableClaim == ~protected => shown[current] <= observed
ReceiptMatchesReplica == observed <= accepted[current]
EverySavedEditRecoverable ==
    \A r \in Replicas : shown[r] <= accepted[r] \/ (r = current /\ shown[r] <= local)
ServerHistory ==
    \A r \in Replicas, n \in 1..MaxSeq :
        applications[<<r,n>>] = (IF n <= accepted[r] THEN 1 ELSE 0)

\* Conditional progress only. While a pending command is retained, assume that
\* a send, delivery, and a matching response each eventually get their turn.
FairSpec == Spec /\ WF_vars(Send)
            /\ \A r \in Replicas, n \in 1..MaxSeq :
                   WF_vars(Deliver(r,n)) /\ WF_vars(Receive(r,n))
Settlement == \A r \in Replicas, n \in 1..MaxSeq :
    (current = r /\ local >= n) ~> (observed >= n \/ current # r)
=============================================================================
