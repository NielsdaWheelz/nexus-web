------------------------------- MODULE MenuRoom -------------------------------
EXTENDS Naturals

(* One host, two menu invocations, two admissions of the same modal component.
   A room admission is distinct from the reusable overlay Layer object. 0 is
   the page. Desktop paints in the captured room; phone paints in its own
   sheet and still obtains authority from the admitting room. MenuGesture
   checks the contact, turn, and confirmation gates. *)
CONSTANTS FreezeRoom, BindSheet, KeepRetirement, MatchInvocation, FreezePane

VARIABLES visits, modal, sequence, menu, portal, retirement, faults
vars == <<visits, modal, sequence, menu, portal, retirement, faults>>

Modes == {"Popover", "Sheet"}
Empty == [id |-> 0, owner |-> 0, mode |-> "Popover", face |-> "None", opener |-> FALSE, pane |-> 0]
NoPortal == [mode |-> "None", room |-> 0]
Faults == {"RetiredRoom", "RetiredInvocation", "LostPane"}

Room(invocation) ==
  [mode |-> invocation.mode, room |-> IF invocation.mode = "Sheet" THEN invocation.id ELSE invocation.owner]

Paint(invocation) ==
  IF FreezeRoom \/ invocation.opener \/ invocation.mode = "Sheet"
  THEN Room(invocation)
  ELSE [mode |-> "Popover", room |-> 0]

Init ==
  /\ visits = 0 /\ modal = 0 /\ sequence = 0
  /\ menu = Empty /\ portal = NoPortal /\ retirement = 0 /\ faults = {}

EnterModal ==
  /\ modal = 0 /\ visits < 2 /\ menu = Empty /\ retirement = 0
  /\ visits' = visits + 1 /\ modal' = visits'
  /\ UNCHANGED <<sequence, menu, portal, retirement, faults>>

Open(mode, pane) ==
  /\ menu = Empty /\ sequence < 2 /\ retirement = 0
  /\ sequence' = sequence + 1
  /\ menu' = [id |-> sequence', owner |-> modal, mode |-> mode, face |-> "Verbs", opener |-> TRUE, pane |-> pane]
  /\ portal' = Paint(menu')
  /\ UNCHANGED <<visits, modal, retirement, faults>>

Turn ==
  /\ menu.face = "Verbs" /\ retirement = 0
  /\ menu' = [menu EXCEPT !.face = "Turned"] /\ portal' = Paint(menu')
  /\ UNCHANGED <<visits, modal, sequence, retirement, faults>>

ReplaceOpener ==
  /\ menu.opener
  /\ menu' = [menu EXCEPT !.opener = FALSE]
  /\ UNCHANGED <<visits, modal, sequence, portal, retirement, faults>>

Redraw ==
  /\ menu # Empty
  /\ portal' = Paint(menu)
  /\ UNCHANGED <<visits, modal, sequence, menu, retirement, faults>>

(* A React commit may remove and register the same Layer again. The observer
   sees the departure synchronously and schedules the exact captured menu's
   cancellation after the commit. A reused Layer is a different admission. *)
LeaveModal(reenter) ==
  /\ modal # 0 /\ retirement = 0
  /\ reenter => visits < 2
  /\ visits' = IF reenter THEN visits + 1 ELSE visits
  /\ modal' = IF reenter THEN visits' ELSE 0
  /\ retirement' = IF menu.owner = modal /\ (BindSheet \/ menu.mode = "Popover")
                    THEN menu.id ELSE 0
  /\ UNCHANGED <<sequence, menu, portal, faults>>

Close == /\ menu' = Empty /\ portal' = NoPortal

DrainRetirement ==
  /\ retirement # 0
  /\ retirement' = 0
  /\ IF menu.id = retirement /\ (KeepRetirement \/ modal = 0)
     THEN Close ELSE UNCHANGED <<menu, portal>>
  /\ UNCHANGED <<visits, modal, sequence, faults>>

Escape ==
  /\ menu # Empty /\ retirement = 0 /\ Close
  /\ UNCHANGED <<visits, modal, sequence, retirement, faults>>

(* Native commands arrive in a later task, after retirement microtasks.
   The callback can still have been allocated by any prior menu instance. *)
Choose(ticket) ==
  /\ menu.face = "Turned" /\ retirement = 0 /\ ticket \in 1..sequence
  /\ MatchInvocation => ticket = menu.id
  /\ faults' = faults \cup
    {fault \in Faults : (fault = "RetiredRoom" /\ menu.owner # 0 /\ menu.owner # modal)
                    \/ (fault = "RetiredInvocation" /\ ticket # menu.id)
                    \/ (fault = "LostPane" /\ menu.pane # 0 /\ ~FreezePane /\ ~menu.opener)}
  /\ Close
  /\ UNCHANGED <<visits, modal, sequence, retirement>>

(* Both bounded admissions are spent and the host is resting. *)
ExhaustedIdle ==
  /\ visits = 2 /\ sequence = 2 /\ modal = 0 /\ menu = Empty /\ retirement = 0
  /\ UNCHANGED vars

Next ==
  \/ ExhaustedIdle
  \/ EnterModal \/ (\E mode \in Modes, pane \in 0..1 : Open(mode, pane)) \/ Turn \/ ReplaceOpener \/ Redraw
  \/ (\E reenter \in BOOLEAN : LeaveModal(reenter)) \/ DrainRetirement \/ Escape
  \/ (\E ticket \in 1..2 : Choose(ticket))

Spec == Init /\ [][Next]_vars

TypeOK ==
  /\ visits \in 0..2 /\ modal \in {0, visits} /\ sequence \in 0..2
  /\ menu \in {Empty} \cup [id : 1..sequence, owner : 0..visits, mode : Modes,
                             face : {"Verbs", "Turned"}, opener : BOOLEAN, pane : 0..1]
  /\ portal \in {NoPortal} \cup [mode : Modes, room : 0..2]
  /\ retirement \in {0, menu.id} /\ faults \subseteq Faults

RoomStable == IF menu = Empty THEN portal = NoPortal ELSE portal = Room(menu)
TurnedRoomStable == menu.face = "Turned" => RoomStable
RetiredClosed == retirement # 0 \/ menu.owner = 0 \/ menu.owner = modal
OwnerCanChoose == "RetiredRoom" \notin faults
OnlyCurrentChooses == "RetiredInvocation" \notin faults
PaneOriginStable == "LostPane" \notin faults
=============================================================================
