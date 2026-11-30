# nexus extension

`manifest.json` and the icons own the firefox package. the client implementation
is `apps/web/src/extension`; `apps/web/scripts/build-extension.mjs` builds the
unsigned payload with explicit nexus and storage origins.
