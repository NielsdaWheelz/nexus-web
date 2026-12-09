# catalog privacy and processor disclosures have no reader

found on 2026-11-12 at `858cb192e`.

the catalog's `billing.kind` now distinguishes subscription roads from
`metered` roads in the composer. `privacy` and `processor_chain` on
`GenerationCatalogRoute` and the chat seed's `SelectionPresentation` still have
no client reader. the owner chose no chat disclosures on 2026-11-12.

these fields enlarge the public rendering contract. retain their server uses.
`python/nexus/services/chat/admit.py` uses `processor_chain` to select a tool
plan and freezes the presentation into the generation specification.

resolve by removing unused public fields at projection in a paired wire
cutover while retaining the browser's billing discriminator and the server's
admission and audit facts.
