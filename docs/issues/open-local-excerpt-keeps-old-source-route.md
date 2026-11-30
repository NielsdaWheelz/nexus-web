# an open local excerpt keeps its source route

source trace at `0e2f9d03f`, without a mounted reproduction. open a saved note passage's excerpt while the source is readable. if another view or replica deletes the note while the dialog stays open, the retained words remain readable but the attribution can keep its original route to the removed note.

`apps/web/src/components/resources/ExcerptDisclosure.tsx:20` copies the original item's activation when replacing its excerpt body. the dialog pins that item on opening and subscribes to the local excerpt at lines 29–34. `ResourceQuotation.tsx:63` renders the attribution through `ResourceLink`. the mounted dialog keeps its original requested reading and capture revision, and explicit reload accepts changed captured words. the code freezes the activation as part of the whole item but does not state whether the local route should remain pinned after current source refusal. the same body replacement also serves remote excerpts and citation/source attributions.

resolve once a mounted check deletes and restores the note with the excerpt open and observes the agreed route behavior while the original words remain readable. preserve the captured occurrence, its selected reading, and remote or historical citation targets.
