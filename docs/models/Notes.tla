------------------------------- MODULE Notes -------------------------------
(* The words of a book's notes, held by the media annotations store for the
   one map it has accepted. A row at rest, the reading place at rest, or a
   press on a call wants an owner. One request a turn carries every wanted
   owner. An answer lands only in the publication that asked for it. A failed
   owner is asked again only when the reader presses retry.

   Not modelled: the 64-owner chunk, the edition source, the account. *)
EXTENDS Naturals, FiniteSets

CONSTANTS Owners, MaxIdentity,
          StaleLands,       \* mutation: an old publication's answer is kept
          WantWhileFlying,  \* mutation: an owner in the air can be wanted again
          Strands,          \* mutation: a failure or an abort forgets its owners
          AbsentStrands,    \* mutation: an owner the answer omits stays in the air
          AutoRewant        \* mutation: a row wants a failed owner by itself

VARIABLES identity, note, flights, heldAt, asked

vars == <<identity, note, flights, heldAt, asked>>

Flight == [id : 1..MaxIdentity, owners : SUBSET Owners]

TypeOK ==
  /\ identity \in 1..MaxIdentity
  /\ note \in [Owners -> {"none", "wanted", "flying", "held", "failed"}]
  /\ flights \subseteq Flight
  /\ heldAt \in [Owners -> 0..MaxIdentity]
  /\ \A o \in Owners : asked[o] \in Nat

Init ==
  /\ identity = 1
  /\ note = [o \in Owners |-> "none"]
  /\ flights = {}
  /\ heldAt = [o \in Owners |-> 0]
  /\ asked = [o \in Owners |-> 0]

(* A row rests, the place rests near a call, or a call is pressed. *)
Want(o) ==
  /\ note[o] \in {"none"} \cup (IF WantWhileFlying THEN {"flying"} ELSE {})
                          \cup (IF AutoRewant THEN {"failed"} ELSE {})
  /\ note' = [note EXCEPT ![o] = "wanted"]
  /\ UNCHANGED <<identity, flights, heldAt, asked>>

(* The reader presses retry on a failed row. *)
Retry(o) ==
  /\ note[o] = "failed"
  /\ note' = [note EXCEPT ![o] = "wanted"]
  /\ asked' = [asked EXCEPT ![o] = 0]
  /\ UNCHANGED <<identity, flights, heldAt>>

(* The turn ends: every wanted owner leaves in one request. *)
Flush ==
  LET wanted == {o \in Owners : note[o] = "wanted"} IN
  /\ wanted # {}
  /\ note' = [o \in Owners |-> IF o \in wanted THEN "flying" ELSE note[o]]
  /\ flights' = flights \cup {[id |-> identity, owners |-> wanted]}
  /\ asked' = [o \in Owners |-> IF o \in wanted THEN asked[o] + 1 ELSE asked[o]]
  /\ UNCHANGED <<identity, heldAt>>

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
    /\ UNCHANGED <<identity, asked>>

Fail(f) ==
  /\ f \in flights
  /\ flights' = flights \ {f}
  /\ IF f.id = identity /\ ~Strands
       THEN note' = [o \in Owners |-> IF o \in f.owners THEN "failed" ELSE note[o]]
       ELSE UNCHANGED note
  /\ UNCHANGED <<identity, heldAt, asked>>

(* The store accepts a map with another identity. Old requests are aborted;
   whatever they answer is dropped. *)
Rebind ==
  /\ identity < MaxIdentity
  /\ identity' = identity + 1
  /\ note' = [o \in Owners |-> "none"]
  /\ heldAt' = [o \in Owners |-> 0]
  /\ asked' = [o \in Owners |-> 0]
  /\ UNCHANGED flights

Next ==
  \/ \E o \in Owners : Want(o) \/ Retry(o)
  \/ Flush
  \/ \E f \in flights : Answer(f) \/ Fail(f)
  \/ Rebind

Spec ==
  /\ Init /\ [][Next]_vars
  /\ WF_vars(Flush)
  /\ \A f \in Flight : WF_vars(Answer(f) \/ Fail(f))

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

(* A wanted owner is answered, fails, or its publication leaves. *)
Settles ==
  \A o \in Owners :
    (note[o] \in {"wanted", "flying"}) ~> (note[o] \in {"none", "held", "failed"})
=============================================================================
