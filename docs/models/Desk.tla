------------------------------- MODULE Desk ---------------------------------
(* which panes a desk shows. docs/desk.md states the rules.

   stored:  live, open, wide, current. recent is kept in memory.
   derived: Shown, from the stored arrangement and this desk's width.
   left out: the order of panes and their widths. no rule here reads either.
   an open pane needs the short measure whatever its width, and a move or a
   drag on a rule changes no flag. undo of a close is a new Open. a desk not
   yet measured stores nothing, like a phone.

   Bug names one mutation. "none" is the design. *)
EXTENDS Naturals, FiniteSets, Sequences
CONSTANTS Panes,   \* every pane that may exist
          Widths,  \* desk widths to try, in spines. 0 is a phone: it draws no spines.
          Short,   \* the short measure, in spines
          Comp,    \* the least width of a companion, in spines
          Bug
VARIABLES live, open, wide, current, recent, W, act
stored == <<live, open, wide, current, recent>>
vars == <<live, open, wide, current, recent, W, act>>

Phone == W = 0
Without(s, p) == SelectSeq(s, LAMBDA x : x # p)
Front(s, p) == <<p>> \o Without(s, p)
Pos(s, x) == CHOOSE i \in DOMAIN s : s[i] = x
MostRecent(s, S) == CHOOSE x \in S : \A y \in S : Pos(s, x) <= Pos(s, y)

\* an open pane needs the short measure, and its companion's least width if
\* the companion is out. Counted is what the implementation counts.
Need(wd, p) == Short + IF p \in wd THEN Comp ELSE 0
Counted(wd, p) == IF Bug = "a companion is free" THEN Short ELSE Need(wd, p)
RECURSIVE Sum(_, _, _)
Sum(F(_, _), wd, S) == IF S = {} THEN 0
                       ELSE LET x == CHOOSE x \in S : TRUE IN F(wd, x) + Sum(F, wd, S \ {x})
\* a desk w wide has room for the open panes S among lv when their needs and
\* one spine for every other pane fit.
Room(F(_, _), S, lv, wd, w) == Sum(F, wd, S) + (Cardinality(lv) - Cardinality(S)) <= w

\* the current pane, then open panes in order of last use, while there is room.
ShownAt(lv, op, wd, cur, rec, w) ==
    LET s == <<cur>> \o SelectSeq(rec, LAMBDA x : x \in op /\ x # cur)
        First(k) == {s[i] : i \in 1..k}
        ks == {k \in 1..Len(s) : Room(Counted, First(k), lv, wd, w)}
    IN IF w = 0 \/ ks = {} THEN {cur} ELSE First(CHOOSE k \in ks : \A j \in ks : j <= k)
Shown == ShownAt(live, open, wide, current, recent, W)

\* the one rule of the store. an arrangement on a desk acts on what the desk
\* shows: panes a narrower window hid are shelved, then the least recently
\* used yield until there is room. a phone shelves nothing.
Settle(lv, op, wd, cur, rec) ==
    IF Phone /\ Bug # "a phone evicts" THEN op
    ELSE ShownAt(lv, op \ ((open \ Shown) \ {cur}), wd, cur, rec, W)

Init == \E p \in Panes, w \in Widths :
    /\ live = {p} /\ open = {p} /\ wide = {} /\ current = p /\ recent = <<p>>
    /\ W = w /\ act = [kind |-> "init", pane |-> p]

Go(p, lv) ==
    LET rec == Front(recent, p)
        right == Settle(lv, open \cup {p}, wide, p, rec)
        wanted == (Shown \cup {p}) \cap lv
    IN /\ live' = lv /\ recent' = rec /\ current' = p /\ UNCHANGED <<wide, W>>
       /\ act' = [kind |-> "open", pane |-> p]
       /\ IF Bug = "open does not commit" THEN open' = open \cup {p}
          ELSE IF Bug = "any pane yields" /\ ~Phone
            THEN \E keep \in SUBSET wanted :
                    p \in keep /\ Cardinality(keep) = Cardinality(right) /\ open' = keep
          ELSE open' = right
\* making a shown pane current is no arrangement: nothing is stored or moved.
Turn(p) ==
    /\ current' = p /\ recent' = Front(recent, p)
    /\ open' = IF Bug = "a press arranges" THEN Settle(live, open, wide, p, recent') ELSE open
    /\ UNCHANGED <<live, wide, W>>
    /\ act' = [kind |-> "turn", pane |-> p]
Open(p) == p \in live /\ IF p \in Shown THEN Turn(p) ELSE Go(p, live)
New(p) == p \notin live /\ Go(p, live \cup {p})

Shelve(p) ==
    /\ ~Phone /\ p \in Shown
    /\ Bug = "shelve the last open pane" \/ Cardinality(Shown) > 1
    /\ LET rest == Shown \ {p} IN
        /\ current' = IF p # current \/ rest = {} THEN current ELSE MostRecent(recent, rest)
        /\ recent' = Front(recent, current')
        /\ open' = IF rest = {} THEN {} ELSE Settle(live, open \ {p}, wide, current', recent')
    /\ UNCHANGED <<live, wide, W>>
    /\ act' = [kind |-> "shelve", pane |-> p]

Alone(p) ==
    /\ ~Phone /\ p \in live
    /\ current' = p /\ recent' = Front(recent, p)
    /\ open' = Settle(live, {p}, wide, p, recent')
    /\ UNCHANGED <<live, wide, W>>
    /\ act' = [kind |-> "alone", pane |-> p]

