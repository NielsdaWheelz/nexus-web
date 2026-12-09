# outline return can wait on an unlinked descendant

open the nested path `a → b → c` and leave with the view anchored at `c`. unlink `b–c` from another tab. return after the root read confirms that `b` is a leaf. the saved anchor can stay pending, so the pane never settles at the nearest surviving occurrence.

a controlled replay of the controller and its path classifier reproduced the pending anchor on `8af5dd060` and `a54a70020`. an exact leaf proof produced no child read or missing-path result on five requests. unknown and nonempty proofs each started one targeted read. the pane resumes when the anchor leaves the pending state.

close when the same sequence recovers to `b` or `a` from a fresh leaf proof. a stale proof must wait for its replacement. an optimistic child or a later restored link must stay eligible for an exact read.
