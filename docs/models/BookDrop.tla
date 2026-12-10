------------------------------ MODULE BookDrop ------------------------------
(* the book drop: docs/book-drop.md. one record per click, each its own machine,
   over a network that may deliver any request ever sent again, at any later time.

   every click here names the same url, so the clicks contend for one item.
   a write, once sent, stays deliverable for ever: that is loss, delay,
   duplication and reordering at once. an answer is usable by the device only
   while the record still waits for it, so an answer nobody waits for is not
   kept. a lookup in flight may be answered with any state the world has had
   since it was sent (views).

   a conflict on this wire is not a verdict: nexus answers one when the write
   is dead (the item exists, the removal revision moved) and, up to MaxBusy
   times, for no cause at all. the device earns a verdict with two questions,
   each a fresh request sent after the conflict. did the world move under the
   write: the lookup, asked again, shows an item or another revision (the
   comparison is drawn at nexus here; the request carries the write's
   revision). did the write land: a read of its attempt, or the deletion of
   its upload session. moved and not landed is dead. the first lookup's
   answers are no evidence: one of them may be older than the write (tlc's
   first trace against this).

   abstractions. the pdf fetch (Bound) and the article read touch only the
   browser and are folded into Click. an upload's put and its generation are
   folded into create and confirm. an existing item without a readable copy,
   the retain write, sign-in, offline and backoff are gates on sending and
   change no transition. removal's acquisition guard always matches: the
   device reads it in the same effect. doubt is one effect's memory; an effect
   interrupted is an effect run again. a refusal that nothing explains is
   waited out here; the device's bound on waiting is a stated trade-off.
   created is a stored fact of the write, so a replay answers as the first
   answer did: ok carries it.

   OnDevice and Admits hold in the design by construction: nothing clears a
   record and nothing guards a click. they are here so that today's design,
   as the last two mutations, fails them. OneItem is nexus's own guard.

   mutations, each breaking the property named:
     Fence      = FALSE  nexus ignores the removal revision          -> LeavesNothing
     WriteAhead = FALSE  the write leaves before Asked is stored     -> LeavesNothing
     Resolve    = FALSE  undo forgets an unanswered write            -> LeavesNothing
     LetLand    = FALSE  undo deletes an upload session instead      -> LeavesNothing
     Ask        = FALSE  a bare conflict is believed                 -> DeadStaysDead
     Leave      = TRUE   an item leaves the reader's sight unremoved -> DeadStaysDead
     Durable    = FALSE  records live in memory, as before           -> OnDevice
     SingleSlot = TRUE   one operation at a time, as before          -> Admits   *)
EXTENDS Naturals, FiniteSets

CONSTANTS Clicks, Captures, Lone, MaxLaps, MaxBusy,
          Fence, WriteAhead, Resolve, LetLand, Ask, Leave, Durable, SingleSlot

ASSUME Captures \subseteq Clicks /\ Lone \in Clicks /\ MaxLaps \in Nat /\ MaxBusy \in Nat
ASSUME {Fence, WriteAhead, Resolve, LetLand, Ask, Leave, Durable, SingleSlot} \subseteq BOOLEAN

VARIABLES stage, lap, seen, mine, pressed, acked,  \* the device: indexeddb
          doubt,                                   \* the device: one effect's memory
          views, reqs, resps,                      \* the network
          media, fence, sess, att, busy,           \* nexus
          judged, woke                             \* history: writes judged dead; one of them made an item

dev  == <<stage, lap, seen, mine, pressed, acked, doubt>>
net  == <<views, reqs, resps>>
srv  == <<media, fence, sess, att, busy>>
hist == <<judged, woke>>
vars == <<dev, net, srv, hist>>

Ids      == Clicks \X (0..MaxLaps)          \* a send id: minted once per lap
Id(c)    == <<c, lap[c]>>
Settled  == {"Kept", "Undone", "Refused"}
Waiting  == {"Asked", "Loose", "Retracting"} \* the stages that read a write's answers
Stages   == {"None", "Held", "Removing"} \cup Waiting \cup Settled
MaxFence == Cardinality(Ids)
Msg(t, i, f, b) == [t |-> t, id |-> i, fence |-> f, flag |-> b]
Requests == {Msg(t, i, f, FALSE) :
               t \in {"relook", "post", "create", "confirm", "probe", "drop", "remove"},
               i \in Ids, f \in 0..MaxFence}

