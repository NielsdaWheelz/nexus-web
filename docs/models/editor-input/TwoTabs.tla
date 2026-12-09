----------------------------- MODULE TwoTabs -----------------------------
EXTENDS Integers, Sequences

CONSTANT Policy
ASSUME Policy \in {"leasePrefix", "preallocate", "replayUnacknowledged"}
Tabs == {"a","b"}
Edits == {"x","y","mark"}
Stream == [t \in Tabs |-> IF t = "a" THEN <<"x","y">> ELSE <<"mark">>]
\* x and y are stable logical edit ids for tab a; y's anchor is x.
\* mark is tab b's edit, and remote is one disjoint cross-device merge.
\* Text insertions are semantic edits, so replaying them twice is observable.
EmptyDoc == [text |-> <<>>, marked |-> FALSE, remote |-> FALSE, orphan |-> FALSE]
Apply(d, id) ==
  CASE id = "x" -> [d EXCEPT !.text = Append(@, "x")]
    [] id = "y" -> IF \E j \in DOMAIN d.text : d.text[j] = "x"
                    THEN [d EXCEPT !.text = Append(@, "y")]
                    ELSE [d EXCEPT !.orphan = TRUE]
    [] id = "mark" -> [d EXCEPT !.marked = TRUE]
    [] id = "remote" -> [d EXCEPT !.remote = TRUE]

