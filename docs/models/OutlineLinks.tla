-------------------------- MODULE OutlineLinks --------------------------
EXTENDS Naturals, Sequences, FiniteSets
CONSTANT V
Pairs == {e \in SUBSET V : Cardinality(e) = 2}
VARIABLES graph, path, phase, window, request, payload, focus
vars == <<graph, path, phase, window, request, payload, focus>>

Tip(p) == p[Len(p)]
Seen(p) == {p[i] : i \in 1..Len(p)}
Walk(p) == {{p[i],p[i+1]} : i \in 1..(Len(p)-1)}
Prior(p) == IF Len(p) = 1 THEN {} ELSE {p[Len(p)-1]}
Neighbors(g,v) == {u \in V : {u,v} \in g}
Read(g,p) == Neighbors(g \ Walk(p), Tip(p))
Return == IF phase = "shown" /\ window = {} THEN Prior(path) ELSE {}
Shown == window \cup Return

Init == /\ graph \in SUBSET Pairs /\ \E v \in V : path = <<v>>
        /\ phase = "loading" /\ focus = 1 /\ window = {}
        /\ request = "none" /\ payload = {}

\* Retiring a view invalidates ownership even if the same path is reopened.
Fresh(p, leaf) ==
    /\ path' = p /\ phase' = IF leaf THEN "shown" ELSE "loading"
    /\ focus' = Len(p) /\ window' = {}
    /\ request' = IF request = "none" THEN "none" ELSE "retired"
    /\ UNCHANGED payload
Open == \E v \in V : Fresh(<<v>>, FALSE) /\ UNCHANGED graph
\* A current parent slice also supplies the child's structural availability.
Expand == /\ phase = "shown"
          /\ \E v \in window \ Seen(path) :
                LET p == Append(path,v) IN Fresh(p, Read(graph,p) = {})
          /\ UNCHANGED graph
Collapse == /\ Len(path)>1 /\ Fresh(SubSeq(path,1,Len(path)-1), FALSE) /\ UNCHANGED graph
Take == /\ phase = "loading" /\ request = "none"
        /\ request' = "current" /\ payload' = Read(graph,path)
        /\ UNCHANGED <<graph,path,phase,window,focus>>
Deliver == /\ request # "none" /\ request' = "none" /\ payload' = {}
           /\ IF request = "current" THEN /\ phase' = "shown" /\ window' = payload
              ELSE UNCHANGED <<phase,window>>
           /\ UNCHANGED <<graph,path,focus>>
Fail == /\ request = "current" /\ request' = "none" /\ payload' = {}
        /\ phase' = "failed" /\ UNCHANGED <<graph,path,window,focus>>
Retry == /\ phase = "failed" /\ Fresh(path, FALSE) /\ UNCHANGED graph
Reveal == /\ Return # {} /\ focus' = Len(path)-1
          /\ UNCHANGED <<graph,path,phase,window,request,payload>>
Flip == \E e \in Pairs :
          LET g == IF e \in graph THEN graph \ {e} ELSE graph \cup {e}
              cuts == {i \in 1..(Len(path)-1) : {path[i],path[i+1]} \notin g}
              last == IF cuts = {} THEN Len(path) ELSE CHOOSE i \in cuts : \A j \in cuts : i <= j
          IN graph' = g /\ Fresh(SubSeq(path,1,last), FALSE)

Next == Open \/ Expand \/ Collapse \/ Take \/ Deliver \/ Fail \/ Retry \/ Reveal \/ Flip
Spec == Init /\ [][Next]_vars
Sound == /\ Cardinality(Seen(path)) = Len(path) /\ Len(path) <= Cardinality(V)
         /\ focus \in 1..Len(path) /\ Walk(path) \subseteq graph
         /\ Return \subseteq Neighbors(graph,Tip(path))
         /\ IF phase = "shown"
            THEN /\ window = Read(graph,path)
                 /\ Shown = IF Read(graph,path) = {} THEN Prior(path) ELSE Read(graph,path)
            ELSE /\ window = {} /\ Return = {}
=============================================================================
