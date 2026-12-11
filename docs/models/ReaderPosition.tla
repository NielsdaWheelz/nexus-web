--------------------------- MODULE ReaderPosition ---------------------------
\* one reader in one pane, one publication, one other device. who may move it, and what survives.
\* spec: docs/reader-position.md. pixel offsets, paint, two panes on one work and a visit change inside one mount are not modelled.
\* layout while a claim settles is not modelled: rule 11's settling clause is unchecked.
\* a layout change holds a place and every movement retires it. with AnchorFresh holding, ApplyLayout never moves the place, so a
\* model whose ApplyLayout re-reads the place is this one without the check. having no pixels, the model cannot tell a held place
\* that is dropped from one that follows the port. journey 4 fails a held place that stays behind; nothing yet fails one that
\* is dropped (docs/issues/reader-layout-change-fights-a-fling.md).
EXTENDS Naturals
CONSTANTS Places, Acts,
          Resettle,        \* a restored session offers its address target as a fresh link (store.tsx:218-225 today)
          ExcursionWrites, \* movement during an excursion writes the saved place
          LateRestore,     \* input does not stop an automatic claim
          StickyOrigin,    \* return keeps its origin
          SaveOverHandoff, \* a held place from elsewhere does not block saving
          ForgetOrigin,    \* a restored excursion keeps its place and loses its way back
          StaleClaim,      \* a new unresolved press leaves the old link's claim standing
          LateLink,        \* the user's movement does not retire a link still resolving
          CoastKeepsAnchor,\* a fling's coast leaves a pending layout change's place standing (scrollport.ts:166 at 6ce325a19)
          DriftKeepsAnchor \* a proxy for the base's undo of a focus after landing: the base holds the restore's target from
                           \* landing (navigator.ts:218 at 6ce325a19) and re-applies it at any later layout change; here only a
                           \* change raised before the drift holds it
None == 99
Start == 0
Spot == Places \cup {None}
Visit == [live : BOOLEAN, place : Places, mode : {"reading","exploring"}, origin : Spot]
NoVisit == [live |-> FALSE, place |-> Start, mode |-> "reading", origin |-> None]

VARIABLES mode,    \* unbound | settling | reading | exploring
          claim,   \* none | link | visit | saved | start: what settling is placing
          stood,   \* settling began from a reader already standing somewhere, kept in `visit`
          place,   \* where the reader is
          origin,  \* the way back from an excursion
          cursor,  \* the saved place, as this device knows it
          link,    \* the pane entry's target; act 0 is none. fresh: activated and not yet used. ready: resolved
          visit,   \* the pane entry's visit: in memory, so it outlives an unmount and not a reload
          owned,   \* the reader has moved since bind
          away,    \* hidden
          handoff, \* a newer place from elsewhere, held for the reader to rule on
          next,
          layoutAnchor, \* the place a pending layout change will re-apply; None: no layout change pending
          since, moves, mark, left, held, bad   \* history, for the invariants only
vars == <<mode, claim, stood, place, origin, cursor, link, visit, owned, away, handoff, next, since, moves, mark, left, held, bad, layoutAnchor>>

Auto == IF visit.live THEN "visit" ELSE IF cursor # None THEN "saved" ELSE "start"
Best == IF link.fresh /\ link.ready THEN "link" ELSE Auto
\* the way back from a link: an excursion keeps the one it has; a reading reader leaves from its saved place
Prior == IF visit.live /\ visit.mode = "exploring" THEN visit.origin ELSE cursor
Seen(p, m, o) == [live |-> TRUE, place |-> p, mode |-> m, origin |-> o]
Saves == handoff = None \/ SaveOverHandoff
\* the user moved the reader: a link still resolving is no longer wanted
Spent == IF LateLink THEN link ELSE [link EXCEPT !.fresh = FALSE]

Init == /\ mode = "unbound" /\ claim = "none" /\ stood = FALSE /\ place = Start /\ origin = None
        /\ cursor \in Spot /\ link = [act |-> 0, to |-> Start, fresh |-> FALSE, ready |-> FALSE] /\ visit = NoVisit
        /\ owned = FALSE /\ away = FALSE /\ handoff = None /\ next = 1
        /\ layoutAnchor = None /\ since = 1 /\ moves = [a \in Acts |-> 0] /\ mark = None /\ left = NoVisit /\ held = None /\ bad = FALSE

