----------------------- MODULE ApparatusReveal -----------------------
EXTENDS FiniteSets
CONSTANTS Arrivals, None, IgnoreFence, OpenPhone, DiscardWhileReading, MarkHidden
Layouts == {"column", "sheet"}

\* A landed activation may offer one reveal. A transport can still deliver a
\* response after its offer has been retired. An offer may open a column so its
\* row can mount. Resolution may mark the row but never opens a surface.
VARIABLES current, used, landed, offered, replies, layout, effect, mapOwner, readingMap
VARIABLE shown
vars == <<current, used, landed, offered, replies, layout, effect, mapOwner, readingMap, shown>>

Init == /\ current = None /\ used = {} /\ landed = FALSE
        /\ offered = FALSE /\ replies = {} /\ layout \in Layouts /\ effect = None
        /\ mapOwner = None /\ readingMap = FALSE /\ shown = {}

Start(a) == /\ a \notin used /\ current' = a /\ used' = used \cup {a}
            /\ landed' = FALSE /\ offered' = FALSE /\ effect' = None
            /\ readingMap' = TRUE /\ UNCHANGED <<replies, layout, mapOwner, shown>>

Land(a, exact) == /\ current = a /\ ~landed /\ ~offered
                  /\ landed' = exact /\ effect' = None
                  /\ UNCHANGED <<current, used, offered, replies, layout, mapOwner, readingMap, shown>>

\* A reader may still retain another edition's listing during the read.
AdmitMap(a, found) == /\ current = a /\ readingMap
                     /\ readingMap' = FALSE /\ mapOwner' = (IF found THEN a ELSE mapOwner)
                     /\ effect' = None /\ UNCHANGED <<current, used, landed, offered, replies, layout, shown>>

Discard(a) == /\ current = a /\ landed /\ ~offered /\ mapOwner # a
              /\ (~readingMap \/ (DiscardWhileReading /\ mapOwner # None))
              /\ effect' = [owner |-> a, kind |-> "discard"]
              /\ UNCHANGED <<current, used, landed, offered, replies, layout, mapOwner, readingMap, shown>>

Offer(a) == /\ current = a /\ landed /\ ~offered /\ mapOwner = a
            /\ offered' = TRUE /\ replies' = replies \cup {a}
            /\ effect' = IF layout = "column" \/ OpenPhone
                         THEN [owner |-> a, kind |-> "open"] ELSE None
            /\ UNCHANGED <<current, used, landed, layout, mapOwner, readingMap, shown>>

\* A close, a recreated visit, or a restored view retires the current reveal.
Retire == /\ current' = None /\ landed' = FALSE /\ offered' = FALSE
          /\ effect' = None /\ readingMap' = FALSE /\ UNCHANGED <<used, replies, layout, mapOwner, shown>>

Resize(l) == /\ layout' = l /\ effect' = None
             /\ UNCHANGED <<current, used, landed, offered, replies, mapOwner, readingMap, shown>>

Mount(a) == /\ a \in replies /\ shown' = shown \cup {a} /\ effect' = None
            /\ UNCHANGED <<current, used, landed, offered, replies, layout, mapOwner, readingMap>>

Resolve(a) == /\ a \in replies /\ (a \in shown \/ MarkHidden)
              /\ replies' = replies \ {a}
              /\ effect' = IF IgnoreFence \/ (current = a /\ landed /\ offered)
                           THEN [owner |-> a, kind |-> "mark"]
                           ELSE None
              /\ UNCHANGED <<current, used, landed, offered, layout, mapOwner, readingMap, shown>>

Next == Retire
        \/ (\E l \in Layouts : Resize(l))
        \/ (\E a \in Arrivals : Start(a) \/ Offer(a) \/ Mount(a) \/ Resolve(a) \/ Discard(a)
                               \/ (\E found \in BOOLEAN : AdmitMap(a, found))
                               \/ (\E exact \in BOOLEAN : Land(a, exact)))
Spec == Init /\ [][Next]_vars

TypeOK == /\ current \in Arrivals \cup {None} /\ used \subseteq Arrivals
          /\ landed \in BOOLEAN /\ offered \in BOOLEAN /\ replies \subseteq used
          /\ layout \in Layouts /\ effect \in {None} \cup [owner : Arrivals, kind : {"open", "mark", "discard"}]
          /\ mapOwner \in Arrivals \cup {None} /\ readingMap \in BOOLEAN /\ shown \subseteq used
CurrentReveal == effect # None /\ effect.kind \in {"open", "mark"} => effect.owner = current /\ landed /\ offered
ColumnOnly == effect # None /\ effect.kind = "open" => layout = "column"
OneOffer == offered => landed /\ current \in used
WaitForMap == effect # None /\ effect.kind = "discard" => ~readingMap
ShownBeforeMark == effect # None /\ effect.kind = "mark" => effect.owner \in shown
=============================================================================
