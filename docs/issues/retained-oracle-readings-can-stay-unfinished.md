# retained oracle readings can stay unfinished

an old folio can still say it is in progress after its worker has finished. the signed-in pane keeps polling while presented and offers no retry. whether any retained account has such a folio is unknown.

before `0977dfe3e`, the oracle worker committed `streaming` and its first event before calling the provider. a replacement worker acknowledged that folio as a no-op. migration 0262 preserved its status and partial prose. migration 0269 failed only `pending` folios already paired with a dead job. from 0269 until 0336 a last expired claim could still leave a pending folio with a dead job. terminal queue receipts can be pruned.

on `02fe7b4a9`, a synthetic stored streaming folio retained its passage and argument. the registered worker returned a successful no-op. subsequent signed-in list and detail reads still reported streaming. a synthetic historical pending folio remained pending with its dead receipt and after the fixture removed that receipt. current lease expiry instead retries the same job. a pending folio with historical start metadata also displays streaming, and its worker can still publish. a held job displays the repair state.

close when an authorized check finds no retained affected folios, or after the owner settles confirmed ownerless folios and verifies their partial prose, citations and folio ids survive. the signed-in pane should stop polling and offer its ordinary new-reading action for a settled failure. identify ownership from stored status and job state together. active and held work keep their existing recovery paths.
