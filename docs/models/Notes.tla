------------------------------- MODULE Notes -------------------------------
(* The words of a book's notes, held by the media annotations store for the
   one map it has accepted. A row at rest, the reading place at rest, or a
   press on a call wants an owner. At the end of the turn, disjoint chunks
   carry every wanted owner. An answer lands only in the publication that
   asked for it. One stale reply per repair ticket rereads the map. Further
   requests against that map need a press until a different map lands.

   ChunkLimit abstracts 32. Rebind abstracts every epoch retirement. The
   model abstracts saved members as answers and failures without stale replies. *)
EXTENDS Naturals, FiniteSets

CONSTANTS Owners, MaxIdentity, ChunkLimit, MaxTicket,
          StaleLands,       \* mutation: an old publication's answer is kept
          WantWhileFlying,  \* mutation: an owner in the air can be wanted again
          Strands,          \* mutation: a failure or an abort forgets its owners
          AbsentStrands,    \* mutation: an owner the answer omits stays in the air
          AutoRewant,       \* mutation: a row wants a failed owner by itself
          RepeatRepair,     \* mutation: sibling stale replies restart the map
          AutoAfterStale    \* mutation: a new row bypasses the stale map gate

VARIABLES identity, note, flights, heldAt, asked, pressed, stale, ticket, repairs

vars == <<identity, note, flights, heldAt, asked, pressed, stale, ticket, repairs>>

Flight == [id : 1..MaxIdentity, owners : SUBSET Owners, ticket : 1..MaxTicket,
           passiveAfterStale : BOOLEAN]

TypeOK ==
  /\ identity \in 1..MaxIdentity
  /\ note \in [Owners -> {"none", "wanted", "flying", "held", "failed"}]
  /\ flights \subseteq Flight
  /\ heldAt \in [Owners -> 0..MaxIdentity]
  /\ \A o \in Owners : asked[o] \in Nat
  /\ pressed \subseteq {o \in Owners : note[o] = "wanted"}
  /\ stale \in BOOLEAN
  /\ ticket \in [id : 1..MaxTicket, phase : {"ready", "reading", "done"}]
  /\ repairs \in Nat

Init ==
  /\ identity = 1
  /\ note = [o \in Owners |-> "none"]
  /\ flights = {}
  /\ heldAt = [o \in Owners |-> 0]
  /\ asked = [o \in Owners |-> 0]
  /\ pressed = {}
  /\ stale = FALSE
  /\ ticket = [id |-> 1, phase |-> "ready"]
  /\ repairs = 0

(* A row or the reading place rests. *)
Want(o) ==
  /\ note[o] \in {"none"} \cup (IF WantWhileFlying THEN {"flying"} ELSE {})
                          \cup (IF AutoRewant THEN {"failed"} ELSE {})
  /\ note' = [note EXCEPT ![o] = IF stale /\ ~AutoAfterStale THEN "failed" ELSE "wanted"]
  /\ UNCHANGED <<identity, flights, heldAt, asked, pressed, stale, ticket, repairs>>

(* The reader presses a call or retries a failed row. While a repair is
   reading, the press can ask for the note but cannot restart that repair. *)
Press(o) ==
  /\ note[o] \in {"none", "wanted", "failed"} /\ o \notin pressed
  /\ ticket.phase # "done" \/ ticket.id < MaxTicket
  /\ note' = [note EXCEPT ![o] = "wanted"]
  /\ asked' = [asked EXCEPT ![o] = 0]
  /\ pressed' = pressed \cup {o}
  /\ IF ticket.phase = "done"
       THEN /\ ticket' = [id |-> ticket.id + 1, phase |-> "ready"]
            /\ repairs' = 0
       ELSE UNCHANGED <<ticket, repairs>>
  /\ UNCHANGED <<identity, flights, heldAt, stale>>

(* The turn ends. Chunk membership can vary, but each owner flies once. *)
Flush ==
  LET wanted == {o \in Owners : note[o] = "wanted"}
      send == IF stale /\ ~AutoAfterStale THEN wanted \cap pressed ELSE wanted
      chunks == {c \in SUBSET send : c # {} /\ Cardinality(c) <= ChunkLimit} IN
    /\ wanted # {}
    /\ \E batches \in SUBSET chunks :
         /\ UNION batches = send
         /\ \A c, d \in batches : c # d => c \cap d = {}
         /\ flights' = flights \cup {
              [id |-> identity, owners |-> c, ticket |-> ticket.id,
               passiveAfterStale |-> stale /\ ~(c \subseteq pressed)] : c \in batches}
    /\ note' = [o \in Owners |-> CASE o \in send -> "flying"
                                  [] o \in wanted -> "failed"
                                  [] OTHER -> note[o]]
    /\ asked' = [o \in Owners |-> IF o \in send THEN asked[o] + 1 ELSE asked[o]]
    /\ pressed' = {}
    /\ UNCHANGED <<identity, heldAt, stale, ticket, repairs>>

