---------------------------- MODULE ApparatusPencil ----------------------------
EXTENDS Naturals

CONSTANT Mutation
VARIABLES hidden, fill, forced, pointed
vars == <<hidden, fill, forced, pointed>>

Facets == {"citation", "librarian"}
Entries == 1..3
Groups == {"left", "right"}
Cells == 1..3

Types(row) == CASE row = 1 -> {"citation"}
               [] row = 2 -> Facets
               [] row = 3 -> {"librarian"}
Group(row) == IF row < 3 THEN "left" ELSE "right"
CellsIn(group) == IF group = "left" THEN {1, 2} ELSE {2, 3}

Rows == {row \in Entries : Types(row) \ hidden # {}}
Members(group) == {row \in Rows : Group(row) = group}
GroupsWithInk ==
  IF forced /\ Mutation # "forced-hit" THEN {}
  ELSE {group \in Groups : Members(group) # {}}
First(group) ==
  LET rows == IF Mutation = "hidden-head"
              THEN {row \in Entries : Group(row) = group}
              ELSE Members(group)
  IN CHOOSE row \in rows : \A other \in rows : row <= other
Pencils == {[extent |-> group, entry |-> First(group)] : group \in GroupsWithInk}

PencilAt(cell) == {mark \in Pencils : cell \in CellsIn(mark.extent)}
Ink(cell) ==
  IF cell \in fill /\ (Mutation # "pencil-on-fill" \/ PencilAt(cell) = {}) THEN "fill"
  ELSE IF PencilAt(cell) # {} THEN "pencil"
  ELSE "bare"
Hit(cell) ==
  IF cell \in fill THEN "fill"
  ELSE IF PencilAt(cell) = {} THEN "bare"
  ELSE "pencil"
Hover ==
  IF pointed \in Rows /\ (~forced \/ Mutation # "forced-hover")
  THEN CellsIn(Group(pointed)) ELSE {}

TypeOK ==
  /\ hidden \subseteq Facets
  /\ fill \subseteq Cells
  /\ forced \in BOOLEAN
  /\ pointed \in Entries \cup {0}
PointedWords ==
  /\ pointed \in Rows => Hover = CellsIn(Group(pointed))
  /\ pointed \notin Rows => Hover = {}
NoPencilInForced == forced => Pencils = {} /\ \A c \in Cells : Hit(c) # "pencil"
FillWins == \A c \in fill : Ink(c) = "fill" /\ Hit(c) = "fill"
OnePencilPerExtent == \A g \in Groups :
  LET marks == {mark \in Pencils : mark.extent = g}
      eligible == ~forced /\ (\E row \in Entries : Group(row) = g /\ Types(row) \ hidden # {})
  IN IF eligible THEN \E mark \in marks : marks = {mark}
                 ELSE marks = {}
OpensFirstVisible == \A m \in Pencils :
  /\ m.entry \in Rows
  /\ Group(m.entry) = m.extent
  /\ \A row \in Rows : Group(row) = m.extent => m.entry <= row

Init == /\ hidden = {} /\ fill = {} /\ forced = FALSE /\ pointed = 0
ToggleFacet == \E kind \in Facets :
  /\ hidden' = IF kind \in hidden THEN hidden \ {kind} ELSE hidden \cup {kind}
  /\ UNCHANGED <<fill, forced, pointed>>
ToggleFill == \E cell \in Cells :
  /\ fill' = IF cell \in fill THEN fill \ {cell} ELSE fill \cup {cell}
  /\ UNCHANGED <<hidden, forced, pointed>>
SwitchColours == /\ forced' = ~forced /\ UNCHANGED <<hidden, fill, pointed>>
MovePointer == /\ pointed' \in Entries \cup {0} /\ UNCHANGED <<hidden, fill, forced>>
Next == ToggleFacet \/ ToggleFill \/ SwitchColours \/ MovePointer
Spec == Init /\ [][Next]_vars
=============================================================================