\* the document is ready to place. a link still resolving does not hold the reader back.
Bind == /\ mode = "unbound" /\ mode' = "settling" /\ claim' = Best /\ stood' = FALSE
        /\ UNCHANGED <<place, origin, cursor, link, visit, owned, away, handoff, next, since, moves, mark, left, held, bad, layoutAnchor>>

\* the positioner lands the claim. the only automatic writer of place.
Settle == /\ mode = "settling"
          /\ LET to == CASE claim = "link" -> link.to [] claim = "visit" -> visit.place
                         [] claim = "saved" -> cursor [] OTHER -> Start
                 m  == IF claim = "link" \/ (claim = "visit" /\ visit.mode = "exploring") THEN "exploring" ELSE "reading"
                 o  == CASE claim = "link" -> Prior
                         [] claim = "visit" -> (IF ForgetOrigin THEN None ELSE visit.origin) [] OTHER -> None
             IN /\ place' = to /\ mode' = m /\ origin' = o /\ visit' = Seen(to, m, o)
                /\ moves' = IF claim = "link" THEN [moves EXCEPT ![link.act] = @ + 1] ELSE moves
                /\ link' = IF claim = "link" THEN [link EXCEPT !.fresh = FALSE] ELSE link
                /\ mark' = IF m = "exploring" THEN cursor ELSE mark
                /\ left' = IF claim = "link" THEN NoVisit ELSE left
                /\ bad' = (bad \/ (owned /\ ~away /\ claim # "link") \/ (claim = "link" /\ link.act < since))
          /\ claim' = "none" /\ stood' = FALSE /\ layoutAnchor' = None
          /\ UNCHANGED <<cursor, owned, away, handoff, next, since, held>>

\* a link's claim is withdrawn: the reader stands where it stood, or the next claim is placed
Withdraw == IF stood THEN /\ mode' = visit.mode /\ origin' = visit.origin /\ claim' = "none" /\ stood' = FALSE
                     ELSE /\ claim' = Auto /\ UNCHANGED <<mode, origin, stood>>

\* the positioner cannot find the claim's target
Miss == /\ mode = "settling" /\ claim # "start"
        /\ IF claim = "link"
           THEN /\ Withdraw /\ link' = [link EXCEPT !.fresh = FALSE] /\ UNCHANGED <<visit, left>>
           ELSE /\ visit' = NoVisit /\ left' = NoVisit
                /\ claim' = IF claim = "visit" /\ cursor # None THEN "saved" ELSE "start"
                /\ UNCHANGED <<mode, origin, stood, link>>
        /\ UNCHANGED <<place, cursor, owned, away, handoff, next, since, moves, mark, held, bad, layoutAnchor>>

\* wheel, touch, key, scrollbar, a page turn, a cursor step. an interrupted claim is an excursion from the place it sought.
\* Moved: what the user's movement writes. Input and Coast differ only in what a pending layout change holds after it.
Moved(p) == /\ mode # "unbound" /\ ~away /\ owned' = TRUE /\ place' = p /\ left' = NoVisit /\ since' = next /\ link' = Spent
            /\ IF mode = "settling" /\ ~LateRestore
               THEN LET o == CASE claim = "link" -> Prior [] claim = "saved" -> cursor
                               [] claim = "visit" -> (IF visit.mode = "exploring" THEN visit.origin ELSE visit.place)
                               [] OTHER -> None
                        m == IF o = None THEN "reading" ELSE "exploring"
                    IN /\ mode' = m /\ origin' = o /\ claim' = "none" /\ stood' = FALSE /\ visit' = Seen(p, m, o)
                       /\ cursor' = IF m = "reading" /\ Saves THEN p ELSE cursor
                       /\ mark' = IF m = "exploring" THEN cursor ELSE mark
               ELSE /\ UNCHANGED <<mode, origin, claim, stood, mark>>
                    /\ cursor' = IF (mode = "reading" /\ Saves) \/ (mode = "exploring" /\ ExcursionWrites) THEN p ELSE cursor
                    /\ visit' = IF mode = "settling" THEN visit ELSE Seen(p, mode, origin)
            /\ UNCHANGED <<away, handoff, next, moves, held, bad>>