Init ==
  /\ stage = [c \in Clicks |-> "None"] /\ lap = [c \in Clicks |-> 0]
  /\ seen = [c \in Clicks |-> 0] /\ mine = [c \in Clicks |-> FALSE]
  /\ pressed = [c \in Clicks |-> FALSE] /\ acked = [c \in Clicks |-> FALSE]
  /\ doubt = [c \in Clicks |-> FALSE]
  /\ views = [c \in Clicks |-> {}] /\ reqs = {} /\ resps = {}
  /\ media = {} /\ fence = 0 /\ busy = 0
  /\ sess = [i \in Ids |-> "none"] /\ att = [i \in Ids |-> FALSE]
  /\ judged = {} /\ woke = FALSE

Send(m)   == reqs' = reqs \cup m
Wanted(m) == LET c == m.id[1] IN            \* the record still waits for this answer
               /\ lap[c] = m.id[2]
               /\ stage[c] \in (IF m.t = "removed" THEN {"Removing"} ELSE Waiting)
Answer(m) == resps' = IF Wanted(m) THEN resps \cup {m} ELSE resps
Drop(c)   == resps' = {r \in resps : r.id # Id(c)}   \* the record stops waiting

---------------------------------------------------------------------------
(* the device *)

Click(c) ==
  /\ stage[c] = "None"
  /\ SingleSlot => \A d \in Clicks \ {c} : stage[d] \in {"None"} \cup Settled
  /\ stage' = [stage EXCEPT ![c] = "Held"] /\ acked' = [acked EXCEPT ![c] = TRUE]
  /\ UNCHANGED <<lap, seen, mine, pressed, doubt, net, srv, hist>>

Look(c) ==                                  \* the lookup leaves; from now any state of the world may answer it
  /\ stage[c] = "Held" /\ views[c] = {}
  /\ views' = [views EXCEPT ![c] = {<<fence, media # {}>>}]
  /\ UNCHANGED <<dev, reqs, resps, srv, hist>>

Looked(c) ==
  /\ stage[c] = "Held"
  /\ \E w \in views[c] :
       IF w[2]
         THEN stage' = [stage EXCEPT ![c] = "Kept"] /\ mine' = [mine EXCEPT ![c] = FALSE]
              /\ UNCHANGED seen
         ELSE stage' = [stage EXCEPT ![c] = IF WriteAhead THEN "Asked" ELSE "Loose"]
              /\ seen' = [seen EXCEPT ![c] = w[1]] /\ UNCHANGED mine
  /\ views' = [views EXCEPT ![c] = {}]
  /\ UNCHANGED <<lap, pressed, acked, doubt, reqs, resps, srv, hist>>

Writes(c) ==
  IF c \in Captures
    THEN {Msg("create", Id(c), 0, FALSE)} \cup
         (IF Msg("created", Id(c), 0, FALSE) \in resps
            THEN {Msg("confirm", Id(c), seen[c], FALSE)} ELSE {})
    ELSE {Msg("post", Id(c), seen[c], FALSE)}

Deliver(c) ==                               \* the one effect of Asked and of Retracting
  /\ stage[c] \in Waiting
  /\ Send(IF stage[c] = "Retracting" /\ c \in Captures /\ ~LetLand
            THEN {Msg("drop", Id(c), 0, FALSE)} ELSE Writes(c))
  /\ UNCHANGED <<dev, views, resps, srv, hist>>

Dead(c) ==                                  \* the verdict: this lap's write did not land and never will
  /\ judged' = judged \cup {Id(c)} /\ woke' = (woke \/ Id(c) \in media)
  /\ doubt' = [doubt EXCEPT ![c] = FALSE] /\ Drop(c)
  /\ IF stage[c] = "Retracting" THEN stage' = [stage EXCEPT ![c] = "Undone"] /\ UNCHANGED lap
     ELSE IF lap[c] = MaxLaps THEN stage' = [stage EXCEPT ![c] = "Refused"] /\ UNCHANGED lap
     ELSE stage' = [stage EXCEPT ![c] = "Held"] /\ lap' = [lap EXCEPT ![c] = @ + 1]

