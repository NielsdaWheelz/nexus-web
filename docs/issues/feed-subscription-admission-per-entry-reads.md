# feed subscription admission scales with per-entry permission reads

observed at `ef44ba92d` on 2026-11-17 in lab
`20261117-124529-e2250fc5421d`: named-library feed admission returned 202 after
31,632.53ms, 30,392.8ms and 35,115.36ms, beyond the browser driver's 30-second
deadline. private evidence is the run's `api.log`; the last request was
`POST /libraries/0df7a670-5f19-4351-a0dd-34c881c4b236/feed-subscriptions` at
20:55:07 utc. the real npr fixtures included shows with hundreds to 1,750 entries.

`library_entries.py:405-416` checks `can_read_media` separately for every media
and destination member inside `deliverable_feed_media_ids`. subscription
admission calls it while holding its transaction; the logs also contain
serialization failures through that path. this is a concrete scaling lead,
not a measured allocation of the whole request's cost.

impact: an ordinary large-show subscription can outlast a client deadline and
contend with account writes. sigla uses smaller real feeds to isolate its
presentation checks; that does not qualify large-show admission.

resolve by measuring and reducing the owning transaction's query work while
preserving exact member visibility, admission fences and atomic publication.
prove large-show admission and responsive unrelated writes through product
endpoints without exhausted busy errors or unknown outcomes.

the destination now batches its existing point-read authority once per
tested member per gate. partial selection and the strict pre-insert recheck
remain. paired authenticated local canonical admissions with two members and
already-acquired entries measured 20 to 6 eligibility statements for 5
observations and 480 to 6 for 120, including membership reads. the 120-entry
transport sample went from 5.77 s to 1.64 s. it deferred network traversal and
kept private-source gaps, placement order, receipts and exact replay. a
separate post-fetch delivery check covered finite and ongoing placement with
a prior processed receipt.

keep open for the historical large-feed workload, deadline margins and
concurrent unrelated writes. the paired measurements do not isolate the
cause of the historical 30–35 s responses.

a later exclusive mac lab at `7abe4fb9a` reconstructed the 120-observation,
two-member case with already-acquired articles. the authenticated request
took 95 ms, with 86 ms in the transaction body. annotation visibility was the
largest timed owner at 30 ms, including two zero-row queries for distinct
viewers. eligibility took 14 ms across both gates. the earlier 1.64 s sample
did not recur under these conditions. the timing difference has no confirmed
cause, and the later run did not measure lock waiting in a concurrent writer
scenario.
