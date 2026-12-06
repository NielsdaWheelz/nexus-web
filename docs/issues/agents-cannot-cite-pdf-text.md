# agents cannot cite pdf text

quote resolution reads fragments only: `load_normalized_media_sources` in
`python/nexus/services/text_quote.py` joins a reading's scope to `fragments`.
pdf text is not held there, so a quote from a pdf does not resolve. by code
reading at `3c41aad57` the librarian's `nexus.highlight.create` returns
`QuoteNotFound` for one; this was not run. the owner's own selection in the pdf
reader is unaffected: it captures page geometry directly.

the [cards spec](../cards.md) reuses this resolver for agent citations, so the
librarian and jarvis cannot make a card that cites a paper held as a pdf. on
2026-12-05 the owner accepted that limit for the cards release and asked for it
to be recorded here.

close when an agent can cite an exact passage in a pdf and the citation opens
the page at that passage, or when the owner drops the requirement.