(* The answer names some of the owners asked. The rest own nothing here:
   they are held too, with no words. *)
Answer(f) ==
  \E present \in SUBSET f.owners :
    LET lands(o) == o \in present \/ (o \in f.owners /\ ~AbsentStrands) IN
    /\ f \in flights
    /\ flights' = flights \ {f}
    /\ IF f.id = identity \/ StaleLands
         THEN /\ note' = [o \in Owners |-> IF lands(o) THEN "held" ELSE note[o]]
              /\ heldAt' = [o \in Owners |-> IF lands(o) THEN f.id ELSE heldAt[o]]
         ELSE UNCHANGED <<note, heldAt>>
    /\ UNCHANGED <<identity, asked, pressed, stale, ticket, repairs>>

Fail(f, changed) ==
  LET current == f.id = identity
      repair == changed /\ current /\ f.ticket = ticket.id
                /\ (ticket.phase = "ready" \/ RepeatRepair) IN
  /\ f \in flights
  /\ flights' = flights \ {f}
  /\ IF current /\ ~Strands
       THEN note' = [o \in Owners |-> IF o \in f.owners THEN "failed" ELSE note[o]]
       ELSE UNCHANGED note
  /\ stale' = (stale \/ (current /\ changed))
  /\ IF repair
       THEN /\ ticket' = [ticket EXCEPT !.phase = "reading"]
            /\ repairs' = repairs + 1
       ELSE UNCHANGED <<ticket, repairs>>
  /\ UNCHANGED <<identity, heldAt, asked, pressed>>

FinishRepair ==
  /\ ticket.phase = "reading"
  /\ ticket' = [ticket EXCEPT !.phase = "done"]
  /\ UNCHANGED <<identity, note, flights, heldAt, asked, pressed, stale, repairs>>

(* The store accepts a map with another identity. Old requests are aborted;
   whatever they answer is dropped. *)
Rebind ==
  /\ identity < MaxIdentity
  /\ identity' = identity + 1
  /\ note' = [o \in Owners |-> "none"]
  /\ heldAt' = [o \in Owners |-> 0]
  /\ asked' = [o \in Owners |-> 0]
  /\ pressed' = {}
  /\ stale' = FALSE
  /\ ticket' = [id |-> 1, phase |-> "ready"]
  /\ repairs' = 0
  /\ UNCHANGED flights

Settle(f) == Answer(f) \/ Fail(f, FALSE) \/ Fail(f, TRUE)

Next ==
  \/ \E o \in Owners : Want(o) \/ Press(o)
  \/ Flush
  \/ \E f \in flights : Settle(f)
  \/ FinishRepair
  \/ Rebind

Spec ==
  /\ Init /\ [][Next]_vars
  /\ WF_vars(Flush)
  /\ WF_vars(FinishRepair)
  /\ \A f \in Flight : WF_vars(Settle(f))

Current == {f \in flights : f.id = identity}

(* An owner is in the air exactly when one request of this publication carries it. *)
OneFlight ==
  \A o \in Owners :
    /\ Cardinality({f \in Current : o \in f.owners}) <= 1
    /\ (note[o] = "flying") <=> (\E f \in Current : o \in f.owners)

(* Held words belong to the publication on the page. *)
OwnWords == \A o \in Owners : note[o] = "held" => heldAt[o] = identity

(* Without a press, a publication asks for an owner once. *)
Quiet == \A o \in Owners : asked[o] <= 1

OneRepair == repairs <= 1

PressAfterStale == \A f \in flights : ~f.passiveAfterStale

RepairSettles == (ticket.phase = "reading") ~> (ticket.phase # "reading")

(* A wanted owner is answered, fails, or its publication leaves. *)
Settles ==
  \A o \in Owners :
    (note[o] \in {"wanted", "flying"}) ~> (note[o] \in {"none", "held", "failed"})
=============================================================================