VARIABLES issued, acked, bound, log, owner, phase, expected, lost, seen, view
vars == <<issued, acked, bound, log, owner, phase, expected, lost, seen, view>>
\* log models the store truth for verification. Its events also represent
\* successive coherent store snapshots. Clients read content and high-water,
\* not the logical ids used by the oracle below.
Prefix(r) == SubSeq(log,1,r)
Has(xs, id) == \E i \in DOMAIN xs : xs[i] = id
Local(xs) == SelectSeq(xs, LAMBDA id : id # "remote")
Revision == Len(log)
High(r) == Len(Local(Prefix(r)))
HeadEdit(t) == Stream[t][acked[t]+1]
HighestBound(t) == IF t = "a" THEN IF bound["x"] > bound["y"] THEN bound["x"] ELSE bound["y"]
                   ELSE bound["mark"]
EagerSeq(t) == 1 + IF High(Revision) > HighestBound(t) THEN High(Revision) ELSE HighestBound(t)

RECURSIVE At(_)
At(r) == IF r = 0 THEN EmptyDoc ELSE Apply(At(r-1), log[r])
RECURSIVE Install(_,_,_,_)
Install(d,t,k,r) ==
  IF k > issued[t] THEN d
  ELSE LET id == Stream[t][k]
           included == IF Policy = "replayUnacknowledged" THEN k <= acked[t]
                       ELSE bound[id] # 0 /\ bound[id] <= High(r)
       IN Install(IF included THEN d ELSE Apply(d,id),t,k+1,r)

Init == /\ issued = [t \in Tabs |-> 0] /\ acked = issued
        /\ bound = [id \in Edits |-> 0] /\ log = <<>>
        /\ owner = "none" /\ phase = "idle" /\ expected = 0 /\ lost = FALSE
        /\ seen = [t \in Tabs |-> 0] /\ view = [t \in Tabs |-> EmptyDoc]

Input(t) == /\ issued[t] < Len(Stream[t])
            /\ LET k == issued[t]+1
                   id == Stream[t][k]
               IN /\ issued' = [issued EXCEPT ![t] = k]
                  /\ view' = [view EXCEPT ![t] = Apply(@,id)]
                  /\ bound' = IF Policy = "preallocate" THEN [bound EXCEPT ![id] = EagerSeq(t)] ELSE bound
            /\ UNCHANGED <<acked,log,owner,phase,expected,lost,seen>>

Acquire(t) == /\ owner = "none" /\ acked[t] < issued[t]
              /\ owner' = t /\ phase' = "write" /\ expected' = Revision
              /\ bound' = IF Policy = "preallocate" THEN bound
                           ELSE [bound EXCEPT ![HeadEdit(t)] = High(Revision)+1]
              /\ UNCHANGED <<issued,acked,log,lost,seen,view>>

Remote == /\ ~Has(log, "remote") /\ log' = Append(log, "remote")
          /\ UNCHANGED <<issued,acked,bound,owner,phase,expected,lost,seen,view>>

\* The store's real contract acknowledges seq <= high without a payload test.
\* A conflicting revision leaves a new seq uncommitted. For the disjoint
\* foreign change in this fixture, a refreshed CAS envelope keeps the same edit.
Try == /\ phase = "write"
       /\ LET id == HeadEdit(owner)
              seq == bound[id]
          IN IF seq <= High(Revision)
                THEN /\ phase' = "reply" /\ UNCHANGED <<log,expected>>
             ELSE IF expected # Revision
                THEN /\ expected' = Revision /\ UNCHANGED <<log,phase>>
             ELSE /\ seq = High(Revision)+1 /\ log' = Append(log,id)
                  /\ phase' = "reply" /\ UNCHANGED expected
       /\ UNCHANGED <<issued,acked,bound,owner,lost,seen,view>>

LostReply == /\ phase = "reply" /\ ~lost /\ lost' = TRUE /\ phase' = "write"
             /\ UNCHANGED <<issued,acked,bound,log,owner,expected,seen,view>>

Ack == /\ phase = "reply" /\ acked' = [acked EXCEPT ![owner] = @+1]
       /\ owner' = "none" /\ phase' = "idle" /\ expected' = 0
       /\ UNCHANGED <<issued,bound,log,lost,seen,view>>

\* A read can deliver a historical prefix before or after the writer's reply.
\* Regressing reads stutter; an accepted read advances the coherent base.
Read(t,r) == /\ r \in (seen[t]+1)..Revision
             /\ seen' = [seen EXCEPT ![t] = r]
             /\ view' = [view EXCEPT ![t] = Install(At(r),t,1,r)]
             /\ UNCHANGED <<issued,acked,bound,log,owner,phase,expected,lost>>

Next == (\E t \in Tabs : Input(t) \/ Acquire(t)) \/ Remote \/ Try \/ Ack \/ LostReply \/
        (\E t \in Tabs, r \in 1..Revision : Read(t,r))
Spec == Init /\ [][Next]_vars /\ WF_vars(Try) /\ WF_vars(Ack) /\
        \A t \in Tabs : WF_vars(Acquire(t)) /\ WF_vars(Read(t,Revision))

\* Independent oracle uses the actual ids the store contains. No oracle
\* lookup occurs in client transitions.
ConfirmedReal == \A t \in Tabs : \A i \in 1..acked[t] :
  LET id == Stream[t][i] IN /\ bound[id] \in DOMAIN Local(log)
                             /\ Local(log)[bound[id]] = id
StoredOnce == /\ \A i,j \in DOMAIN log : i # j => log[i] # log[j]
              /\ \A i \in DOMAIN log : log[i] = "y" => Has(SubSeq(log,1,i-1),"x")
Truth(t,r) ==
  LET x == Has(Prefix(r),"x") \/ (t = "a" /\ issued[t] >= 1)
      y == Has(Prefix(r),"y") \/ (t = "a" /\ issued[t] >= 2)
  IN [text |-> IF y THEN <<"x","y">> ELSE IF x THEN <<"x">> ELSE <<>>,
      marked |-> Has(Prefix(r),"mark") \/ (t = "b" /\ issued[t] = 1),
      remote |-> Has(Prefix(r),"remote"), orphan |-> FALSE]
ViewExact == \A t \in Tabs : view[t] = Truth(t,seen[t])
\* Restrict the naive-replay mutant's observation to a pending dependent input
\* and a read before its predecessor's acknowledgement.
DependentView == issued["a"] = 2 /\ acked["a"] = 0 /\ Has(Prefix(seen["a"]),"x")
                 => view["a"] = Truth("a",seen["a"])
Settles == []<>(\A t \in Tabs : acked[t] = issued[t] /\ seen[t] = Revision)
=============================================================================