Input(p) == Moved(p) /\ layoutAnchor' = None
\* the movement a gesture started: a fling's momentum, a scroll the browser delivers late. it is input.
Coast(p) == /\ owned /\ mode \in {"reading","exploring"} /\ Moved(p)
            /\ layoutAnchor' = IF CoastKeepsAnchor THEN layoutAnchor ELSE None
\* a movement nobody commanded: a focus, the browser's own find, scroll anchoring. the owner follows it and saves nothing.
Drift(p) == /\ mode \in {"reading","exploring"} /\ ~away
            /\ place' = p /\ visit' = Seen(p, mode, origin) /\ left' = NoVisit
            /\ layoutAnchor' = IF DriftKeepsAnchor THEN layoutAnchor ELSE None
            /\ UNCHANGED <<mode, claim, stood, origin, cursor, link, owned, away, handoff, next, since, moves, mark, held, bad>>

\* a jump inside the reader: contents, find, a footnote, a mark, the map
Jump(t) == /\ mode \in {"reading","exploring"} /\ ~away
           /\ place' = t /\ mode' = "exploring" /\ owned' = TRUE /\ left' = NoVisit /\ since' = next /\ link' = Spent
           /\ origin' = IF mode = "exploring" THEN origin ELSE place
           /\ mark' = IF mode = "exploring" THEN mark ELSE cursor
           /\ visit' = Seen(t, "exploring", origin') /\ layoutAnchor' = None
           /\ UNCHANGED <<claim, stood, cursor, away, handoff, next, moves, held, bad>>
Return == /\ mode = "exploring" /\ origin # None /\ ~away
          /\ place' = origin /\ mode' = "reading" /\ owned' = TRUE /\ left' = NoVisit /\ since' = next /\ link' = Spent
          /\ origin' = IF StickyOrigin THEN origin ELSE None
          /\ visit' = Seen(origin, "reading", origin') /\ layoutAnchor' = None
          /\ UNCHANGED <<claim, stood, cursor, away, handoff, next, moves, mark, held, bad>>
\* continue, read from here
Adopt == /\ mode = "exploring" /\ ~away
         /\ mode' = "reading" /\ origin' = None /\ owned' = TRUE /\ left' = NoVisit
         /\ cursor' = IF Saves THEN place ELSE cursor
         /\ visit' = Seen(place, "reading", None)
         /\ UNCHANGED <<claim, stood, place, link, away, handoff, next, since, moves, mark, held, bad, layoutAnchor>>

