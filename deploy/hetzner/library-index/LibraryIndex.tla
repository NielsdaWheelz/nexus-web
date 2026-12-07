----------------------------- MODULE LibraryIndex -----------------------------
EXTENDS Naturals, FiniteSets, TLC

CONSTANT Requests, Viewers
ASSUME Viewers = {1, 2} /\ Requests = {1, 2, 3, 4}

Viewer(r) == IF r <= 2 THEN 1 ELSE 2
Owners == {"old", "candidate"}
Stages == {"old", "drain", "stopped", "backup", "invalidated", "listening", "route", "serving"}
RequestStages == {"idle", "received", "admitting", "admitted", "snapshot", "reply", "refused", "failed", "cancelled"}

VARIABLES stage, serving, writers, recoverable, backup, restored,
          accounts, joined, phase, observed, result
vars == <<stage, serving, writers, recoverable, backup, restored,
          accounts, joined, phase, observed, result>>

\* One default and one owned named row per initialized account, plus a
\* revocable shared membership for each viewer. The other account is foreign.
Default(v) == <<"default", v>>
Named(v) == <<"named", v>>
Shared == <<"shared", 0>>
Memberships(v) ==
    (IF accounts[v] = "complete" THEN {Default(v), Named(v)} ELSE {})
    \cup (IF v \in joined THEN {Shared} ELSE {})

Init ==
    /\ stage = "old" /\ serving = {"old"} /\ writers = {"old"}
    /\ recoverable = TRUE /\ backup = FALSE /\ restored = FALSE
    /\ accounts = [v \in Viewers |-> "absent"] /\ joined = Viewers
    /\ phase = [r \in Requests |-> "idle"]
    /\ observed = [r \in Requests |-> {}] /\ result = observed

Advance(from, to, read, write, canRestore, copying) ==
    /\ stage = from
    /\ stage' = to /\ serving' = read /\ writers' = write
    /\ recoverable' = canRestore /\ backup' = copying
    /\ restored' = FALSE
    /\ UNCHANGED <<accounts, joined, phase, observed, result>>

Release ==
    \/ Advance("old", "drain", {}, {"old"}, TRUE, FALSE)
    \/ /\ \A r \in Requests : phase[r] \notin {"received", "admitting", "admitted", "snapshot"}
       /\ Advance("drain", "stopped", {}, {}, TRUE, FALSE)
    \/ Advance("stopped", "invalidated", {}, {}, FALSE, FALSE)
    \/ Advance("invalidated", "backup", {}, {}, FALSE, TRUE)
    \/ Advance("backup", "listening", {}, {}, FALSE, FALSE)
    \/ Advance("listening", "route", {"candidate"}, {}, FALSE, FALSE)
    \/ Advance("route", "serving", {"candidate"}, {"candidate"}, FALSE, FALSE)

Crash ==
    /\ stage' = IF recoverable THEN "stopped" ELSE
        IF stage \in {"invalidated", "backup"} THEN "invalidated" ELSE "listening"
    /\ serving' = {} /\ writers' = {} /\ backup' = FALSE /\ restored' = FALSE
    /\ phase' = [r \in Requests |->
        IF phase[r] \in {"received", "admitting", "admitted", "snapshot"} THEN "cancelled" ELSE phase[r]]
    /\ UNCHANGED <<recoverable, accounts, joined, observed, result>>

Restore ==
    /\ stage = "stopped" /\ recoverable
    /\ stage' = "old" /\ serving' = {"old"} /\ writers' = {"old"}
    /\ backup' = FALSE /\ restored' = TRUE
    /\ UNCHANGED <<recoverable, accounts, joined, phase, observed, result>>

Move(r, from, to) ==
    /\ phase[r] = from
    /\ phase' = [phase EXCEPT ![r] = to]

Receive(r) ==
    /\ serving # {}
    /\ Move(r, "idle", "received")
    /\ UNCHANGED <<accounts, joined, observed, result>>

StartAdmission(r) ==
    /\ writers # {}
    /\ Move(r, "received", "admitting")
    /\ UNCHANGED <<accounts, joined, observed, result>>

CommitAdmission(r) ==
    /\ writers # {}
    /\ Move(r, "admitting", "admitted")
    /\ accounts' = [accounts EXCEPT ![Viewer(r)] = "complete"]
    /\ UNCHANGED <<joined, observed, result>>

Snapshot(r) ==
    /\ Move(r, "admitted", "snapshot")
    /\ observed' = [observed EXCEPT ![r] = Memberships(Viewer(r))]
    /\ UNCHANGED <<accounts, joined, result>>

Reply(r) ==
    /\ Move(r, "snapshot", "reply")
    /\ result' = [result EXCEPT ![r] = observed[r]]
    /\ UNCHANGED <<accounts, joined, observed>>

Exit(r) ==
    /\ \/ \E s \in {"received", "admitting"} : Move(r, s, "refused")
       \/ \E s \in {"received", "admitting", "admitted", "snapshot"} :
               \E t \in {"failed", "cancelled"} : Move(r, s, t)
    /\ UNCHANGED <<accounts, joined, observed, result>>

Revoke(v) ==
    /\ writers # {} /\ v \in joined
    /\ joined' = joined \ {v}
    /\ UNCHANGED <<accounts, phase, observed, result>>

Next ==
    \/ Release \/ Crash \/ Restore
    \/ /\ UNCHANGED <<stage, serving, writers, recoverable, backup, restored>>
       /\ \/ \E r \in Requests : Receive(r) \/ StartAdmission(r) \/ CommitAdmission(r)
                              \/ Snapshot(r) \/ Reply(r) \/ Exit(r)
          \/ \E v \in Viewers : Revoke(v)

Spec == Init /\ [][Next]_vars

TypeOK ==
    /\ stage \in Stages /\ serving \subseteq Owners /\ writers \subseteq Owners
    /\ recoverable \in BOOLEAN /\ backup \in BOOLEAN /\ restored \in BOOLEAN
    /\ accounts \in [Viewers -> {"absent", "complete"}] /\ joined \subseteq Viewers
    /\ phase \in [Requests -> RequestStages]
    /\ observed \in [Requests -> SUBSET ({Shared} \cup {Default(v) : v \in Viewers} \cup {Named(v) : v \in Viewers})]
OneOwner == serving \subseteq Owners /\ Cardinality(serving) <= 1
AuthorizedSnapshot == \A r \in Requests :
    /\ observed[r] \subseteq {Default(Viewer(r)), Named(Viewer(r)), Shared}
    /\ (phase[r] = "reply" => result[r] = observed[r])
    /\ (phase[r] # "reply" => result[r] = {})
CompleteDefault == \A r \in Requests :
    /\ (phase[r] \in {"admitted", "snapshot", "reply"} => accounts[Viewer(r)] = "complete")
    /\ (phase[r] \in {"snapshot", "reply"} => Default(Viewer(r)) \in observed[r])
NoBackupWriters == backup => writers = {} /\ serving = {}
NoRestoreAfterInvalidation == restored => recoverable
InvalidationIsFinal == [][~recoverable => ~recoverable']_vars
RouteBeforeWriters == writers = {"candidate"} => serving = {"candidate"}
SnapshotMatchesMemberships == [][\A r \in Requests :
    (phase[r] = "admitted" /\ phase'[r] = "snapshot") =>
        observed'[r] = Memberships(Viewer(r))]_vars
=============================================================================
