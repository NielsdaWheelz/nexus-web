# lexical order can vary after equivalent article publications

two unchanged mac runs at `aadf8e96a` published identical article facts from
clones of one fixture. two viewers searched for `folio indigo` across people and
documents. the full results contained the same resources, but later ranks varied.
one work showed a matching chunk in one run and its containing fragment in the
other. the browser exposes the chosen passage, excerpt and ranges. native scores
used to choose them are private.

a second comparison omitted an intermediate contributor-index rebuild during
publication. the first page matched both unchanged runs across an exact score
tie at three results and a 0.273% gap at five or four results, depending on the
viewer. all 57 page responses had the expected continuation state. each stream
returned all 17 or 13 visible resources once. every resulting position and
complete row occurred in an unchanged run. one page combined one run's order
with the other run's passage. one reduced-write stream returned later rows in a
different order from its own earlier unpaged read. the limited comparison leaves
other close contests open.

an earlier fixture also returned different native scores for unchanged logical
contributor rows across unchanged runs. both reads of each measured snapshot
agreed. postgres search index statistics and segment history remain possible
causes. the experiments did not isolate the cause.

resolve when equivalent publications have an explained, approved ordering and
representative-passage contract for close lexical matches. verify first pages,
continuations, scopes and literal ranges through the public query. the private
fixtures and outputs are in `nexus-cleanup-20261129/pr29/{paired,page}`. see the
[existing pagination contract](search-pagination-stability-contract.md).
