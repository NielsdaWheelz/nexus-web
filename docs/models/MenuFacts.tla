------------------------------ MODULE MenuFacts ------------------------------
(* the facts protocol of docs/menus.md for one thing: a client copy, a menu
   painted from it, reads that revalidate the copy, writes chosen from the
   painted menu, a client that may resend a write whose answer it lost, and
   another device that changes the thing at any moment.

   the thing has one set fact s (say finished), a version v that every change
   bumps, and a premise p that only some changes move: media's
   acquisition_revision moves when it is acquired or filed again, not when it
   is finished. a set verb names the state it makes (`mark finished`); a
   destroy carries the premise it was shown under. the other device may flip
   s, file the thing again, or delete it. each mutation constant switches one
   rule off, and each must fail a property. *)
EXTENDS Naturals

CONSTANTS MaxOpens, MaxWrites, MaxOther,
          Serial,          \* the kind's store runs one read at a time
          Absolute,        \* a set verb makes its named state; FALSE: it toggles the server's
          PremiseCheck,    \* a destroy is refused when the premise it was shown moved
          InstallAnswers,  \* mutation: a write's answer is installed into the copy
          LiveMenu,        \* mutation: a delivered read repaints the open menu
          ReadOnOpen       \* an open asks for fresh facts in the background

VARIABLES truth, copy, open, painted, reads, dirty, writes, ids,
          opens, others, made, atOpen, freshEpoch, broken, wronged

vars == <<truth, copy, open, painted, reads, dirty, writes, ids,
          opens, others, made, atOpen, freshEpoch, broken, wronged>>

Facts == [s : {0, 1}, v : Nat, p : Nat, gone : BOOLEAN]
None == [s |-> 0, v |-> 0, p |-> 0, gone |-> FALSE]

Init ==
  /\ truth = None /\ copy = None /\ open = FALSE /\ painted = None
  /\ reads = {} /\ dirty = FALSE /\ writes = {} /\ ids = 0
  /\ opens = 0 /\ others = 0 /\ made = 0 /\ atOpen = 0 /\ freshEpoch = 0
  /\ broken = FALSE /\ wronged = FALSE

\* ask the store to revalidate; a serial store coalesces into one later read
Request(ep) ==
  IF Serial /\ reads # {}
  THEN /\ dirty' = TRUE /\ UNCHANGED <<reads, ids>>
  ELSE /\ reads' = reads \cup {[id |-> ids, ep |-> ep, served |-> FALSE, val |-> None]}
       /\ ids' = ids + 1
       /\ UNCHANGED dirty

Open ==
  /\ ~open /\ ~copy.gone /\ opens < MaxOpens
  /\ open' = TRUE /\ painted' = copy
  /\ opens' = opens + 1 /\ atOpen' = truth.v
  /\ IF ReadOnOpen THEN Request(opens + 1) ELSE UNCHANGED <<reads, dirty, ids>>
  /\ UNCHANGED <<truth, copy, writes, others, made, freshEpoch, broken, wronged>>

Close ==
  /\ open /\ open' = FALSE
  /\ UNCHANGED <<truth, copy, painted, reads, dirty, writes, ids, opens, others,
                 made, atOpen, freshEpoch, broken, wronged>>

\* a row runs what was painted: the set verb shown, or a destroy with its premise
Choose(kind) ==
  /\ open /\ made < MaxWrites
  /\ writes' = writes \cup {[id |-> ids, kind |-> kind, target |-> 1 - painted.s,
                             premise |-> painted.p, st |-> "sent", ans |-> None]}
  /\ ids' = ids + 1 /\ made' = made + 1 /\ open' = FALSE
  /\ UNCHANGED <<truth, copy, painted, reads, dirty, opens, others, atOpen,
                 freshEpoch, broken, wronged>>

\* the client lost an answer and sends the same write again
Resend(w) ==
  /\ made < MaxWrites
  /\ writes' = writes \cup {[w EXCEPT !.id = ids, !.st = "sent", !.ans = None]}
  /\ ids' = ids + 1 /\ made' = made + 1
  /\ UNCHANGED <<truth, copy, open, painted, reads, dirty, opens, others, atOpen,
                 freshEpoch, broken, wronged>>

\* another device finishes or unfinishes it, files it again, or deletes it
Other ==
  /\ others < MaxOther /\ ~truth.gone
  /\ \/ \E s \in {0, 1} : truth' = [truth EXCEPT !.s = s, !.v = @ + 1]
     \/ truth' = [truth EXCEPT !.p = @ + 1, !.v = @ + 1]
     \/ truth' = [truth EXCEPT !.gone = TRUE, !.v = @ + 1]
  /\ others' = others + 1
  /\ UNCHANGED <<copy, open, painted, reads, dirty, writes, ids, opens, made,
                 atOpen, freshEpoch, broken, wronged>>

