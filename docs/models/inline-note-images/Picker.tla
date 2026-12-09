------------------------------- MODULE Picker -------------------------------
\* One launcher. Two distinct request identities suffice to witness a late
\* result completing another request. A result can be either a URI or cancel.
CONSTANT Mode
VARIABLES slot, outstanding, delivered, scope, reads, lease, issued, retained, claimed
vars == <<slot, outstanding, delivered, scope, reads, lease, issued, retained, claimed>>
Owners == {"A", "B"}
None == <<"none", "none">>
\* A scope names a document and its account lifetime. Both photos have the
\* same length and distinct digests; digest identity abstracts exact bytes.
Scopes == {"old", "new"}
Tokens == {"first", "second"}
Photos == {"red", "blue"}
Length(photo) == 1
Idle == "none"

Init == /\ slot = "idle" /\ outstanding = {} /\ delivered = None
        /\ scope = "old" /\ reads = {} /\ lease = None /\ issued = {} /\ retained = None /\ claimed = None

\* An accepted Android launch allocates its slot. A launch failure stutters.
Choose(owner) ==
    /\ slot = "idle" /\ owner \notin outstanding
    /\ \A read \in reads : read[1] # owner
    /\ slot' = owner /\ outstanding' = outstanding \cup {owner}
    /\ UNCHANGED <<delivered, scope, reads, lease, issued, retained, claimed>>

\* The caller cancels, or the Activity is recreated without its old waiter.
\* A recreated idle or already-draining launcher needs no further change.
Retire ==
    /\ slot \in Owners
    /\ slot' = IF Mode = "release_early" THEN "idle" ELSE "draining"
    /\ UNCHANGED <<outstanding, delivered, scope, reads, lease, issued, retained, claimed>>

Result(origin, photo) ==
    /\ origin \in outstanding
    /\ delivered' = IF slot \in Owners THEN <<origin, slot>> ELSE None
    /\ slot' = "idle" /\ outstanding' = outstanding \ {origin}
    /\ reads' = IF slot \in Owners /\ photo \in Photos
                THEN reads \cup {<<origin, scope, photo>>} ELSE reads
    /\ UNCHANGED <<scope, lease, issued, retained, claimed>>

\* The slot is already idle during provider I/O. Retain bytes only if the
\* source document and account lifetime still own the result on completion.
FinishRead(read) ==
    /\ read \in reads /\ reads' = reads \ {read}
    /\ retained' = IF read[2] = scope \/ Mode = "skip_read_recheck"
                   THEN <<read[2], read[3]>> ELSE retained
    /\ UNCHANGED <<slot, outstanding, delivered, scope, lease, issued, claimed>>

RetireScope ==
    /\ scope = "old" /\ scope' = "new" /\ lease' = None /\ retained' = None
    /\ slot' = IF slot \in Owners THEN "draining" ELSE slot
    /\ UNCHANGED <<outstanding, delivered, reads, issued, claimed>>

\* Each command supplies a fresh token. An old End can arrive again after
\* another command acquires a lease, including in the same document.
Begin(token) ==
    /\ lease = None /\ \A access \in issued : access[2] # token
    /\ lease' = <<scope, token>> /\ issued' = issued \cup {lease'}
    /\ UNCHANGED <<slot, outstanding, delivered, scope, reads, retained, claimed>>

End(access) ==
    /\ lease' = IF access[1] = scope /\ (access = lease \/ Mode = "stale_end")
                THEN None ELSE lease
    /\ UNCHANGED <<slot, outstanding, delivered, scope, reads, issued, retained, claimed>>

\* Commit with the claimed original. A stale or failed SQL write stutters.
\* A metadata miss leaves the slot intact; the caller can retry with bulk bytes.
CommitPicked(access, photo, length) ==
    /\ IF retained # None /\ access[1] = scope /\ access = lease
          /\ retained[1] = access[1] /\ Length(retained[2]) = length
          /\ (Mode = "skip_digest" \/ retained[2] = photo)
       THEN /\ claimed' = << <<access, photo, length>>,
                             << <<retained[1], lease[2]>>, retained[2], Length(retained[2])>> >>
            /\ retained' = None
       ELSE /\ claimed' = None /\ UNCHANGED retained
    /\ UNCHANGED <<slot, outstanding, delivered, scope, reads, lease, issued>>

Next == Retire \/ RetireScope
        \/ (\E token \in Tokens : Begin(token))
        \/ (\E access \in issued : End(access))
        \/ (\E read \in reads : FinishRead(read))
        \/ (\E owner \in Owners : Choose(owner) \/ (\E photo \in Photos \cup {Idle} : Result(owner, photo)))
        \/ (\E access \in Scopes \X Tokens, photo \in Photos, length \in {1, 2} : CommitPicked(access, photo, length))
Spec == Init /\ [][Next]_vars

SameOwner == delivered[1] = delivered[2]
ExactClaim == claimed[1] = claimed[2]
OnlyMatchingEnd == [][\A access \in issued : (End(access) /\ access # lease) => lease' = lease]_vars
ScopedOriginal == retained = None \/ retained[1] = scope
SlotMatches == CASE slot = "idle" -> outstanding = {}
                 [] slot = "draining" -> \E owner \in Owners : outstanding = {owner}
                 [] OTHER -> outstanding = {slot}
=============================================================================
