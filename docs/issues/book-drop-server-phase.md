# the book drop’s server phase

extension 1.2.0 keeps the existing wire. conflict causes still share one code;
a cancelled send has no tombstone; a reader’s visibility can change without
advancing the removal revision. the bounded model’s single-reader premise does
not close these server boundaries.

impact: independent verdict probes cost requests and depend on that premise.
seven causeless refusals can exhaust the client’s patience while a stray write
still lands. article links still need browser extraction; publication waits for
upload and confirmation. covers and added dates are not stored in nexus.

evidence: `docs/book-drop.md`, its server facts, trade-offs and model mutations.
resolved when the server supplies distinct conflict causes and a cancelled-send
tombstone, and the resulting protocol qualifies the stated boundaries. admission
at create, server article fetch, stored covers/added dates and undo until first
reading activity remain owner decisions for that phase. it waits on the rust
acquisition milestone in `docs/rust-migration-prs.md`, rows 16 and 18.
