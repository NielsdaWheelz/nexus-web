------------------------ MODULE GenerationImprint ------------------------
\* The draft's selection, the roster's cursor and a catalog that may change under both.
\* Ladders are sets: the order of stops, and so every step left or right, is outside this model.
CONSTANTS Roads, Stops, None
VARIABLES cat, sel, view, armed, cursor, last
vars == <<cat, sel, view, armed, cursor, last>>

\* A catalog gives each road its runnable ladder and at most one standing stop on it.
Catalogs == {c \in [Roads -> [ladder : SUBSET Stops, standing : Stops \cup {None}]] :
               \A r \in Roads : c[r].standing \in c[r].ladder \cup {None}}
Runnable(c) == {r \in Roads : c[r].ladder # {}}
Selectable(c) == {p \in Roads \X Stops : p[2] \in c[p[1]].ladder}
\* What a plain press on a road commits: the draft's stop if it is on that road, else the declared default.
Standing(c, r) == IF sel # None /\ sel[1] = r /\ sel[2] \in c[r].ladder THEN sel[2] ELSE c[r].standing
\* Where the roster arms with nothing to keep. The implementation takes the first runnable road in source order.
Home(c) == IF Runnable(c) = {} THEN {None}
           ELSE IF sel # None /\ sel[1] \in Runnable(c) THEN {sel[1]} ELSE Runnable(c)
Rest(c, a) == IF a = None THEN None ELSE Standing(c, a)

Init == /\ cat \in Catalogs /\ sel = None /\ view = "closed"
        /\ armed = None /\ cursor = None /\ last = "init"

\* The server's catalog, a refusal or readiness changes. An open roster settles by identity: it keeps a road
\* and a stop only while the new catalog still names them. Nothing is clamped to a neighbour.
Refresh == \E c \in Catalogs :
  /\ cat' = c /\ last' = "catalog" /\ UNCHANGED <<sel, view>>
  /\ IF view = "closed" THEN UNCHANGED <<armed, cursor>>
     ELSE \E a \in (IF armed \in Runnable(c) THEN {armed} ELSE Home(c)) :
            /\ armed' = a
            /\ cursor' = IF a # None /\ a = armed /\ cursor \in c[a].ladder THEN cursor ELSE Rest(c, a)
\* Memory or the seed fills an untouched draft. It may name a choice the catalog no longer runs.
Recall == /\ sel = None /\ sel' \in Roads \X Stops /\ last' = "recall"
          /\ UNCHANGED <<cat, view, armed, cursor>>
Open == /\ view = "closed" /\ view' = "open" /\ last' = "nav" /\ UNCHANGED <<cat, sel>>
        /\ \E a \in Home(cat) : armed' = a /\ cursor' = Rest(cat, a)
Close == /\ view = "open" /\ view' = "closed" /\ armed' = None /\ cursor' = None
         /\ last' = "nav" /\ UNCHANGED <<cat, sel>>
\* An accepted send empties the draft, whatever the roster is doing.
Reset == /\ sel # None /\ sel' = None /\ last' = "reset" /\ UNCHANGED <<cat, view, armed, cursor>>
\* Up, down, type-to-find, a pointer over a name.
Arm(r) == /\ view = "open" /\ r \in Runnable(cat) /\ armed' = r /\ cursor' = Standing(cat, r)
          /\ last' = "nav" /\ UNCHANGED <<cat, sel, view>>
\* Left, right, home, end, a pointer over a rung.
Point(r, s) == /\ view = "open" /\ s \in cat[r].ladder /\ armed' = r /\ cursor' = s
               /\ last' = "nav" /\ UNCHANGED <<cat, sel, view>>
\* Enter or a press. It commits what the cursor shows, or nothing. The desk closes; the phone sheet stays.
Commit == /\ view = "open" /\ armed # None /\ cursor # None
          /\ sel' = <<armed, cursor>> /\ last' = "commit" /\ UNCHANGED cat
          /\ \/ view' = "closed" /\ armed' = None /\ cursor' = None
             \/ UNCHANGED <<view, armed, cursor>>
\* The composer's ramp: another stop on the road the draft already runs.
Nudge(s) == /\ sel \in Selectable(cat) /\ s \in cat[sel[1]].ladder /\ s # sel[2]
            /\ sel' = <<sel[1], s>> /\ last' = "nudge" /\ UNCHANGED <<cat, view, armed, cursor>>

Next == \/ Refresh \/ Recall \/ Reset \/ Open \/ Close \/ Commit
        \/ \E r \in Roads : Arm(r) \/ \E s \in Stops : Point(r, s)
        \/ \E s \in Stops : Nudge(s)
Spec == Init /\ [][Next]_vars

\* The roster never rests on a road or stop the catalog cannot run.
Sound == IF view = "closed" THEN armed = None /\ cursor = None
         ELSE /\ (armed = None) <=> (Runnable(cat) = {})
              /\ IF armed = None THEN cursor = None
                 ELSE /\ armed \in Runnable(cat)
                      /\ cursor \in cat[armed].ladder \cup {None}
\* Only a draft-writing act may change the draft, and each act has its own exact source and result.
Exact == [][CASE last' = "recall" -> sel = None /\ sel' \in Roads \X Stops
              [] last' = "reset" -> sel # None /\ sel' = None
              [] last' = "commit" -> /\ view = "open" /\ cat' = cat
                                    /\ sel' = <<armed, cursor>> /\ sel' \in Selectable(cat)
              [] last' = "nudge" -> /\ cat' = cat
                                   /\ sel \in Selectable(cat) /\ sel' \in Selectable(cat)
                                   /\ sel'[1] = sel[1] /\ sel' # sel
              [] OTHER -> sel' = sel]_vars
=============================================================================
