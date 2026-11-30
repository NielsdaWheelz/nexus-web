# a visible annotation passage is missing from the link picker

status: open · area: ranked link targets and passage identity

an authenticated reader created a text highlight with a nonempty annotation.
the authored text index published a content chunk containing one unique quotation
from that annotation. the registered item read returned the chunk. looking up
its exact ref in the same reader’s link picker returned 200 with no targets.

the candidate’s location resolves to its owning highlight and that highlight
passes standalone admission. the subsequent quote-identity check calls
`read_passage_sources` without the viewer. that reader limits annotation text
to its author. the same stored quotation resolved as unique with the author
supplied, and as absent with the reader omitted. a different author’s private
chunk and a tombstoned chunk both stayed unavailable in the signed-in control.

resolve when an eligible unique annotation passage can be picked by exact ref
and by its indexed words, saved as a link and reopened with the same owner,
locator and quote. verify duplicate words, removal and another account retain
their specified outcomes, including an explicit refusal wherever the durable
link contract cannot represent a selection.
