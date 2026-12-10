--------------------------- MODULE Rewrite ---------------------------
\* one librarian highlight, the one link on it, the server and one device. what the rewrite may do to it, and what a late edit does to the rewrite.
\* spec: docs/apparatus.md, "the rewrite". a restored backup, a pinned edition, the owner's own delete and a second device are not modelled.
\* the store's rule is observed-remove (node/authored/src/merge.ts): a highlight is shown while it holds a dot its last delete did not observe.
CONSTANTS ConvertTouched,  \* the rewrite converts a highlight a device has written to
          SplitTest,       \* the rewrite tests the highlight in one transaction and converts it in another
          DeleteFirst,     \* the rewrite deletes the highlight in one transaction and moves the link in the next
          RefuseLate       \* the server refuses a change to a highlight it has deleted

VARIABLES touch,    \* the dots the server holds for the highlight: "s" its creation by the librarian, "d" the device's edit
          gone,     \* the dots the delete observed
          link,     \* the end the librarian's link stands on: highlight | passage
          passage,  \* the passage exists
          edit,     \* the device's edit: none | pending (in its outbox) | merged | stuck (refused, and the outbox behind it)
          pulled,   \* the device has read the delete
          rw        \* the rewrite: idle | tested | deleted | done | skipped
vars == <<touch, gone, link, passage, edit, pulled, rw>>

Shown == touch \ gone # {}
AsWritten == touch = {"s"} /\ gone = {}

Init == touch = {"s"} /\ gone = {} /\ link = "highlight" /\ passage = FALSE /\ edit = "none" /\ pulled = FALSE /\ rw = "idle"

\* the device writes to the highlight while it still shows it: offline, or before it has read the delete
Lower == edit = "none" /\ ~pulled /\ edit' = "pending" /\ UNCHANGED <<touch, gone, link, passage, pulled, rw>>
\* the server admits a change by its sequence and clocks, never by what it does (authored/__init__.py)
Upload == /\ edit = "pending"
          /\ IF RefuseLate /\ ~Shown THEN edit' = "stuck" /\ touch' = touch
                                      ELSE edit' = "merged" /\ touch' = touch \cup {"d"}
          /\ UNCHANGED <<gone, link, passage, pulled, rw>>
Pull == gone # {} /\ ~pulled /\ pulled' = TRUE /\ UNCHANGED <<touch, gone, link, passage, edit, rw>>

Fits == AsWritten \/ (ConvertTouched /\ Shown)
\* capture the passage, move the link, delete the highlight over what it holds now
Convert == passage' = TRUE /\ link' = "passage" /\ gone' = touch /\ rw' = "done"
Whole == /\ rw = "idle" /\ ~SplitTest /\ ~DeleteFirst
         /\ IF Fits THEN Convert ELSE rw' = "skipped" /\ UNCHANGED <<gone, link, passage>>
         /\ UNCHANGED <<touch, edit, pulled>>
Test == /\ rw = "idle" /\ SplitTest
        /\ rw' = (IF Fits THEN "tested" ELSE "skipped")
        /\ UNCHANGED <<touch, gone, link, passage, edit, pulled>>
Late == rw = "tested" /\ Convert /\ UNCHANGED <<touch, edit, pulled>>
Delete == /\ rw = "idle" /\ DeleteFirst /\ ~SplitTest
          /\ IF Fits THEN gone' = touch /\ rw' = "deleted" ELSE rw' = "skipped" /\ gone' = gone
          /\ UNCHANGED <<touch, link, passage, edit, pulled>>
Move == rw = "deleted" /\ passage' = TRUE /\ link' = "passage" /\ rw' = "done" /\ UNCHANGED <<touch, gone, edit, pulled>>

Next == Lower \/ Upload \/ Pull \/ Whole \/ Test \/ Late \/ Delete \/ Move
Spec == Init /\ [][Next]_vars

TypeOK == /\ touch \subseteq {"s", "d"} /\ gone \subseteq {"s", "d"}
          /\ link \in {"highlight", "passage"} /\ passage \in BOOLEAN /\ pulled \in BOOLEAN
          /\ edit \in {"none", "pending", "merged", "stuck"}
          /\ rw \in {"idle", "tested", "deleted", "done", "skipped"}
\* the link never stands on nothing
LinkStands == IF link = "highlight" THEN Shown ELSE passage
\* what a device wrote and the server merged is never hidden
EditKept == edit = "merged" => Shown
\* a refusal would hold that device's outbox for good
OutboxDrains == edit # "stuck"
\* a converted highlight is seen again only as the accepted outcome: a late edit, yellow, its link gone to the passage
OnlyAcceptedRevival == (rw = "done" /\ Shown) => (edit = "merged" /\ link = "passage")
\* a highlight left alone keeps its link
SkippedKeeps == rw = "skipped" => (Shown /\ link = "highlight" /\ ~passage)
=============================================================================
