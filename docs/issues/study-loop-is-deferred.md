# the study loop is deferred

status: deferred by the owner, 2026-12-09 ("defer all study features; i'm not convinced of them yet") · area: reader, cards, librarian

problem: [the reader](../reader.md) rewrites the page, the position and the coordinates. it builds nothing that makes reading stick. the evidence in [reading science §4](../reading-science.md) ranks retrieval with feedback (g = 0.50), spacing and prequestions (g = 0.54 on the asked material) far above anything typography does.

impact: none on correctness. the reader after the three cuts is more legible and more reliable, and no more instructive than before.

what was proposed and cut, smallest first:

- the librarian asks for the reader's attempt before it explains, in a work marked `study`. one prompt rule in `python/nexus/services/chat/context.py`.
- recall before resume: one field before the text after a gap, saved as an ordinary note.
- recall at section ends, with the reader's own marks as immediate feedback.
- verse ladder, facing translation, margin prequestions, side-by-side comparison, card outcomes by author.

known hazards, from the substrate audit: a gate at open or at a section end must not wait on a read (400 ms); sittings undercount offline reading, so a gap can be wrong; recall notes and study cards land in the same graph and the same ten-a-day card budget as real thinking; a replicated `study` flag is an authored format revision. the first-cut design avoided the last with a device row, lane `reading`, which the page contract now creates for a work's form.

what reopens it: the owner asks. the cheapest honest trial is the prompt rule alone, which needs only a `study` key in the `reading` row and no reader change.

what proves it resolved: the owner rules it in, with a contract, or rules it out for good and this record is deleted.
