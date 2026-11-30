# an article redirect can drop a committed lectern placement

a later source refresh can redirect an article already on the lectern to another
article. source publication transfers the current library entries and grants.
the lectern row still names the retired article. the reader loses access to that
row and teardown deletes it. its position never reaches the winning article.

the relevant owners are `source_runner._supersede`,
`media_deletion.delete_duplicate_document_media` and
`lectern.delete_media_in_txn`. a delayed or lost browser acknowledgement makes
the stale target visible in discovery. retrying a second placement from that
browser would disregard intervening user commands.

resolve by qualifying transfer of a current lectern membership, its position and
revision at canonical supersession. a removal committed before transfer stays
removed. an explicit removal of the winner after transfer still wins. cover
an existing winner row, an unanswered original placement and two concurrent
viewer commands in the ordinary lectern read and write paths.