Serve(r) ==
  /\ ~r.served
  /\ reads' = (reads \ {r}) \cup {[r EXCEPT !.served = TRUE, !.val = truth]}
  /\ UNCHANGED <<truth, copy, open, painted, dirty, writes, ids, opens, others,
                 made, atOpen, freshEpoch, broken, wronged>>

Deliver(r) ==
  /\ r.served
  /\ copy' = r.val
  /\ painted' = IF LiveMenu /\ open THEN r.val ELSE painted
  /\ freshEpoch' = IF r.ep > freshEpoch THEN r.ep ELSE freshEpoch
  /\ IF Serial /\ dirty
     THEN /\ reads' = (reads \ {r}) \cup {[id |-> ids, ep |-> opens, served |-> FALSE, val |-> None]}
          /\ ids' = ids + 1 /\ dirty' = FALSE
     ELSE /\ reads' = reads \ {r} /\ UNCHANGED <<ids, dirty>>
  /\ UNCHANGED <<truth, open, writes, opens, others, made, atOpen, broken, wronged>>

Settled(w, st) == (writes \ {w}) \cup {[w EXCEPT !.st = st, !.ans = truth']}

Apply(w) ==
  /\ w.st = "sent"
  /\ CASE truth.gone ->
            \* a destroy of what is already gone succeeds; anything else is refused
            /\ truth' = truth /\ writes' = Settled(w, IF w.kind = "destroy" THEN "applied" ELSE "refused")
            /\ UNCHANGED <<broken, wronged>>
       [] w.kind = "set" ->
            LET s == IF Absolute THEN w.target ELSE 1 - truth.s IN
            /\ truth' = IF s = truth.s THEN truth ELSE [truth EXCEPT !.s = s, !.v = @ + 1]
            /\ broken' = (broken \/ s # w.target)
            /\ writes' = Settled(w, "applied")
            /\ UNCHANGED wronged
       [] OTHER ->
            IF ~PremiseCheck \/ truth.p = w.premise
            THEN /\ truth' = [truth EXCEPT !.gone = TRUE, !.v = @ + 1]
                 /\ wronged' = (wronged \/ truth.p # w.premise)
                 /\ writes' = Settled(w, "applied")
                 /\ UNCHANGED broken
            ELSE /\ truth' = truth /\ writes' = Settled(w, "refused")
                 /\ UNCHANGED <<broken, wronged>>
  /\ UNCHANGED <<copy, open, painted, reads, dirty, ids, opens, others, made,
                 atOpen, freshEpoch>>

\* a settled write, applied or refused, asks its thing's store to revalidate
Settle(w) ==
  /\ w.st # "sent"
  /\ writes' = writes \ {w}
  /\ copy' = IF InstallAnswers THEN w.ans ELSE copy
  /\ Request(opens)
  /\ UNCHANGED <<truth, open, painted, opens, others, made, atOpen, freshEpoch,
                 broken, wronged>>

Next ==
  \/ Open \/ Close \/ Choose("set") \/ Choose("destroy") \/ Other
  \/ \E r \in reads : Serve(r) \/ Deliver(r)
  \/ \E w \in writes : Apply(w) \/ Settle(w) \/ Resend(w)

Spec == Init /\ [][Next]_vars
        /\ WF_vars(\E r \in reads : Serve(r)) /\ WF_vars(\E r \in reads : Deliver(r))
        /\ WF_vars(\E w \in writes : Apply(w)) /\ WF_vars(\E w \in writes : Settle(w))

TypeOK ==
  /\ truth \in Facts /\ copy \in Facts /\ painted \in Facts
  /\ open \in BOOLEAN /\ dirty \in BOOLEAN
  /\ \A w \in writes : w.st \in {"sent", "applied", "refused"}

\* a set verb, sent once or resent, leaves the thing in the state its words name
WordsHold == ~broken
\* a destroy never lands on an acquisition the reader did not see
NoUnseenDestroy == ~wronged
\* nothing moves in an open menu
Still == [][(open /\ open') => painted' = painted]_vars
\* the copy never moves backward
Monotone == [][copy'.v >= copy.v]_vars
\* once the previous open's read has landed, an open paints at least what was true then
OneOpenBehind ==
  [][(~open /\ open' /\ opens > 0 /\ freshEpoch >= opens) => painted'.v >= atOpen]_vars
\* every open's read lands
Revalidates == (freshEpoch < opens) ~> (freshEpoch >= opens)
\* every write is answered
Answers == (writes # {}) ~> (writes = {})
=============================================================================
