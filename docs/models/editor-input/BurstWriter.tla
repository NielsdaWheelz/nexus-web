----------------------------- MODULE BurstWriter -----------------------------
EXTENDS Integers, Sequences

CONSTANT Policy
ASSUME Policy \in {"prefix", "replaceView", "freshRetry"}
VARIABLES issued, written, known, live, disk, replies, reliable, retriedAsNew
vars == <<issued, written, known, live, disk, replies, reliable, retriedAsNew>>

\* Initial row a has body 'ab' and one child c. Four loaded, locally legal
\* commands are issued in order. Their ids are their positions in the script.
Commands == <<"split", "type", "indent", "moveUp">>
Apply(doc, i) ==
  CASE Commands[i] = "split" ->
         [doc EXCEPT !.roots = <<"a", "b">>, !.a = <<"a">>, !.b = <<"b">>]
    [] Commands[i] = "type" -> [doc EXCEPT !.b = <<"x">> \o @]
    [] Commands[i] = "indent" ->
         [doc EXCEPT !.roots = <<"a">>, !.children = <<"c", "b">>]
    [] Commands[i] = "moveUp" -> [doc EXCEPT !.children = <<"b", "c">>]

\* Independent oracle for the five user-visible or committed prefixes.
Expected(i) == [roots |-> IF i \in {1,2} THEN <<"a", "b">> ELSE <<"a">>,
  a |-> IF i = 0 THEN <<"a","b">> ELSE <<"a">>,
  b |-> CASE i = 0 -> <<>> [] i = 1 -> <<"b">> [] OTHER -> <<"x","b">>,
  children |-> CASE i < 3 -> <<"c">> [] i = 3 -> <<"c","b">> [] OTHER -> <<"b","c">>]

RECURSIVE Replay(_,_,_)
Replay(doc, lo, hi) ==
  IF lo > hi THEN doc ELSE Replay(Apply(doc, lo), lo+1, hi)

Init == /\ issued = 0 /\ written = 0 /\ known = 0
        /\ live = Expected(0) /\ disk = Expected(0)
        /\ replies = {} /\ reliable = FALSE /\ retriedAsNew = FALSE

Input == /\ issued < Len(Commands) /\ issued' = issued + 1
         /\ live' = Apply(live, issued')
         /\ UNCHANGED <<written, known, disk, replies, reliable, retriedAsNew>>

\* One serialized sender. The store can commit even when its reply is lost.
CommitHead == LET i == known + 1 IN
   /\ i <= issued /\ i = written + 1
   /\ written' = i /\ disk' = Apply(disk, i) /\ replies' = replies \cup {i}
   /\ UNCHANGED <<issued, known, live, reliable, retriedAsNew>>

RetryHead == LET i == known + 1 IN
   /\ i <= issued /\ i = written /\ i \notin replies
   /\ replies' = replies \cup {i}
   /\ IF Policy = "freshRetry" /\ ~retriedAsNew
         THEN /\ disk' = Apply(disk, i) /\ retriedAsNew' = TRUE
         ELSE UNCHANGED <<disk, retriedAsNew>>
   /\ UNCHANGED <<issued, known, live, written, reliable>>

\* Keeping a delivered reply represents a further duplicate in the channel.
\* Only the current head can advance known; an old duplicate can arrive later.
Receive(i, dup) ==
   /\ i \in replies /\ known' = IF i = known + 1 THEN i ELSE known
   /\ live' = IF Policy = "replaceView" THEN Expected(i) ELSE live
   /\ replies' = IF dup THEN replies ELSE replies \ {i}
   /\ UNCHANGED <<issued, written, disk, reliable, retriedAsNew>>

Lose(i) == /\ ~reliable /\ i \in replies /\ replies' = replies \ {i}
           /\ UNCHANGED <<issued, written, known, live, disk, reliable, retriedAsNew>>
Recover == /\ ~reliable /\ reliable' = TRUE
           /\ UNCHANGED <<issued, written, known, live, disk, replies, retriedAsNew>>

SendHead == CommitHead \/ RetryHead
ReceiveHead == \E dup \in BOOLEAN : Receive(known+1, dup)
Next == Input \/ SendHead \/ Recover \/ (\E i \in replies : Lose(i)) \/
        (\E i \in replies, dup \in BOOLEAN : Receive(i, dup))

Spec == Init /\ [][Next]_vars
        /\ WF_vars(Recover) /\ WF_vars(SendHead) /\ WF_vars(ReceiveHead)

ProgressOrder == /\ known \in 0..written /\ written \in 0..issued
                 /\ issued \in 0..Len(Commands) /\ written <= known + 1
                 /\ replies \subseteq 1..written
VisibleOrder == live = Expected(issued)
ExactlyOnce == disk = Expected(written)
SuffixIntact == live = Replay(disk, written+1, issued)
CatchesUp == []<>(known = issued)
=============================================================================
