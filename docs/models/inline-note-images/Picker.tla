------------------------------- MODULE Picker -------------------------------
\* One launcher. Two distinct request identities suffice to witness a late
\* result completing another request. A result can be either a URI or cancel.
CONSTANT Mode
VARIABLES slot, outstanding, delivered, scope, reads, lease, retained, claimed
vars == <<slot, outstanding, delivered, scope, reads, lease, retained, claimed>>
Owners == {"A", "B"}
None == <<"none", "none">>
\* A scope names a document and its account lifetime. Both photos have the
\* same length and distinct digests; digest identity abstracts exact bytes.
Scopes == {"old", "new"}
Photos == {"red", "blue"}
Length(photo) == 1
Idle == "none"

Init == /\ slot = "idle" /\ outstanding = {} /\ delivered = None
        /\ scope = "old" /\ reads = {} /\ lease = Idle /\ retained = None /\ claimed = None

\* An accepted Android launch allocates its slot. A launch failure stutters.
Choose(owner) ==
    /\ slot = "idle" /\ owner \notin outstanding
    /\ \A read \in reads : read[1] # owner
    /\ slot' = owner /\ outstanding' = outstanding \cup {owner}
    /\ UNCHANGED <<delivered, scope, reads, lease, retained, claimed>>

\* The caller cancels, or the Activity is recreated without its old waiter.
\* A recreated idle or already-draining launcher needs no further change.
Retire ==
    /\ slot \in Owners
    /\ slot' = IF Mode = "release_early" THEN "idle" ELSE "draining"
    /\ UNCHANGED <<outstanding, delivered, scope, reads, lease, retained, claimed>>

Result(origin, photo) ==
    /\ origin \in outstanding
    /\ delivered' = IF slot \in Owners THEN <<origin, slot>> ELSE None
    /\ slot' = "idle" /\ outstanding' = outstanding \ {origin}
    /\ reads' = IF slot \in Owners /\ photo \in Photos
                THEN reads \cup {<<origin, scope, photo>>} ELSE reads
    /\ UNCHANGED <<scope, lease, retained, claimed>>

\* The slot is already idle during provider I/O. Retain bytes only if the
\* source document and account lifetime still own the result on completion.
FinishRead(read) ==
    /\ read \in reads /\ reads' = reads \ {read}
    /\ retained' = IF read[2] = scope \/ Mode = "skip_read_recheck"
                   THEN <<read[2], read[3]>> ELSE retained
    /\ UNCHANGED <<slot, outstanding, delivered, scope, lease, claimed>>

RetireScope ==
    /\ scope = "old" /\ scope' = "new" /\ lease' = Idle /\ retained' = None
    /\ slot' = IF slot \in Owners THEN "draining" ELSE slot
    /\ UNCHANGED <<outstanding, delivered, reads, claimed>>

\* An unrelated numbered command can acquire and end a lease between pick
\* and claim. It never owns the picked-original slot.
ChangeLease ==
    /\ lease' = IF lease = Idle THEN scope ELSE Idle
    /\ UNCHANGED <<slot, outstanding, delivered, scope, reads, retained, claimed>>

\* A miss leaves the original for a later claim. The caller still owns the
\* ordinary bulk path. Only a hit transfers these bytes to the current lease.
Claim(caller, photo, length) ==
    /\ IF retained # None /\ caller = scope /\ caller = lease
          /\ retained[1] = caller /\ Length(retained[2]) = length
          /\ (Mode = "skip_digest" \/ retained[2] = photo)
       THEN /\ claimed' = << <<caller, photo, length>>,
                             <<retained[1], retained[2], Length(retained[2])>>, lease >>
            /\ retained' = None
       ELSE /\ claimed' = None /\ UNCHANGED retained
    /\ UNCHANGED <<slot, outstanding, delivered, scope, reads, lease>>

Next == Retire \/ RetireScope \/ ChangeLease
        \/ (\E read \in reads : FinishRead(read))
        \/ (\E owner \in Owners : Choose(owner) \/ (\E photo \in Photos \cup {Idle} : Result(owner, photo)))
        \/ (\E caller \in Scopes, photo \in Photos, length \in {1, 2} : Claim(caller, photo, length))
Spec == Init /\ [][Next]_vars

SameOwner == delivered[1] = delivered[2]
ExactClaim == claimed = None \/ (claimed[1] = claimed[2] /\ claimed[1][1] = claimed[3])
ScopedOriginal == retained = None \/ retained[1] = scope
SlotMatches == CASE slot = "idle" -> outstanding = {}
                 [] slot = "draining" -> \E owner \in Owners : outstanding = {owner}
                 [] OTHER -> outstanding = {slot}
=============================================================================