Got(c) ==
  /\ stage[c] \in {"Asked", "Loose"}
  /\ \E r \in resps :
       /\ r.id = Id(c)
       /\ \/ /\ r.t = "ok"
             /\ stage' = [stage EXCEPT ![c] = "Kept"] /\ mine' = [mine EXCEPT ![c] = r.flag]
             /\ doubt' = [doubt EXCEPT ![c] = FALSE] /\ Drop(c) /\ UNCHANGED <<lap, hist>>
          \/ /\ r.t = "conflict" /\ ~Ask
             /\ Dead(c) /\ UNCHANGED mine
  /\ UNCHANGED <<seen, pressed, acked, views, reqs, srv>>

Again(c) ==                                 \* a conflict arrived: ask the lookup again, afresh
  /\ Ask /\ stage[c] \in {"Asked", "Retracting"}
  /\ Msg("conflict", Id(c), 0, FALSE) \in resps
  /\ Send({Msg("relook", Id(c), seen[c], FALSE)})
  /\ UNCHANGED <<dev, views, resps, srv, hist>>

Moved(c) ==                                 \* question one: did the world move under the write?
  /\ ~doubt[c] /\ stage[c] \in {"Asked", "Retracting"}
  /\ Msg("moved", Id(c), 0, FALSE) \in resps
  /\ doubt' = [doubt EXCEPT ![c] = TRUE]
  /\ UNCHANGED <<stage, lap, seen, mine, pressed, acked, net, srv, hist>>

Probe(c) ==                                 \* question two: did it land?
  /\ doubt[c] /\ stage[c] \in {"Asked", "Retracting"}
  /\ Send({Msg(IF c \in Captures THEN "drop" ELSE "probe", Id(c), 0, FALSE)})
  /\ UNCHANGED <<dev, views, resps, srv, hist>>

Judge(c) ==                                 \* moved, and not landed
  /\ doubt[c] /\ stage[c] \in {"Asked", "Retracting"}
  /\ \E r \in resps : r.id = Id(c) /\ r.t \in {"absent", "dropped"}
  /\ Dead(c)
  /\ UNCHANGED <<seen, mine, pressed, acked, views, reqs, srv>>

Undo(c) ==                                  \* the press; offered once
  /\ ~pressed[c]
  /\ \/ /\ stage[c] \in {"Held", "Loose"}
        /\ stage' = [stage EXCEPT ![c] = "Undone"] /\ Drop(c)
     \/ /\ stage[c] = "Asked"
        /\ IF Resolve THEN stage' = [stage EXCEPT ![c] = "Retracting"] /\ UNCHANGED resps
                      ELSE stage' = [stage EXCEPT ![c] = "Undone"] /\ Drop(c)
     \/ /\ stage[c] = "Kept" /\ mine[c]
        /\ stage' = [stage EXCEPT ![c] = "Removing"] /\ UNCHANGED resps
  /\ pressed' = [pressed EXCEPT ![c] = TRUE] /\ views' = [views EXCEPT ![c] = {}]
  /\ UNCHANGED <<lap, seen, mine, acked, doubt, reqs, srv, hist>>

Retracted(c) ==                             \* let it land, then take it out
  /\ stage[c] = "Retracting"
  /\ \E r \in resps :
       /\ r.id = Id(c)
       /\ \/ /\ r.t = "ok"
             /\ stage' = [stage EXCEPT ![c] = IF r.flag THEN "Removing" ELSE "Undone"]
             /\ doubt' = [doubt EXCEPT ![c] = FALSE] /\ Drop(c) /\ UNCHANGED <<lap, hist>>
          \/ /\ r.t = "conflict" /\ ~Ask /\ Dead(c)
          \/ /\ r.t = "dropped" /\ ~LetLand
             /\ stage' = [stage EXCEPT ![c] = "Undone"] /\ Drop(c) /\ UNCHANGED <<lap, doubt, hist>>
  /\ UNCHANGED <<seen, mine, pressed, acked, views, reqs, srv>>

