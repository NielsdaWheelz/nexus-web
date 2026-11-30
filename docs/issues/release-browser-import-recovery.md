# browser import recovery cutover

migration 0323
renames stored x capture bindings in upload origins and article-attempt payloads;
ids, bytes, packet paths, receipts, jobs and history survive. malformed bindings
abort the migration. no legacy reader remains.

the next wire revision was 17 after paired release `3d81ef45ef28f637a4de07c66ab172bbab9e22c2`.
old browser drafts require recapture. valid pending server sessions survive conversion.
this document records local implementation verification only.
