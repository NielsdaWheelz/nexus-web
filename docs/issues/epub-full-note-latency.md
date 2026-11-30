# full epub note requests miss the response target

all 16 measured full-note requests on native `8e22d112` exceeded the 250 ms
server budget. they took 254–707 ms across first reads, repeat reads and reads
alongside search. the receipts are `epub-native-20261124/lean{448,416}/latency.log`
in private nexus state on macbook.

close when those requests meet 250 ms while preserving the complete note,
its source and actions.

## signed browser and query volume, 2026-11-30

in firefox, clicking a warmed note marker in a saved epub piece took
7,534 / 7,685 / 3,692 ms to show its target on the baseline and
356 / 1,631 / 1,358 ms in a bounded-query experiment. host load differed
between runs. two of three candidate clicks exceeded the 400 ms browser target.

for that piece, the query results contained 1,828 utf-8 bytes of apparatus
html, down from 383,029, with eight statements in both versions. ordered note
targets and text matched. the full piece-detail response hashes differed after
normalizing the new piece ids. the change was withdrawn. receipts are in
`simplify-10c48a87/27-bounded-apparatus` in private nexus state on macbook.
