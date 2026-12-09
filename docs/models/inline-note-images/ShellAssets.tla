---------------------------- MODULE ShellAssets ----------------------------
\* One active build and two assets. "matching" abstracts the pinned digest
\* check. A cache eviction removes an entry, and deployments change the server.
CONSTANT Mode
VARIABLE s
vars == <<s>>
Assets == {"document", "wasm"}
Network == {"matching", "different", "unavailable"}
Init == s = [server |-> [a \in Assets |-> "matching"],
             cache |-> [a \in Assets |-> "absent"],
             delivered |-> [a \in Assets |-> "absent"]]

ChangeServer(a) == \E body \in Network : s' = [s EXCEPT !.server[a] = body]
Evict(a) == s' = [s EXCEPT !.cache[a] = "absent"]
\* Install and repair share this write rule. Loss or a failed write may stutter.
Store(a) == /\ s.server[a] # "unavailable"
            /\ (s.server[a] = "matching" \/ Mode = "unchecked_store")
            /\ s' = [s EXCEPT !.cache[a] = s.server[a]]
Read(a) == LET body == IF s.cache[a] = "absent" THEN s.server[a] ELSE s.cache[a] IN
           /\ body # "unavailable"
           /\ (s.cache[a] # "absent" \/ body = "matching" \/ Mode = "unchecked_read")
           /\ s' = [s EXCEPT !.delivered[a] = body]

Next == \E a \in Assets : ChangeServer(a) \/ Evict(a) \/ Store(a) \/ Read(a)
Spec == Init /\ [][Next]_vars
Pinned == \A a \in Assets :
    /\ s.cache[a] \in {"absent", "matching"}
    /\ s.delivered[a] \in {"absent", "matching"}
=============================================================================
