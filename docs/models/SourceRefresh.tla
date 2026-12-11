--------------------------- MODULE SourceRefresh ---------------------------
EXTENDS Naturals, FiniteSets

CONSTANTS MaxEntries, ExactRetry, SealedBody, GuardReload
VARIABLES owner, nextId, entry, pending, fact, canReload, face, saved, reloading
vars == <<owner, nextId, entry, pending, fact, canReload, face, saved, reloading>>

Attempts == 1..2
Ids == 1..MaxEntries
Facts == 0..3  \* 0: absent, 3: blocked
Face(k, id, a) == [kind |-> k, id |-> id, attempt |-> a]
Closed == Face("Closed", 0, 0)
Empty == [id |-> 0, attempt |-> 0, phase |-> "Empty"]
Send(id, a, cap) == [id |-> id, body |-> a, captured |-> cap]

Init ==
  /\ owner = TRUE /\ nextId = 1 /\ entry = Empty /\ pending = {}
  /\ fact = 1 /\ canReload = TRUE /\ face = Closed /\ saved = Closed
  /\ reloading = FALSE

Projection ==
  CASE entry.phase = "Sending" -> Face("Held", 0, 0)
    [] entry.phase = "Unknown" -> Face("Retry", entry.id, entry.attempt)
    [] entry.phase = "Stale" -> Face(IF canReload THEN "Reload" ELSE "Update", 0, 0)
    [] fact \in Attempts -> Face("Fresh", 0, fact)
    [] OTHER -> Face(IF fact = 0 THEN "Absent" ELSE "Blocked", 0, 0)

Open ==
  /\ owner /\ face = Closed /\ face' = Projection
  /\ UNCHANGED <<owner, nextId, entry, pending, fact, canReload, saved, reloading>>

Close ==
  /\ face # Closed /\ face' = Closed
  /\ UNCHANGED <<owner, nextId, entry, pending, fact, canReload, saved, reloading>>

Read(a) ==
  /\ fact' = a
  /\ UNCHANGED <<owner, nextId, entry, pending, canReload, face, saved, reloading>>

Remedy ==
  /\ canReload' = ~canReload
  /\ UNCHANGED <<owner, nextId, entry, pending, fact, face, saved, reloading>>

NewOwner ==
  /\ ~owner /\ owner' = TRUE
  /\ UNCHANGED <<nextId, entry, pending, fact, canReload, face, saved, reloading>>

RetireOwner ==
  /\ owner /\ owner' = FALSE /\ entry' = Empty /\ face' = Closed
  /\ UNCHANGED <<nextId, pending, fact, canReload, saved, reloading>>

\* Fresh admission carries what the face read, even if the read later changed.
ChooseFresh ==
  /\ face.kind = "Fresh" /\ face' = Closed
  /\ IF owner /\ entry = Empty /\ nextId \in Ids
     THEN /\ entry' = [id |-> nextId, attempt |-> face.attempt, phase |-> "Sending"]
          /\ pending' = pending \cup {Send(nextId, face.attempt, face)}
          /\ nextId' = nextId + 1
     ELSE UNCHANGED <<entry, pending, nextId>>
  /\ UNCHANGED <<owner, fact, canReload, saved, reloading>>

Retry(cap) ==
  IF owner /\ entry.phase = "Unknown" /\ (~ExactRetry \/ entry.id = cap.id)
  THEN /\ entry' = [entry EXCEPT !.phase = "Sending"]
       /\ LET a == IF SealedBody \/ fact \notin Attempts THEN entry.attempt ELSE fact
          IN pending' = pending \cup {Send(entry.id, a, cap)}
  ELSE UNCHANGED <<entry, pending>>

ChooseRetry ==
  /\ face.kind = "Retry" /\ face' = Closed
  /\ Retry(face)
  /\ UNCHANGED <<owner, nextId, fact, canReload, saved, reloading>>

\* A retained retry caller can outlive a face and the original owner entry.
CaptureRetry ==
  /\ face.kind = "Retry" /\ saved' = face
  /\ UNCHANGED <<owner, nextId, entry, pending, fact, canReload, face, reloading>>

UseCaptured ==
  /\ saved.kind = "Retry" /\ saved' = Closed
  /\ Retry(saved)
  /\ UNCHANGED <<owner, nextId, fact, canReload, face, reloading>>

ChooseReload ==
  /\ face.kind = "Reload" /\ face' = Closed
  /\ reloading' = (canReload \/ ~GuardReload)
  /\ UNCHANGED <<owner, nextId, entry, pending, fact, canReload, saved>>

\* Fresh definite rejection retires. A rejected replay still holds its entry.
Reply(sent, answer) ==
  /\ sent \in pending /\ pending' = pending \ {sent}
  /\ entry' =
    IF owner /\ entry.id = sent.id
    THEN CASE answer = "Accepted" \/ (sent.captured.kind = "Fresh" /\ answer \in {"Refused", "Stale"}) -> Empty
           [] answer = "Stale" -> [entry EXCEPT !.phase = "Stale"]
           [] OTHER -> [entry EXCEPT !.phase = "Unknown"]
    ELSE entry
  /\ UNCHANGED <<owner, nextId, fact, canReload, face, saved, reloading>>

Answers == {"Accepted", "Unknown", "Refused", "Stale"}
Next ==
  /\ ~reloading
  /\ \/ Open \/ Close \/ ChooseFresh \/ ChooseRetry \/ CaptureRetry \/ UseCaptured \/ ChooseReload
     \/ Remedy \/ RetireOwner \/ NewOwner
     \/ \E a \in Facts : Read(a)
     \/ \E sent \in pending, answer \in Answers : Reply(sent, answer)
Spec == Init /\ [][Next]_vars

FreshFaces == {Face("Fresh", 0, a) : a \in Attempts}
RetryFaces == {Face("Retry", id, a) : id \in Ids, a \in Attempts}
FaceType == FreshFaces \cup RetryFaces
            \cup {Face(k, 0, 0) : k \in {"Closed", "Held", "Reload", "Update", "Blocked", "Absent"}}
TypeOK ==
  /\ owner \in BOOLEAN /\ canReload \in BOOLEAN /\ reloading \in BOOLEAN
  /\ nextId \in 1..(MaxEntries + 1) /\ fact \in Facts
  /\ entry \in {Empty} \cup [id : Ids, attempt : Attempts, phase : {"Sending", "Unknown", "Stale"}]
  /\ face \in FaceType /\ saved \in RetryFaces \cup {Closed}
  /\ pending \subseteq [id : Ids, body : Attempts, captured : FreshFaces \cup RetryFaces]

OneSendPerEntry ==
  /\ \A id \in Ids : Cardinality({sent \in pending : sent.id = id}) <= 1
  /\ (entry.phase = "Sending") <=> (\E sent \in pending : sent.id = entry.id)
RetiredOwner == ~owner => (entry = Empty /\ face = Closed)
RetriedExactEntry == \A sent \in pending : sent.captured.kind = "Retry" => sent.id = sent.captured.id
ReplaysSealedAttempt == \A sent \in pending : sent.body = sent.captured.attempt
OnlyUnknownRetries ==
  [][\A sent \in pending' \ pending : sent.captured.kind = "Retry" => (owner /\ entry.phase = "Unknown")]_vars
Still == [][(face # Closed /\ face' # Closed) => face' = face]_vars
RetiredReplyIsIgnored ==
  [][\A sent \in pending \ pending' : (~owner \/ sent.id # entry.id) => entry' = entry]_vars
ReloadOnlyIfPermitted ==
  [][(~reloading /\ reloading') => (face.kind = "Reload" /\ canReload)]_vars
=============================================================================
