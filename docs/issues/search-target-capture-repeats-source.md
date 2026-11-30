# ranked target search repeats native passage capture

status: open · area: resource target search / captured evidence

mac rehearsal at `808b592ff` (2026-11-29), through the ordinary typed link
picker. two titles and one unique exact passage returned in rank order.
repeated and private passages were absent. the first enabled row reached a
frame opportunity 1.65 s and 1.61 s after the last key, against the 400 ms
budget. the two browser trials spent about 202 ms in debounce, 1.38–1.43 s
on the request, and 10–27 ms from response to the frame opportunity.

in a separate instrumented trial, ranking took 187 ms, initial item hydration
128 ms, and three serial native capture calls 776 ms. the latter includes
694 ms in source excerpt work. 93 sql calls took 417 ms in total across the
profiled stages. embedding took 8 ms with the deterministic local provider.
the 15-media fixture establishes the delay and its cause locally. real
provider cost and representative workload timings remain unmeasured.

owner-read reuse reduces standalone availability reads without changing any
ordered body, refusal or continuation in the paired postgres rehearsal. the
case with a direct media owner ranked after its own native passages used six
standalone owner reads before and one after. two owners reached only through
native passages used six before and two after. rich native capture still runs
per traversed candidate.

the standalone passage-owner check now reads resource admission directly. on a
synthetic catalogue, an exact article’s owner took one sql statement
instead of six; three owners on the mixed ranked page took three instead of 18.
the owner of an immutable x passage still went through its stored capture
admission. the 24 paired registered responses and refusals matched.

a separate mounted chromium trial on the new fixture took 9.84 s from the
filled-input event to an observed enabled frame after wire assertions, with
concurrent macbook rehearsals. it measures neither the earliest enabled frame
nor a paired before/after latency on this fixture.

source-derived constraint. `search/pickers.py:_targets` already filters
candidate presence and exact reading before capture. exact words, locator and
owner established by evidence resolution can also drive uniqueness and anchor
identity. rich capture changes the excerpt, but can refuse format, scope,
canonical correspondence or capacity. the picker currently skips only
not-found. a traversed candidate's refusal can therefore precede owner
visibility, ambiguity, exclusion or deduplication. a candidate beyond the
accepted prefix cannot affect the answer. the existing batch excerpt helper
raises by phase; running it eagerly or dropping ineligible passages early
would change error precedence.

a paired 15-article mac rehearsal traversed 11 native candidates. six distinct
full requests produced six rich captures. five repeated across fragment, chunk
and evidence-span rows. the picker now borrows an already-held excerpt only
when reading, fragment, selection and bounds match in its single snapshot.
each candidate still proves its own words and location. native helper starts
fell from 44 to 24. all eight checked responses or refusals matched the old
implementation in the same postgres snapshot, including a real structural
refusal before and beyond a page boundary.

on two signed-in chromium page loads per build, the first enabled option reached
an animation frame 7.51 and 7.44 s after the final input before, and 5.20 and
6.50 s after. the same direct media title appeared first, with seven results
and a deterministic local embedding provider. these measurements on a shared
mac remain well over 400 ms. different intervals in one fragment still scan
the source separately.

at `0d5b5b259`, a postgres rehearsal grouped six distinct selections from
three reading/fragment pairs on a 15-article corpus. all six rich excerpts
matched. capture alone took 2,973/2,765 ms singly (24 helper starts) and
685/693 ms together (six starts). this batch contained only successful
selections. it establishes no precedence for refusals.

with those six proven excerpts supplied in advance in the same snapshot,
the ordinary ordered picker still took 958/780 ms and 247 sql statements
to return the same seven rows. an unknown interior-caption selection still
refused. these backend times exclude query embedding, pool admission, http,
input debounce and browser rendering. that statement counter recorded totals only.

a later trace found 110 of 265 statements repeated the scoped passage lookup
for three fragments, four chunks and four spans. capture now uses hydration's
full proof for that viewer and reading. the same seven-row page took 155
statements. the compact preview can omit words and authored excerpt structure.
all 14 paired responses or refusals matched, including a contained reading
with the same offsets as its source and an immutable x capture. this measures
backend work. the first enabled frame still needs a mounted timing check.

the mounted picker now exposes a verified target before later proof finishes.
on the same signed-in synthetic catalog, time from the last input event to the first
enabled browser frame fell from 5,394 to 413 ms for a matching title and from
1,676 to 980 ms when only a passage matched. a separate run on the preceding
candidate observed 396 and 1,036 ms. the final observations both exceed 400 ms.
one enter accepted the early title while a later native proof was held. a later
structural refusal preserved the earlier choice and disclosed the remaining failure.

a later same-snapshot comparison supplied only the independently verified native
excerpt. the first passage improved from 1,156 to 610 ms (two signed-in requests
per condition), still above 400 ms. two ordinary traced reads spent 271/323 ms
ranking, 182/280 ms on compact hydration and 569/539 ms on full capture. the
compact preview launched one native process, the full capture four. final timed
host load was 26–30 on 18 logical cores. these are local synthetic observations.

on an analyzed synthetic catalog with 211 chunks and 36 stored vectors, using the
existing workspace membership reduced the final rank statement from 101 to 84 ms
and the sum of rank database calls from 162 to 131 ms (medians of nine trials).
these times exclude the provider, passage proof and browser.

at `2f373892f`, a mac rehearsal ran the backend on node 22.23.2. the signed-in
browser enabled a title in 307 and 384 ms and a passage in 561, 678 and 548 ms. each
passage needed four helper processes. a later same-snapshot comparison reused
the existing readable x-capture set during ranking. the final statement shrank
by 21,590 bytes and its median paired wall time fell by 7.8 ms over 18 pairs.
the browser samples preceded this sql change and used a local embedding provider.

resolve when title-first and passage-first queries reach an actionable target within
400 ms on a representative signed-in fixture. preserve the original ordered rank,
visibility, scope, existing-link identity and complete rich capture. single-user
and real-provider timing distributions remain unmeasured.