\* an activation: a press in the app, an explicit open, an address opened afresh. it replaces any link before it.
Press(t, r) == /\ next \in Acts /\ ~away
               /\ link' = [act |-> next, to |-> t, fresh |-> TRUE, ready |-> r] /\ next' = next + 1
               /\ CASE mode = "unbound" -> UNCHANGED <<mode, claim, origin, stood>>
                    [] mode = "settling" /\ r -> claim' = "link" /\ UNCHANGED <<mode, origin, stood>>
                    [] mode = "settling" /\ ~r /\ claim = "link" /\ ~StaleClaim -> Withdraw
                    [] mode = "settling" /\ ~r /\ (claim # "link" \/ StaleClaim) -> UNCHANGED <<mode, claim, origin, stood>>
                    [] mode \in {"reading","exploring"} /\ r -> mode' = "settling" /\ claim' = "link" /\ origin' = None /\ stood' = TRUE
                    [] OTHER -> UNCHANGED <<mode, claim, origin, stood>>
               /\ UNCHANGED <<place, cursor, visit, owned, away, handoff, since, moves, mark, left, held, bad, layoutAnchor>>
Resolve == /\ link.fresh /\ ~link.ready /\ link' = [link EXCEPT !.ready = TRUE]
           /\ CASE mode = "unbound" -> UNCHANGED <<mode, claim, origin, stood>>
                [] mode = "settling" -> claim' = "link" /\ UNCHANGED <<mode, origin, stood>>
                [] OTHER -> mode' = "settling" /\ claim' = "link" /\ origin' = None /\ stood' = TRUE
           /\ UNCHANGED <<place, cursor, visit, owned, away, handoff, next, since, moves, mark, left, held, bad, layoutAnchor>>
Fail == /\ link.fresh /\ ~link.ready /\ link' = [link EXCEPT !.fresh = FALSE]
        /\ UNCHANGED <<mode, claim, stood, place, origin, cursor, visit, owned, away, handoff, next, since, moves, mark, left, held, bad, layoutAnchor>>

\* unmount keeps the visit. reload and reopening the app keep only the saved place, and read its newest value.
Leave(reload) == /\ mode # "unbound"
                 /\ mode' = "unbound" /\ claim' = "none" /\ stood' = FALSE /\ place' = Start /\ origin' = None
                 /\ owned' = FALSE /\ away' = FALSE /\ layoutAnchor' = None
                 /\ visit' = IF reload THEN NoVisit ELSE visit
                 /\ cursor' = IF reload /\ handoff # None THEN handoff ELSE cursor
                 /\ handoff' = IF reload THEN None ELSE handoff
                 /\ held' = IF reload THEN None ELSE held
                 /\ link' = IF reload THEN [link EXCEPT !.fresh = (Resettle /\ link.act # 0), !.ready = (link.act # 0)] ELSE link
                 /\ left' = CASE reload -> Seen(IF cursor' = None THEN Start ELSE cursor', "reading", None)
                              [] mode \in {"reading","exploring"} -> Seen(place, mode, origin) [] OTHER -> left
                 /\ UNCHANGED <<next, since, moves, mark, bad>>

Hide == /\ mode # "unbound" /\ ~away /\ away' = TRUE
        /\ cursor' = IF mode = "reading" /\ owned /\ Saves THEN place ELSE cursor
        /\ UNCHANGED <<mode, claim, stood, place, origin, link, visit, owned, handoff, next, since, moves, mark, left, held, bad, layoutAnchor>>
Show == /\ away /\ away' = FALSE
        /\ UNCHANGED <<mode, claim, stood, place, origin, cursor, link, visit, owned, handoff, next, since, moves, mark, left, held, bad, layoutAnchor>>

\* a newer place arrives from elsewhere. an unmounted reader learns of it at its next bind, by the revision its visit saw.
Elsewhere(p) ==
    /\ p # cursor /\ p # handoff
    /\ CASE handoff # None ->                                    \* a newer one replaces the place already held
              handoff' = p /\ UNCHANGED <<place, cursor, visit, left, held, layoutAnchor>>
         [] handoff = None /\ mode = "reading" /\ away ->        \* hidden and reading: followed
              place' = p /\ cursor' = p /\ visit' = Seen(p, "reading", None) /\ left' = NoVisit /\ layoutAnchor' = None /\ UNCHANGED <<handoff, held>>
         [] handoff = None /\ mode = "unbound" /\ ~(visit.live /\ visit.mode = "exploring") ->   \* unmounted and reading: the visit yields
              cursor' = p /\ visit' = NoVisit /\ left' = NoVisit /\ UNCHANGED <<place, handoff, held, layoutAnchor>>
         [] OTHER ->                                             \* shown, settling, or on an excursion: held
              handoff' = p /\ held' = cursor /\ UNCHANGED <<place, cursor, visit, left, layoutAnchor>>
    /\ UNCHANGED <<mode, claim, stood, origin, link, owned, away, next, since, moves, mark, bad>>
GoThere == /\ handoff # None /\ mode \in {"reading","exploring"} /\ ~away
           /\ place' = handoff /\ cursor' = handoff /\ mode' = "reading" /\ origin' = None /\ owned' = TRUE
           /\ handoff' = None /\ held' = None /\ left' = NoVisit /\ visit' = Seen(handoff, "reading", None)
           /\ since' = next /\ link' = Spent /\ layoutAnchor' = None
           /\ UNCHANGED <<claim, stood, away, next, moves, mark, bad>>
\* the user's ruling, not an excursion's movement: reading keeps this place; an excursion keeps its way back
StayHere == /\ handoff # None /\ mode \in {"reading","exploring"} /\ ~away
            /\ cursor' = IF mode = "exploring" /\ origin # None THEN origin ELSE place
            /\ mark' = IF mode = "exploring" THEN cursor' ELSE mark
            /\ handoff' = None /\ held' = None
            /\ UNCHANGED <<mode, claim, stood, place, origin, link, visit, owned, away, next, since, moves, left, bad, layoutAnchor>>

\* a layout change: a resize, a zoom, a step, a late image or face, an occlusion change, a reorder, a rebuilt surface.
\* raised, it holds the place it will re-apply; applied, it puts that place back. it never claims.
QueueLayout == /\ layoutAnchor = None /\ mode \in {"reading","exploring"}
               /\ layoutAnchor' = place
               /\ UNCHANGED <<mode, claim, stood, place, origin, cursor, link, visit, owned, away, handoff, next, since, moves, mark, left, held, bad>>
ApplyLayout == /\ layoutAnchor # None /\ mode \in {"reading","exploring"}
               /\ place' = layoutAnchor
               /\ bad' = (bad \/ (owned /\ ~away /\ place' # place))
               /\ layoutAnchor' = None
               /\ UNCHANGED <<mode, claim, stood, origin, cursor, link, visit, owned, away, handoff, next, since, moves, mark, left, held>>

Next == QueueLayout \/ ApplyLayout \/ Bind \/ Settle \/ Miss \/ Return \/ Adopt \/ Hide \/ Show \/ Resolve \/ Fail
        \/ GoThere \/ StayHere \/ Leave(TRUE) \/ Leave(FALSE)
        \/ \E p \in Places : Input(p) \/ Coast(p) \/ Drift(p) \/ Jump(p) \/ Elsewhere(p) \/ Press(p, TRUE) \/ Press(p, FALSE)
Spec == Init /\ [][Next]_vars /\ WF_vars(Settle)

TypeOK == /\ mode \in {"unbound","settling","reading","exploring"}
          /\ claim \in {"none","link","visit","saved","start"}
          /\ place \in Places /\ origin \in Spot /\ cursor \in Spot /\ mark \in Spot
          /\ handoff \in Spot /\ held \in Spot /\ left \in Visit
          /\ link \in [act : Acts \cup {0}, to : Places, fresh : BOOLEAN, ready : BOOLEAN] /\ visit \in Visit
          /\ owned \in BOOLEAN /\ away \in BOOLEAN /\ bad \in BOOLEAN /\ stood \in BOOLEAN
          /\ layoutAnchor \in Spot
          /\ (claim # "none") = (mode = "settling")
\* a way back exists only during an excursion
OriginOnlyExploring == mode # "exploring" => origin = None
\* the positioner only ever places a link that is activated, resolved and unused
ClaimIsLive == claim = "link" => link.fresh /\ link.ready
\* no activation moves the reader twice
LinkOnce == \A a \in Acts : moves[a] <= 1
\* after the reader moves, nothing automatic moves it while it is shown, and no link pressed before the move
InputWins == ~bad
\* an excursion never writes the saved place
SavedPlaceSurvives == mode = "exploring" => cursor = mark
\* unmount, then nothing but the restore: the same place, mode and way back. reload: reading at the saved place.
Returns == (mode \in {"reading","exploring"} /\ ~owned /\ left.live)
           => (place = left.place /\ mode = left.mode /\ origin = left.origin)
\* a place held from elsewhere is not overwritten before the reader rules on it
HandoffHolds == handoff # None => cursor = held
\* a layout change never puts back a place the port has left: what it holds is never older than the port's last movement
AnchorFresh == layoutAnchor # None => layoutAnchor = place
\* a claim does not hang
Lands == (mode = "settling") ~> (mode # "settling")
=============================================================================
