--------------------------- MODULE CanonicalRoot ----------------------------
EXTENDS Naturals
CONSTANTS MaxVersion, BrokenObserver
VARIABLES mode, source, answer, observed, admitting, admitted, cached
vars == <<mode, source, answer, observed, admitting, admitted, cached>>
Proofs == [version : 1..MaxVersion, present : BOOLEAN]
None == [version |-> 0, present |-> FALSE]
Active == mode # "retired"
Visible == Active /\ observed.present /\ admitted.present /\ cached

Init == /\ mode = "watching"
        /\ source \in [version : {1}, present : BOOLEAN]
        /\ answer = None /\ observed = None /\ admitting = None /\ admitted = None
        /\ cached \in BOOLEAN

\* The last published metadata and admitted editor survive a request invalidation.
Invalidate(present) ==
    /\ Active /\ source.version < MaxVersion
    /\ source' = [version |-> source.version + 1, present |-> present]
    /\ UNCHANGED <<mode, answer, observed, admitting, admitted, cached>>

Request ==
    /\ mode = "watching" /\ answer = None /\ observed # source
    /\ answer' = source
    /\ UNCHANGED <<mode, source, observed, admitting, admitted, cached>>

Observe ==
    /\ answer # None /\ answer' = None
    /\ LET current == mode = "watching" /\ answer = source IN
          /\ observed' = IF current THEN answer ELSE observed
          /\ mode' = IF current /\ BrokenObserver /\ admitted.present /\ ~answer.present THEN "lost" ELSE mode
    /\ UNCHANGED <<source, admitting, admitted, cached>>

\* A missing first proof has no writing to admit, even with a cached document.
StartAdmission ==
    /\ Active /\ admitting = None /\ observed = source /\ observed # admitted
    /\ (observed.present \/ admitted # None)
    /\ admitting' = observed
    /\ UNCHANGED <<mode, source, answer, observed, admitted, cached>>

FinishAdmission ==
    /\ admitting # None /\ admitting' = None
    /\ LET current == Active /\ admitting = source IN
          /\ admitted' = IF current THEN admitting ELSE admitted
          /\ cached' = (cached \/ (current /\ admitting.present))
    /\ UNCHANGED <<mode, source, answer, observed>>

ReleaseCache ==
    /\ cached /\ ~admitted.present /\ cached' = FALSE
    /\ UNCHANGED <<mode, source, answer, observed, admitting, admitted>>

Retire ==
    /\ Active /\ mode' = "retired"
    /\ UNCHANGED <<source, answer, observed, admitting, admitted, cached>>

Next == Request \/ Observe \/ StartAdmission \/ FinishAdmission \/ ReleaseCache \/
        Retire \/ (\E present \in BOOLEAN : Invalidate(present))
Spec == Init /\ [][Next]_vars /\ WF_vars(Request) /\ WF_vars(Observe) /\
        WF_vars(StartAdmission) /\ WF_vars(FinishAdmission)

TypeOK == /\ mode \in {"watching", "lost", "retired"} /\ source \in Proofs
          /\ \A p \in {answer, observed, admitting, admitted} : p \in Proofs \cup {None}
          /\ cached \in BOOLEAN
ProofOrder == admitted.version <= observed.version /\ observed.version <= source.version
AdmittedLiveHasDocument == admitted.present => cached
ObservationOwnsProof ==
    [][observed' # observed => mode = "watching" /\ answer = source /\ observed' = answer]_vars
AdmissionOwnsProof ==
    [][admitted' # admitted => Active /\ admitting = source /\ admitted' = admitting /\
        (admitting.present \/ admitted # None)]_vars
StableRestoreRecovers ==
    \A version \in 1..MaxVersion :
        (Active /\ source.version = version /\ source.present) ~>
        (~Active \/ source.version # version \/ (observed = source /\ admitted = source /\ Visible))
=============================================================================
