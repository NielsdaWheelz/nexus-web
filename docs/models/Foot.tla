-------------------------------- MODULE Foot --------------------------------
(* The rows of one phone foot: what stands, what leaves, what is folded, and
   what the foot draws. docs/foot.md states the rules; this checks them.

   A row is said (Plain) or kept by an owner (Kept: held, or at risk while
   its owner says so). The world gets a bounded number of acts: raises,
   repeats, hands, owners, modals. Clocks and exits are the system's, and fair.

   What is drawn is a function of the rows, so in the design as specified
   Clear and Quiet hold by definition. Their evidence is the first mutation.
     Sampled = TRUE   the bead is always drawn and the frame keeps the inline
                      end it took when it mounted. Clear fails.
     Guard   = FALSE  a put-away may fold a row whose owner has gone.
                      Owned fails. *)
EXTENDS Naturals, FiniteSets

CONSTANTS Plain, Kept, Acts, Sampled, Guard

ASSUME Acts \in Nat /\ Sampled \in BOOLEAN /\ Guard \in BOOLEAN

Rows == Plain \cup Kept

VARIABLES
  phase,  \* none | standing | leaving | tucked
  how,    \* a leaving row's exit: Expired | Dismissed | Tucking; else "-"
  owned,  \* a kept row's owner is mounted
  risk,   \* a kept row's owner holds it at risk
  held,   \* a hand holds the frame
  modal,  \* a modal stands over the pane: its rows wait, their clocks stop
  end,    \* Sampled only: the frame's inline end, none | near | far
  acts

vars == <<phase, how, owned, risk, held, modal, end, acts>>

AtRisk(r) == r \in Kept /\ risk[r]
InFrame(p) == {r \in Rows : p[r] \in {"standing", "leaving"}}
Folded(p) == {r \in Rows : p[r] = "tucked"}
Frame(p, m) == ~m /\ InFrame(p) # {}
Bead(p, m) == ~m /\ Folded(p) # {} /\ (Sampled \/ ~Frame(p, m))

TypeOK ==
  /\ phase \in [Rows -> {"none", "standing", "leaving", "tucked"}]
  /\ how \in [Rows -> {"-", "Expired", "Dismissed", "Tucking"}]
  /\ owned \in [Rows -> BOOLEAN]
  /\ risk \in [Kept -> BOOLEAN]
  /\ held \in BOOLEAN /\ modal \in BOOLEAN
  /\ end \in {"none", "near", "far"}
  /\ acts \in 0..Acts

Init ==
  /\ phase = [r \in Rows |-> "none"]
  /\ how = [r \in Rows |-> "-"]
  /\ owned = [r \in Rows |-> FALSE]
  /\ risk = [r \in Kept |-> FALSE]
  /\ held = FALSE /\ modal = FALSE /\ end = "none" /\ acts = Acts

\* The frame samples its end in the commit that mounts it, and keeps it.
Mount ==
  end' = IF ~Frame(phase', modal') THEN "none"
         ELSE IF Frame(phase, modal) THEN end
         ELSE IF Folded(phase') # {} THEN "far" ELSE "near"

Act == acts > 0 /\ acts' = acts - 1
Stand(r) == /\ phase' = [phase EXCEPT ![r] = "standing"]
            /\ how' = [how EXCEPT ![r] = "-"]
Leave(r, exit) == /\ phase' = [phase EXCEPT ![r] = "leaving"]
                  /\ how' = [how EXCEPT ![r] = exit]
\* An exit needs a frame to play in; under a modal it ends at once.
End(r) == /\ phase' = [phase EXCEPT ![r] = "none"]
          /\ how' = [how EXCEPT ![r] = "-"]

Raise(r) ==
  /\ Act /\ phase[r] = "none" /\ Stand(r)
  /\ owned' = [owned EXCEPT ![r] = r \in Kept]
  /\ IF r \in Kept THEN \E b \in BOOLEAN : risk' = [risk EXCEPT ![r] = b] ELSE UNCHANGED risk
  /\ UNCHANGED <<held, modal>> /\ Mount

\* The same fact said again restarts its row, even in its exit.
Again(r) ==
  /\ Act /\ r \in Plain /\ phase[r] \in {"standing", "leaving"} /\ Stand(r)
  /\ UNCHANGED <<owned, risk, held, modal>> /\ Mount

\* Only a clock removes a plain row; a held row's clock folds it; a risk has none.
Expire(r) ==
  /\ phase[r] = "standing" /\ ~AtRisk(r) /\ ~modal /\ ~held
  /\ Leave(r, IF r \in Plain THEN "Expired" ELSE "Tucking")
  /\ UNCHANGED <<owned, risk, held, modal, acts>> /\ Mount

Gone(r) ==
  /\ phase[r] = "leaving" /\ ~modal
  /\ phase' = [phase EXCEPT ![r] = IF how[r] = "Tucking" THEN "tucked" ELSE "none"]
  /\ how' = [how EXCEPT ![r] = "-"]
  /\ UNCHANGED <<owned, risk, held, modal, acts>> /\ Mount

\* A tap settles the whole frame at once. The other hands play the exits.
PutAway(tap) ==
  /\ Act /\ Frame(phase, modal)
  /\ LET exit(r) == IF r \in Plain \/ (Guard /\ how[r] = "Dismissed")
                    THEN "Dismissed" ELSE "Tucking"
     IN /\ phase' = [r \in Rows |->
          IF r \notin InFrame(phase) THEN phase[r]
          ELSE IF ~tap THEN "leaving"
          ELSE IF exit(r) = "Tucking" THEN "tucked" ELSE "none"]
        /\ how' = [r \in Rows |->
          IF r \notin InFrame(phase) THEN how[r]
          ELSE IF tap THEN "-" ELSE exit(r)]
  /\ UNCHANGED <<owned, risk, held, modal>> /\ Mount

