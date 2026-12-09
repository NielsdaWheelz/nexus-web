------------------------- MODULE WorkspaceRead -------------------------
EXTENDS Naturals
CONSTANT AutoEnter, TrustOldTicket, SkipWatermark, SkipInventory, WrongSlot
Accounts == 1..2
Panes == 1..2
Heads == 0..2
None == <<0, 0, 0, 0>>
VARIABLES binding, cookie, account, lifetime, pane, visit, request, remote, visible,
          corpus, applied, editAt, permitted, attached
vars == <<binding, cookie, account, lifetime, pane, visit, request, remote, visible,
          corpus, applied, editAt, permitted, attached>>
Ticket == <<account, lifetime, pane, visit>>

Init ==
    /\ binding = "missing" /\ cookie \in Accounts /\ account = 0
    /\ lifetime = 0 /\ pane = 1 /\ visit = 1 /\ request = None /\ visible = None
    /\ remote = 0 /\ corpus = "unprovisioned" /\ applied = 0 /\ editAt = 0
    /\ permitted = None /\ attached = None

Enter ==
    /\ binding \in {"missing", "document_only"} /\ cookie \in Accounts
    /\ account = 0 /\ lifetime < 2
    /\ binding' \in {"bound", "document_only"}
    /\ account' = cookie /\ lifetime' = lifetime + 1
    /\ UNCHANGED <<cookie,pane,visit,request,remote,visible,corpus,applied,editAt,permitted,attached>>

AutoOpen ==
    /\ AutoEnter /\ binding = "missing" /\ account = 0
    /\ account' = cookie
    /\ UNCHANGED <<binding,cookie,lifetime,pane,visit,request,remote,visible,corpus,applied,editAt,permitted,attached>>

Rotate(to) ==
    /\ account = 0 /\ cookie' = to
    /\ UNCHANGED <<binding,account,lifetime,pane,visit,request,remote,visible,corpus,applied,editAt,permitted,attached>>

Select(to) ==
    /\ account # 0 /\ pane' = to /\ to # pane /\ visit < 3 /\ visit' = visit + 1
    /\ visible' = None /\ editAt' = 0
    /\ attached' = None
    /\ UNCHANGED <<binding,cookie,account,lifetime,request,remote,corpus,applied,permitted>>

Retire ==
    /\ binding = "bound" /\ binding' = "retiring"
    /\ account' = 0 /\ visible' = None /\ editAt' = 0
    /\ permitted' = None /\ attached' = None
    /\ UNCHANGED <<cookie,lifetime,pane,visit,request,remote,corpus,applied>>

Fence ==
    /\ binding = "retiring" /\ binding' = "signed_out"
    /\ corpus' = "unprovisioned" /\ applied' = 0
    /\ UNCHANGED <<cookie,account,lifetime,pane,visit,request,remote,visible,editAt,permitted,attached>>

Evict ==
    /\ binding \in {"signed_out", "bound", "document_only"}
    /\ binding' = "missing" /\ account' = 0 /\ visible' = None /\ editAt' = 0
    /\ corpus' = "unprovisioned" /\ applied' = 0
    /\ permitted' = None /\ attached' = None
    /\ UNCHANGED <<cookie,lifetime,pane,visit,request,remote>>

Begin ==
    /\ account # 0 /\ binding \in {"bound", "document_only"}
    /\ request' = Ticket /\ remote' = 0
    /\ UNCHANGED <<binding,cookie,account,lifetime,pane,visit,visible,corpus,applied,editAt,permitted,attached>>

Finish(head) ==
    /\ request # None /\ remote = 0 /\ remote' = head
    /\ UNCHANGED <<binding,cookie,account,lifetime,pane,visit,request,visible,corpus,applied,editAt,permitted,attached>>

InspectAbsent ==
    /\ account # 0 /\ binding \in {"bound", "document_only"}
    /\ corpus = "unprovisioned" /\ permitted' = Ticket
    /\ UNCHANGED <<binding,cookie,account,lifetime,pane,visit,request,remote,visible,corpus,applied,editAt,attached>>

Show ==
    /\ remote # 0 /\ editAt = 0
    /\ ((request = Ticket /\ account # 0) \/ TrustOldTicket)
    /\ (permitted = request \/ SkipInventory)
    /\ visible' = request /\ editAt' = 0
    /\ UNCHANGED <<binding,cookie,account,lifetime,pane,visit,request,remote,corpus,applied,permitted,attached>>

Place(candidate) ==
    /\ visible # None /\ (candidate = visible \/ WrongSlot)
    /\ attached' = candidate
    /\ UNCHANGED <<binding,cookie,account,lifetime,pane,visit,request,remote,visible,corpus,applied,editAt,permitted>>

Publish(head) ==
    /\ binding = "bound" /\ head >= applied
    /\ corpus' = "published" /\ applied' = head
    /\ UNCHANGED <<binding,cookie,account,lifetime,pane,visit,request,remote,visible,editAt,permitted,attached>>

Promote ==
    /\ request = Ticket /\ visible = Ticket /\ account # 0 /\ remote # 0
    /\ binding = "bound" /\ corpus = "published" /\ (applied >= remote \/ SkipWatermark)
    /\ editAt' = remote
    /\ UNCHANGED <<binding,cookie,account,lifetime,pane,visit,request,remote,visible,corpus,applied,permitted,attached>>

Next ==
    \/ Enter \/ AutoOpen \/ Retire \/ Fence \/ Evict \/ Begin \/ InspectAbsent \/ Show \/ Promote
    \/ \E a \in Accounts, l \in 1..2, p \in Panes, v \in 1..3 : Place(<<a,l,p,v>>)
    \/ \E a \in Accounts : Rotate(a)
    \/ \E p \in Panes : Select(p)
    \/ \E h \in Heads : Publish(h)
    \/ \E h \in Heads \ {0} : Finish(h)

Spec == Init /\ [][Next]_vars /\ WF_vars(InspectAbsent) /\ WF_vars(Show) /\ WF_vars(Promote)
EntryFence == (binding \in {"retiring", "signed_out", "missing"}) => account = 0
NoStalePaint == visible = None \/ (account # 0 /\ visible = Ticket)
CorrectPromotion == editAt # 0 => (visible = Ticket /\ binding = "bound" /\ corpus = "published" /\ applied >= editAt)
InventoryAuthorizesPaint == visible = None \/ permitted = visible
MatchingSlot == attached = None \/ attached = visible
ReadyRemote == account # 0 /\ request = Ticket /\ remote # 0 /\ permitted = Ticket
Readable == ReadyRemote ~> (~ReadyRemote \/ visible = Ticket)
CanPromote == account # 0 /\ request = Ticket /\ visible = Ticket /\ remote # 0 /\ binding = "bound" /\ corpus = "published" /\ applied >= remote
Promotable == CanPromote ~> (~CanPromote \/ editAt = remote)
=============================================================================