Remove(c) ==
  /\ stage[c] = "Removing"
  /\ Send({Msg("remove", Id(c), 0, FALSE)})
  /\ UNCHANGED <<dev, views, resps, srv, hist>>

Removed(c) ==
  /\ stage[c] = "Removing" /\ Msg("removed", Id(c), 0, FALSE) \in resps
  /\ stage' = [stage EXCEPT ![c] = "Undone"] /\ Drop(c)
  /\ UNCHANGED <<lap, seen, mine, pressed, acked, doubt, views, reqs, srv, hist>>

Crash ==                                    \* the browser dies; indexeddb does not
  /\ ~Durable
  /\ stage' = [c \in Clicks |-> IF stage[c] \in Settled THEN stage[c] ELSE "None"]
  /\ views' = [c \in Clicks |-> {}] /\ resps' = {}
  /\ UNCHANGED <<lap, seen, mine, pressed, acked, doubt, reqs, srv, hist>>

---------------------------------------------------------------------------
(* nexus: one transaction per delivery *)

Stale(r) == Fence /\ r.fence # fence
Make(i)  == media' = media \cup {i} /\ woke' = (woke \/ i \in judged) /\ UNCHANGED judged
Ok(i)    == Msg("ok", i, 0, TRUE)
No(i)    == Msg("conflict", i, 0, FALSE)
Watch    == views' = [c \in Clicks |->       \* a lookup in flight may see the world as it now is
                        IF views[c] = {} THEN {} ELSE views[c] \cup {<<fence', media' # {}>>}]

Serve(r) ==
  /\ r \in reqs
  /\ \/ /\ r.t = "relook"                   \* the lookup again, compared with the write's baseline
        /\ IF media # {} \/ fence # r.fence
             THEN Answer(Msg("moved", r.id, 0, FALSE)) ELSE UNCHANGED resps
        /\ UNCHANGED <<srv, hist>>
     \/ /\ r.t = "post"
        /\ IF att[r.id] THEN Answer(Ok(r.id)) /\ UNCHANGED <<srv, hist>>
           ELSE IF media # {} \/ Stale(r) THEN Answer(No(r.id)) /\ UNCHANGED <<srv, hist>>
           ELSE /\ Make(r.id) /\ att' = [att EXCEPT ![r.id] = TRUE]
                /\ Answer(Ok(r.id)) /\ UNCHANGED <<fence, sess, busy>>
     \/ /\ r.t = "create"                   \* checks the target, not the revision
        /\ IF sess[r.id] = "pub" THEN Answer(Ok(r.id)) /\ UNCHANGED <<srv, hist>>
           ELSE IF media # {} THEN Answer(No(r.id)) /\ UNCHANGED <<srv, hist>>
           ELSE /\ sess' = [sess EXCEPT ![r.id] = "open"]
                /\ Answer(Msg("created", r.id, 0, FALSE)) /\ UNCHANGED <<media, fence, att, busy, hist>>
     \/ /\ r.t = "confirm"
        /\ IF sess[r.id] = "pub" THEN Answer(Ok(r.id)) /\ UNCHANGED <<srv, hist>>
           ELSE IF sess[r.id] = "none" \/ media # {} \/ Stale(r)
             THEN Answer(No(r.id)) /\ UNCHANGED <<srv, hist>>
           ELSE /\ Make(r.id) /\ sess' = [sess EXCEPT ![r.id] = "pub"]
                /\ Answer(Ok(r.id)) /\ UNCHANGED <<fence, att, busy>>
     \/ /\ busy < MaxBusy /\ r.t \in {"post", "create", "confirm"}   \* refused for no cause
        /\ busy' = busy + 1 /\ Answer(No(r.id)) /\ UNCHANGED <<media, fence, sess, att, hist>>
     \/ /\ r.t = "probe"                    \* read an attempt by its id
        /\ Answer(IF att[r.id] THEN Ok(r.id) ELSE Msg("absent", r.id, 0, FALSE))
        /\ UNCHANGED <<srv, hist>>
     \/ /\ r.t = "drop"                     \* delete an unpublished session; no fence moves
        /\ IF sess[r.id] = "pub" THEN Answer(Ok(r.id)) /\ UNCHANGED <<srv, hist>>
           ELSE /\ sess' = [sess EXCEPT ![r.id] = "none"]
                /\ Answer(Msg("dropped", r.id, 0, FALSE)) /\ UNCHANGED <<media, fence, att, busy, hist>>
     \/ /\ r.t = "remove"                   \* absent is done; a removal advances the fence
        /\ IF r.id \in media
             THEN /\ media' = media \ {r.id} /\ fence' = fence + 1
                  /\ sess' = [sess EXCEPT ![r.id] = "none"] /\ att' = [att EXCEPT ![r.id] = FALSE]
                  /\ UNCHANGED busy
             ELSE UNCHANGED srv
        /\ Answer(Msg("removed", r.id, 0, FALSE)) /\ UNCHANGED hist
  /\ Watch
  /\ UNCHANGED <<dev, reqs>>

Vanish ==                                   \* a shared library left: the item goes, the fence stays
  /\ Leave /\ media # {} /\ media' = {}
  /\ UNCHANGED <<dev, reqs, resps, fence, sess, att, busy, hist>>
  /\ Watch

---------------------------------------------------------------------------

Step(c) == \/ Look(c) \/ Looked(c) \/ Deliver(c) \/ Got(c) \/ Again(c) \/ Moved(c) \/ Probe(c) \/ Judge(c)
           \/ Retracted(c) \/ Remove(c) \/ Removed(c)
Next    == \/ \E c \in Clicks : Click(c) \/ Step(c) \/ Undo(c)
           \/ \E r \in reqs : Serve(r)
           \/ Crash \/ Vanish

Network  == \A r \in Requests : WF_vars(Serve(r))
Spec     == Init /\ [][Next]_vars /\ Network /\ \A c \in Clicks : WF_vars(Step(c))
SoloSpec == Init /\ [][Next]_vars /\ Network /\ WF_vars(Step(Lone))   \* every other record may stall for ever

Bounded == fence <= MaxFence                \* a state constraint for the mutation runs

TypeOK ==
  /\ stage \in [Clicks -> Stages] /\ lap \in [Clicks -> 0..MaxLaps]
  /\ seen \in [Clicks -> Nat] /\ mine \in [Clicks -> BOOLEAN]
  /\ pressed \in [Clicks -> BOOLEAN] /\ acked \in [Clicks -> BOOLEAN]
  /\ doubt \in [Clicks -> BOOLEAN]
  /\ \A c \in Clicks : views[c] \subseteq Nat \X BOOLEAN
  /\ media \subseteq Ids /\ fence \in Nat /\ busy \in 0..MaxBusy
  /\ sess \in [Ids -> {"none", "open", "pub"}] /\ att \in [Ids -> BOOLEAN]
  /\ judged \subseteq Ids /\ woke \in BOOLEAN

(* a click is never refused because of another record *)
Admits == \A c \in Clicks : stage[c] = "None" => ENABLED Click(c)

(* what the slip called added is still on the device *)
OnDevice == \A c \in Clicks : acked[c] => stage[c] # "None"

(* nexus never holds two items for the url: its own guard, restated *)
OneItem == Cardinality(media) <= 1

(* an undone or refused click has no item in nexus, now or at any later delivery *)
LeavesNothing == \A c \in Clicks : stage[c] \in {"Undone", "Refused"} => \A i \in media : i[1] # c

(* a write the device judged dead had made no item and never makes one *)
DeadStaysDead == ~woke

(* every click that was taken comes to rest *)
Settles == \A c \in Clicks : [](acked[c] => <>[](stage[c] \in Settled))

(* and does so with every other record stalled *)
SoloSettles == [](acked[Lone] => <>[](stage[Lone] \in Settled))
=============================================================================