\* closing the only open pane opens one other: the desk keeps one open.
\* which one (its neighbour) needs the order, so the model allows any.
Close(p) ==
    /\ p \in live /\ Cardinality(live) > 1
    /\ live' = live \ {p} /\ wide' = wide \ {p} /\ W' = W
    /\ act' = [kind |-> "close", pane |-> p]
    /\ LET rec == Without(recent, p)
           lax == Bug = "close does not commit"
           rest == (IF Phone \/ lax THEN open ELSE Shown) \ {p}
           After(op, cur, r) == IF lax THEN op ELSE Settle(live', op, wide', cur, r)
       IN IF p # current
            THEN current' = current /\ recent' = rec /\ open' = After(open \ {p}, current, rec)
          ELSE IF rest # {} /\ ~Phone
            THEN /\ current' = MostRecent(rec, rest)
                 /\ recent' = Front(rec, current')
                 /\ open' = After(open \ {p}, current', recent')
          ELSE \E q \in live' :
                 /\ current' = q /\ recent' = Front(rec, q)
                 /\ open' = After((open \ {p}) \cup {q}, q, recent')

\* a shown pane's companion comes out or goes in. pressing in the pane made it
\* current. a companion that comes out needs room like any pane.
Companion(p) ==
    /\ p \in Shown
    /\ wide' = IF p \in wide THEN wide \ {p} ELSE wide \cup {p}
    /\ current' = p /\ recent' = Front(recent, p)
    /\ open' = IF Bug = "a companion goes in unstored" /\ p \in wide THEN open
               ELSE Settle(live, open, wide', p, recent')
    /\ UNCHANGED <<live, W>>
    /\ act' = [kind |-> "companion", pane |-> p]

\* the window changes. the desk shows what fits now and stores nothing.
Resize(w) ==
    /\ w # W /\ W' = w
    /\ open' = IF Bug = "resize writes" THEN ShownAt(live, open, wide, current, recent, w) ELSE open
    /\ UNCHANGED <<live, wide, current, recent>>
    /\ act' = [kind |-> "resize", pane |-> current]

\* a reload forgets the order of use. the current pane counts first; the model
\* allows any order after it, which covers the seed (nearness to the current pane).
Reload ==
    /\ \E r \in [1..Cardinality(live) -> live] :
          /\ r[1] = current /\ {r[i] : i \in DOMAIN r} = live /\ r # recent /\ recent' = r
    /\ UNCHANGED <<live, open, wide, current, W>>
    /\ act' = [kind |-> "reload", pane |-> current]

Next == \/ \E p \in Panes : Open(p) \/ New(p) \/ Shelve(p) \/ Alone(p) \/ Close(p) \/ Companion(p)
        \/ \E w \in Widths : Resize(w)
        \/ Reload
Spec == Init /\ [][Next]_vars

TypeOK ==
    /\ live \subseteq Panes /\ live # {} /\ wide \subseteq live /\ W \in Widths
    /\ Len(recent) = Cardinality(live) /\ {recent[i] : i \in DOMAIN recent} = live
    /\ act \in [kind : {"init", "open", "turn", "shelve", "alone", "close", "companion", "resize", "reload"}, pane : Panes]
\* one pane is current, and it is open.
Sound == current \in open /\ open \subseteq live /\ recent[1] = current
\* the desk shows the current pane, only open panes, and no more than it has
\* room for, companions counted.
ShownFits ==
    /\ current \in Shown /\ Shown \subseteq open
    /\ Cardinality(Shown) = 1 \/ Room(Need, Shown, live, wide, W)

Arranged == act'.kind \in {"open", "shelve", "alone", "close", "companion"}
\* after you arrange a desk, what it shows is what is stored.
Committed == [][Arranged /\ ~Phone => open' = Shown']_vars
\* making a shown pane current stores nothing and moves nothing.
TurnMovesNothing == [][act'.kind = "turn" => open' = open /\ Shown' = Shown]_vars
\* a pane comes onto the desk only when you name it, when the window changes,
\* after a reload, or to replace the only open pane when you close it.
NothingOpensByItself ==
    [][\A q \in Shown' \ Shown :
          \/ act'.kind \in {"open", "alone"} /\ act'.pane = q
          \/ act'.kind \in {"resize", "reload"}
          \/ act'.kind = "close" /\ Shown \ {act'.pane} = {}]_vars
\* shelve and close take the named pane from the desk and no other.
OnlyTheNamedLeaves ==
    [][act'.kind \in {"shelve", "close"} => Shown \ Shown' \subseteq {act'.pane}]_vars
\* when a pane or a companion makes others yield, they are the least recently used.
LeastRecentYields ==
    [][act'.kind \in {"open", "companion"} /\ ~Phone =>
          \A gone \in Shown \ Shown' : \A kept \in Shown' :
              Pos(recent', kept) < Pos(recent', gone)]_vars
\* where the desk has room for both, the pane you came from stays beside the one you open.
Beside ==
    [][act'.kind = "open" /\ ~Phone /\ Room(Need, {act'.pane, current}, live', wide', W)
          => current \in Shown']_vars
\* a window change stores nothing, so changing it back restores the desk.
\* a reload changes only the remembered order of use.
RoundTrip == [][/\ act'.kind = "resize" => UNCHANGED stored
                /\ act'.kind = "reload" => UNCHANGED <<live, open, wide, current>>]_vars
\* a phone shelves nothing: what you do there leaves the desk's panes open.
PhoneKeepsTheDesk ==
    [][Phone /\ act'.kind \in {"open", "companion"} => open \subseteq open']_vars
=============================================================================
