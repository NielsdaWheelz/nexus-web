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

resolve with a ranked mounted journey that reaches a first usable row within
400 ms while preserving eligibility, order, bounded continuation and rich
exact targets for offline linking. shared capture work needs per-candidate
outcomes consumed in rank order, or an explicit decision to change refusal
precedence. verify refusals before and beyond the paging boundary, same-owner
duplicates and exclusions, and exact reading-scoped rich linking.
