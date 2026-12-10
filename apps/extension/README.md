# nexus extension

`manifest.json` and the icons own the firefox package. the client is an outbox:
each click is a record in the browser's indexeddb, sent to nexus when it can
reach it and shown in the popup until it settles. its contract is
[the book drop](../../docs/book-drop.md). the implementation is
`apps/web/src/extension`; `apps/web/scripts/build-extension.mjs` builds the
unsigned payload with an explicit nexus origin.
