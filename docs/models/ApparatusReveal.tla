----------------------- MODULE ApparatusReveal -----------------------
EXTENDS FiniteSets
CONSTANTS Arrivals, None, IgnoreFence, OpenPhone
Layouts == {"column", "sheet"}

\* A landed activation may offer one reveal. A transport can still deliver a
\* response after its offer has been retired. An offer may open a column so its
\* row can mount. Resolution may mark the row but never opens a surface.
VARIABLES current, used, landed, offered, replies, layout, effect
vars == <<current, used, landed, offered, replies, layout, effect>>

Init == /\ current = None /\ used = {} /\ landed = FALSE
        /\ offered = FALSE /\ replies = {} /\ layout \in Layouts /\ effect = None

Start(a) == /\ a \notin used /\ current' = a /\ used' = used \cup {a}
            /\ landed' = FALSE /\ offered' = FALSE /\ effect' = None
            /\ UNCHANGED <<replies, layout>>

Land(a, exact) == /\ current = a /\ ~landed /\ ~offered
                  /\ landed' = exact /\ effect' = None
                  /\ UNCHANGED <<current, used, offered, replies, layout>>

Offer(a) == /\ current = a /\ landed /\ ~offered
            /\ offered' = TRUE /\ replies' = replies \cup {a}
            /\ effect' = IF layout = "column" \/ OpenPhone
                         THEN [owner |-> a, kind |-> "open"] ELSE None
            /\ UNCHANGED <<current, used, landed, layout>>

\* A close, a recreated visit, or a restored view retires the current reveal.
Retire == /\ current' = None /\ landed' = FALSE /\ offered' = FALSE
          /\ effect' = None /\ UNCHANGED <<used, replies, layout>>

Resize(l) == /\ layout' = l /\ effect' = None
             /\ UNCHANGED <<current, used, landed, offered, replies>>

Resolve(a) == /\ a \in replies /\ replies' = replies \ {a}
              /\ effect' = IF IgnoreFence \/ (current = a /\ landed /\ offered)
                           THEN [owner |-> a, kind |-> "mark"]
                           ELSE None
              /\ UNCHANGED <<current, used, landed, offered, layout>>

Next == Retire
        \/ (\E l \in Layouts : Resize(l))
        \/ (\E a \in Arrivals : Start(a) \/ Offer(a) \/ Resolve(a)
                               \/ (\E exact \in BOOLEAN : Land(a, exact)))
Spec == Init /\ [][Next]_vars

TypeOK == /\ current \in Arrivals \cup {None} /\ used \subseteq Arrivals
          /\ landed \in BOOLEAN /\ offered \in BOOLEAN /\ replies \subseteq used
          /\ layout \in Layouts /\ effect \in {None} \cup [owner : Arrivals, kind : {"open", "mark"}]
CurrentReveal == effect # None => effect.owner = current /\ landed /\ offered
ColumnOnly == effect # None /\ effect.kind = "open" => layout = "column"
OneOffer == offered => landed /\ current \in used
=============================================================================
