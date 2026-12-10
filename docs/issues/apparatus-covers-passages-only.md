# four kinds of entry stay outside the apparatus

status: open; left out of [the apparatus](../apparatus.md) as scope, 2026-12-10. found by reading at `821835309` and by its reviews; not run.

the apparatus makes the reader's map read by work for one family: the viewer's
`assistant` edges that end at the viewer's own `passage_anchor`. these are left
as they are.

- **evidence spans.** a discovery fact runs from a work, page, note or highlight
  to a `media`, a `note_block` or an `evidence_span`
  (`python/nexus/services/resource_graph/edges.py:38-46`). read from the work the
  span lies in, the fact is not incident on `media:<id>`
  (`resource_graph/order.py:25-32`), so that reader never shows it. read from the
  other side it has no place and lists as a whole-document row.
- **your own link on bare words.** a link you make to a passage that is not a
  highlight is placed in the pane and has no ink on the page. pencil is the
  librarian's.
- **a link orphaned by its highlight.** deleting your highlight that carries a
  librarian link ends the link with it: the edge's end is no longer live. the
  words are not kept as a passage.
- **x captures.** a quote in an x post names a `fragment`
  (`python/nexus/services/quote_capture.py:73-86`), and neither the media map nor
  the capture map reads a fragment-owned passage. the apparatus's link tool
  refuses such a quote.

impact: "pencil if and only if its row" holds for the librarian's passages in
books and articles, not for these. how many discovery facts end at a span is
unknown; the apparatus's step 0 census counts them.

resolved when each is read and inked by the same rule, or the owner rules that
it should not be.
