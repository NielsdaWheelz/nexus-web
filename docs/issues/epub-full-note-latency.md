# full epub note requests miss the response target

all 16 measured full-note requests on native `8e22d112` exceeded the 250 ms
server budget. they took 254–707 ms across first reads, repeat reads and reads
alongside search. the receipts are `epub-native-20261124/lean{448,416}/latency.log`
in private nexus state on macbook.

the original 250 ms budget covered the complete note, its source and actions.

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

## batched read, 2026-12-10

the initial 200 ms gate ran on `desktop`, lab
`20261210-040519-c48fe9f862e8`, from `95833b747` with the server patch
`77f1147e747e910cee1a61c0842374ce7a0c250f6e4a2b2ae9e9501033c75aca`. the inputs were original stand-ins imported through the
ordinary epub and pdf upload or browser capture path. the samples are
python api access-log durations. cold is the first request for an ordered
batch in a pair. warm repeats that batch in the same process and database.

| publication | owners | cold, ms | warm, ms |
| --- | ---: | --- | --- |
| 150-note epub | 1 | 80.72, 95.73, 56.95, 40.67, 33.24 | 119.66, 74.15, 52.51, 35.54, 36.37 |
| 150-note epub | 64 | 56.82, 102.71, 119.08, 55.64, 59.73 | 105.48, 71.73, 69.02, 49.90, 83.00 |
| 12,000-note epub | 1 | 94.76, 72.25, 113.20, 58.91, 69.82 | 103.98, 74.71, 71.31, 65.55, 64.35 |
| 12,000-note epub | 64 | 171.50, 143.91, 132.95, 193.97, 436.03 | 132.94, 162.03, 185.47, 176.81, 154.41 |
| pdf with numbered citations | 1 | 37.18, 73.60, 71.76, 50.02, 76.15 | 35.55, 67.44, 45.93, 35.56, 63.07 |
| pdf with numbered citations | 64 | 88.53, 60.62, 70.20, 45.26, 41.52 | 83.99, 76.90, 41.66, 41.42, 44.71 |
| article with an embedded post | 1, 64 | unmeasured | unmeasured |

the 12,000-note epub missed once at 436.03 ms with 64 owners. the article
upload was accepted. the browser fetch failed before the first measurement.
the receipts are in
`footnotes/pr2/green/gate-initial/` in private nexus state on desktop.

### bounded query, 64 owners

lab `20261210-041741-2c1471b6da13` used the same host and sampling method.
the query selects html through an indexed lookup of each requested target.

| publication | owners | cold, ms | warm, ms |
| --- | ---: | --- | --- |
| 150-note epub | 1 | 36.09, 28.04, 26.47, 36.15, 29.18 | 28.99, 29.19, 33.88, 40.13, 25.91 |
| 150-note epub | 64 | 57.37, 64.24, 79.99, 57.37, 61.95 | 42.70, 74.74, 56.84, 74.32, 54.77 |
| 12,000-note epub | 1, 64 | unmeasured | unmeasured |
| pdf with numbered citations | 1 | 46.34, 82.78, 56.90, 65.57, 38.73 | 57.75, 98.46, 41.66, 54.61, 36.05 |
| pdf with numbered citations | 64 | 46.39, 320.12, 56.17, 55.51, 122.05 | 53.62, 134.04, 53.60, 57.88, 48.24 |
| article with an embedded post | 1, 64 | unmeasured | unmeasured |

the pdf missed once at 320.12 ms with 64 owners. the browser lost the large
epub's readiness fetch and the article stayed unready within its polling
window. neither reached the note route in this run. the receipts are in
`footnotes/pr2/green/gate-bounded-64/` in private nexus state on desktop.

### bounded query, 32 owners

lab `20261210-043509-23c284380bc6` on `desktop` imported all four stand-ins
through the product. the article's original captured blockquote resolved
to a retained embedded post, proven by its `g1:x…` identity. the same
sampling method used the authenticated api directly for the timed calls,
after browser readiness fetches interrupted the prior runs.

| publication | owners | cold, ms | warm, ms |
| --- | ---: | --- | --- |
| 150-note epub | 1 | 29.93, 30.84, 24.22, 30.21, 31.18 | 26.69, 25.09, 31.29, 29.59, 27.95 |
| 150-note epub | 32 | 39.82, 48.17, 42.15, 38.49, 40.55 | 38.84, 37.67, 41.45, 37.18, 39.26 |
| 12,000-note epub | 1 | 86.93, 54.21, 51.97, 56.56, 68.55 | 58.09, 51.10, 51.86, 59.42, 57.14 |
| 12,000-note epub | 32 | 72.33, 81.60, 74.38, 91.66, 111.59 | 75.79, 74.68, 89.38, 80.51, 93.14 |
| pdf with numbered citations | 1 | 66.09, 57.94, 47.44, 65.26, 66.45 | 74.46, 32.55, 59.16, 49.12, 33.34 |
| pdf with numbered citations | 32 | 45.41, 45.59, 48.05, 66.73, 47.97 | 354.15, 38.72, 43.95, 47.72, 54.93 |
| article with an embedded post | 1 | 669.99, 484.05, 308.06, 247.72, 249.49 | 449.79, 328.09, 260.16, 243.99, 237.27 |
| article with an embedded post | 32 | 260.46, 295.41, 301.00, 316.69, 663.32 | 272.50, 305.01, 360.56, 316.74, 274.49 |

