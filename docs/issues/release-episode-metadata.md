# episode metadata release

status: implementation qualified; paired release remains open.

episode bibliography reuses the released required nullable `MediaSummaryOut.show`
field. catalog format 3 rejects format-2 bytes. its gates are
`python/nexus/schemas/offline_catalog.py:139`,
`apps/web/src/lib/catalog/provider.tsx:50` and
`apps/android/app/src/main/java/app/nexus/android/CatalogStore.kt:337`.
format 2 is incompatible, even at the current wire revision.

release `c6c90343c` supplies `show` at wire 18. the change sets the catalog response
literal to 3 on wire 19. wire-18 clients receive the 426 update-required response.
the extension manifest moves from 1.0.5 to 1.0.6. no database migration is required.