\* A plain row's verb, or its owner's retraction.
Dismiss(r) ==
  /\ Act /\ r \in Plain /\ phase[r] \in {"standing", "leaving"}
  /\ IF modal THEN End(r) ELSE Leave(r, "Dismissed")
  /\ UNCHANGED <<owned, risk, held, modal>> /\ Mount

\* A kept row's owner unmounts.
Resolve(r) ==
  /\ Act /\ r \in Kept /\ owned[r]
  /\ owned' = [owned EXCEPT ![r] = FALSE]
  /\ IF phase[r] = "tucked" \/ modal THEN End(r) ELSE Leave(r, "Dismissed")
  /\ UNCHANGED <<risk, held, modal>> /\ Mount

\* An owner that comes back while its row is still leaving takes it back.
Return(r) ==
  /\ Act /\ r \in Kept /\ ~owned[r] /\ phase[r] = "leaving"
  /\ owned' = [owned EXCEPT ![r] = TRUE] /\ Stand(r)
  /\ UNCHANGED <<risk, held, modal>> /\ Mount

\* Turning to risk presents whatever the row had settled into.
Alarm(r) ==
  /\ Act /\ r \in Kept /\ owned[r] /\ ~risk[r]
  /\ risk' = [risk EXCEPT ![r] = TRUE] /\ Stand(r)
  /\ UNCHANGED <<owned, held, modal>> /\ Mount

\* The risk passes: the row is held again, with a clock.
Calm(r) ==
  /\ Act /\ r \in Kept /\ owned[r] /\ risk[r]
  /\ risk' = [risk EXCEPT ![r] = FALSE]
  /\ UNCHANGED <<phase, how, owned, held, modal>> /\ Mount

\* A hand that reaches a row in its fade holds it.
Hold ==
  /\ Act /\ ~held /\ Frame(phase, modal) /\ held' = TRUE
  /\ phase' = [r \in Rows |-> IF how[r] = "Expired" THEN "standing" ELSE phase[r]]
  /\ how' = [r \in Rows |-> IF how[r] = "Expired" THEN "-" ELSE how[r]]
  /\ UNCHANGED <<owned, risk, modal>> /\ Mount

Release == held /\ held' = FALSE /\ UNCHANGED <<phase, how, owned, risk, modal, end, acts>>

Restore ==
  /\ Act /\ Bead(phase, modal)
  /\ phase' = [r \in Rows |-> IF phase[r] = "tucked" THEN "standing" ELSE phase[r]]
  /\ UNCHANGED <<how, owned, risk, held, modal>> /\ Mount

Open ==
  /\ Act /\ ~modal /\ modal' = TRUE /\ held' = FALSE
  /\ phase' = [r \in Rows |-> IF phase[r] # "leaving" THEN phase[r]
                               ELSE IF how[r] = "Tucking" THEN "tucked" ELSE "none"]
  /\ how' = [r \in Rows |-> "-"]
  /\ UNCHANGED <<owned, risk>> /\ Mount

Close == modal /\ modal' = FALSE /\ UNCHANGED <<phase, how, owned, risk, held, acts>> /\ Mount

Next ==
  \/ \E r \in Rows : Raise(r) \/ Again(r) \/ Expire(r) \/ Gone(r) \/ Dismiss(r)
                     \/ Resolve(r) \/ Return(r) \/ Alarm(r) \/ Calm(r)
  \/ PutAway(TRUE) \/ PutAway(FALSE)
  \/ Hold \/ Release \/ Restore \/ Open \/ Close

Spec ==
  /\ Init /\ [][Next]_vars
  /\ \A r \in Rows : WF_vars(Expire(r)) /\ WF_vars(Gone(r))
  /\ WF_vars(Release) /\ WF_vars(Close)

\* Each weight has only its own phases and exits.
Legal == \A r \in Rows :
  /\ (how[r] # "-") = (phase[r] = "leaving")
  /\ r \in Plain => phase[r] # "tucked" /\ how[r] # "Tucking"
  /\ r \in Kept => how[r] # "Expired"

\* What is kept is kept by someone: nothing stands or stays folded with no owner to end it.
Owned == \A r \in Kept : phase[r] \in {"standing", "tucked"} => owned[r]

\* The bead and the frame never share ground.
Clear == Bead(phase, modal) /\ Frame(phase, modal) => end = "far"

\* Under a modal the foot is empty.
Quiet == modal => ~Frame(phase, modal) /\ ~Bead(phase, modal)

\* Once the world rests: every plain row has left, every row not at risk has
\* left the frame, and what is folded is in reach unless a risk still stands.
Settles ==
  /\ <>[](\A r \in Plain : phase[r] = "none")
  /\ <>[](\A r \in Kept : ~risk[r] => phase[r] \in {"none", "tucked"})
  /\ <>[](Folded(phase) # {} => Bead(phase, modal) \/ \E r \in Kept : risk[r] /\ phase[r] = "standing")
=============================================================================
