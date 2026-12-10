--------------------------- MODULE PassageLift ---------------------------
EXTENDS Naturals
CONSTANTS Attempts, AcceptAnyOpenRead, FollowDismissal

\* react mounts a lift per open. A read can finish after its mount closed
\* or an outside press began. Delivery and pointer observations are separate
\* so each fence can be checked against an independent witness.
VARIABLES issued, mount, pending, shown, press, lastClick
vars == <<issued, mount, pending, shown, press, lastClick>>

NoWords == [kind |-> "none", owner |-> 0]
Words(kind, owner) == [kind |-> kind, owner |-> owner]
Targets == {"held words", "another quote", "other"}
Presses == [target : Targets, selection : BOOLEAN, dismissed : BOOLEAN]
Idle == [target |-> "none", selection |-> FALSE, dismissed |-> FALSE]
Clicks == [press : Presses \cup {Idle}, followed : BOOLEAN]

Init == /\ issued = 0 /\ mount = 0 /\ pending = {} /\ shown = NoWords
        /\ press = Idle /\ lastClick = [press |-> Idle, followed |-> FALSE]

Open(reads) ==
  /\ mount = 0 /\ issued < Attempts
  /\ issued' = issued + 1 /\ mount' = issued'
  /\ pending' = IF reads THEN pending \cup {mount'} ELSE pending
  /\ shown' = Words("held", mount')
  /\ UNCHANGED <<press, lastClick>>

Close ==
  /\ mount # 0 /\ mount' = 0 /\ shown' = NoWords
  /\ UNCHANGED <<issued, pending, press, lastClick>>

Reply(id, usable) ==
  /\ id \in pending
  /\ pending' = pending \ {id}
  /\ shown' = IF usable /\ (IF AcceptAnyOpenRead THEN mount # 0 ELSE id = mount)
              THEN Words("full", id) ELSE shown
  /\ UNCHANGED <<issued, mount, press, lastClick>>

Down(target, selected) ==
  /\ (target # "held words" \/ mount # 0)
  /\ LET dismiss == mount # 0 /\ target # "held words"
     IN /\ press' = [target |-> target, selection |-> selected, dismissed |-> dismiss]
        /\ mount' = IF dismiss THEN 0 ELSE mount
        /\ shown' = IF dismiss THEN NoWords ELSE shown
  /\ UNCHANGED <<issued, pending, lastClick>>

Click(selected) ==
  /\ press # Idle
  /\ lastClick' = [
    press |-> press, followed |-> (
      press.target # "other" /\ ~press.selection /\ ~selected
      /\ (FollowDismissal \/ ~press.dismissed)
      /\ (press.target # "held words" \/ mount # 0))]
  /\ press' = Idle
  /\ UNCHANGED <<issued, mount, pending, shown>>

Next == Close \/ (\E reads \in BOOLEAN: Open(reads))
        \/ (\E id \in 1..issued, usable \in BOOLEAN: Reply(id, usable))
        \/ (\E target \in Targets, selected \in BOOLEAN: Down(target, selected))
        \/ (\E selected \in BOOLEAN: Click(selected))
Spec == Init /\ [][Next]_vars

TypeOK == /\ issued \in 0..Attempts /\ mount \in 0..issued /\ pending \subseteq 1..issued
          /\ shown \in [kind : {"none", "held", "full"}, owner : 0..issued]
          /\ press \in Presses \cup {Idle} /\ lastClick \in Clicks
MountOwnsWords == IF mount = 0 THEN shown = NoWords
                  ELSE shown.kind # "none" /\ shown.owner = mount
DismissalConsumesPress == lastClick.press.dismissed => ~lastClick.followed

\* This abstracts the live gesture to pointerdown and click on one quote.
\* It cannot establish DOM capture order, paint timing, or focus restoration.
=============================================================================
