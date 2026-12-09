---------------------------- MODULE RestoreImages ----------------------------
EXTENDS Naturals, FiniteSets
CONSTANT Mode
VARIABLE s
vars == <<s>>
Ids == {1, 2}
\* One account, two devices. Each retained id denotes one immutable byte value.
\* "sealed" represents verified private copies made with normal clients stopped.
Init == \E backup, laptop, phone \in SUBSET Ids, collision \in BOOLEAN :
          /\ (collision => 1 \in (laptop \cup phone) \ backup)
          /\ s = [phase |-> "frozen", backup |-> backup, devices |-> laptop \cup phone,
               initialDevices |-> laptop \cup phone, cachedFence |-> TRUE, collision |-> collision,
               sealed |-> {}, server |-> {}, restored |-> FALSE]
Restart == /\ s.phase # "open" /\ s.cachedFence
           /\ s' = [s EXCEPT !.cachedFence = FALSE]
Seal == /\ s.phase = "frozen"
        /\ s' = [s EXCEPT !.phase = "sealed", !.sealed = s.devices]
Restore == /\ s.phase = "sealed"
           /\ s' = [s EXCEPT !.phase = "repair", !.server = s.backup, !.restored = TRUE]
Repair == /\ s.phase = "repair"
          /\ \E id \in s.sealed \ s.server :
                /\ (~s.collision \/ id # 1 \/ Mode = "archive_conflict")
                /\ s' = [s EXCEPT !.server = @ \cup {id}]
Open == /\ s.phase = "repair"
        /\ (Mode = "early" \/ s.sealed \subseteq s.server)
        /\ s' = [s EXCEPT !.phase = "open"]
Retire == /\ (s.phase = "open" \/ (Mode = "cold_retire" /\ ~s.cachedFence))
          /\ s.devices # {}
          /\ s' = [s EXCEPT !.devices = {}]
Next == Restart \/ Seal \/ Restore \/ Repair \/ Open \/ Retire
Spec == Init /\ [][Next]_vars /\ WF_vars(Seal) /\ WF_vars(Restore)
        /\ WF_vars(Repair) /\ WF_vars(Open)
Complete == s.phase = "open" => (s.backup \cup s.sealed) \subseteq s.server
Kept == s.restored => s.sealed \subseteq (s.devices \cup s.server)
FrozenCustody == s.phase # "open" => s.devices = s.initialDevices
ConflictHeld == s.collision => 1 \notin s.server
EventuallyOpen == ~s.collision => <> (s.phase = "open")
=============================================================================