the gate failed. the pdf missed once at 354.15 ms. all twenty article
reads exceeded 200 ms, including all ten single-owner reads. the article
read still pays for viewer-specific document composition on each request.
pr 2 stopped before client work. the receipts are
`footnotes/pr2/green/gate-*-32.json` in private nexus state on desktop.

### canonical text plan, 32 owners

lab `20261210-050626-e7aabc830956` on `desktop` measured the article
through the same api log. the map, mounted document and canonical text
plan all produced `g1:x1789a60143e7d4ca129f7f8c`. the api refused a
different x manifest at the same generation with `E_READER_CONTENT_CHANGED`.

| article owners | cold, ms | warm, ms |
| ---: | --- | --- |
| 1 | 63.01, 80.65, 64.52, 77.82, 90.09 | 96.74, 69.96, 93.83, 98.59, 108.74 |
| 32 | 111.95, 85.64, 79.13, 99.82, 83.13 | 96.87, 83.81, 76.83, 70.45, 79.14 |

the 32-owner pdf and large epub each had zero misses in 30 warm requests
in that lab. their maxima were 107.59 ms and 120.57 ms, respectively.
the gate is met for one owner on all four stand-ins across the runs above.
the earlier outliers remain recorded. receipts are in
`footnotes/pr2/green/gate-refresh-*.json` and `gate-canonical-identity.json`.

on the android 16 emulator on `desktop`, the final rested row and its
words appeared in the same measured frame in all ten samples. that
frame took 485.5–839.4 ms. the highlight press, which reads no note,
took 607.9 ms. the pane entrance outlasted 400 ms on both builds.
the desktop rested samples took 93.2–119.6 ms. receipts and the frame
measurement method are in `footnotes/pr2/{red,green}/journey-2-*-frame-pair.json`.

### final row candidate, 2026-12-10

macbook ran product commit `4276c0dda` in lab `20261210-104628-3e0bebd2d86d`.
the 150-note epub missed the server's 200 ms gate in 7 of 20 samples.
two of ten single-owner samples missed, with a maximum of 239.40 ms.
five of ten 32-owner samples missed, with a maximum of 465.22 ms.
the host reported load 32.65 on 18 logical cpus after the run. the cause of the misses remains open.
the 12,000-note stand-in passed all 50, at most 112 ms, including 30 warm
repeats. the pdf passed 50 at most 159.64 ms. the embedded article passed
20 at most 144.15 ms and refused both a changed manifest and a bare generation.

on desktop chromium in that macbook lab, the ten plain-entry rested presses
took 44.4–84.1 ms with zero row-to-words gap. the ten immediate presses
after an observed accepted map took 70.2–272.3 ms, and their requests
began 3.9–11.0 ms after the press. a separate pre-map press took 705.8 ms
while the map was still loading. the 12,000-note stand-in's ten held-word
reopens took 133.8–181.3 ms. the trace navigated through an apparatus URL,
so those are warmed reopens of the companion in fresh browser contexts.

the installed android 15 emulator showed the row and its words in the same
observed frame on ten presses. five of ten exceeded 400 ms. measured delivery
was 302.2–737.3 ms and the entrance animation ended at 617.1–1,408.8 ms.
one cold press started a request for the pressed owner 49.6 ms after the
press. the following warm witness counted that same request again in its
event list. both requests returned 200, with a same-publication reader reload
between them. `473083b6e` fixes that invalidation, with an exact red and green
transport case. the physical s22+ was unavailable.

the `473083b6e` installed replay had one qualified cold sample at 337.9 ms.
two real reader responses used the same publication identity and apparatus
stamp. the owner had already returned 528.6 ms before the press. the row and
words appeared together, with zero further requests for that owner. the
browser connection closed before the second sample.

the separate macbook lab `20261210-114551-87e4a7478313` passed all 20
requests on a fresh 150-note fixture, at most 59.96 ms. its same-database
profile measured 13.5–24.7 ms of service wall time for one note and 20.3–27.7
ms for 32. it also imported the
actual fitzgerald iliad and alter. the iliad had 26 owners, so the ordinary
and full-book samples used one and 26. all 20 met 200 ms, at most 59.09 ms.
its ten cold-entry and reopened presses reached the words within 51.70 ms.
alter returned 32 notes at 211.87 ms once in 20 server samples. its cold-entry
replay recorded two presses, at 385.6 and 267.1 ms, before the harness stopped.
the cold press included main-thread intervals of 222 and 75 ms.
the `473083b6e` rerun recorded 228.5 and 225.7 ms with zero extra owner reads.
its second browser context opened with the companion already visible, so it
could not supply another cold-entry sample.

close when the owner's real books meet the gate and journeys 2 and 3.
