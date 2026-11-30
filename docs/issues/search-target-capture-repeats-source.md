# ranked link picker exceeds the first-result budget

at `4ca85c428`, the signed-in mac chromium picker met 400 ms for an article
title in three trials. the native passage missed in all three. each trial
reopened the library's link dialog. the clock ran from the input event to the
first animation frame with a visible enabled option.

| first ranked offer | trial 1 | trial 2 | trial 3 |
| --- | ---: | ---: | ---: |
| article title | 319 ms | 283 ms | 288 ms |
| native passage | 566 ms | 521 ms | 486 ms |

each first option matched the first streamed offer. all passage captures matched
the earlier 67-scalar rich capture under the new fragment id. keyboard selection
persisted the link through reload. the fixture used 15 visible articles, one
private article, release node 22.23.2 and a local deterministic embedding provider.
the shared host and separate runs preclude attributing the lower times to the
process change. [earlier mounted trials](https://github.com/NielsdaWheelz/nexus-web/blob/fb789a9ccc4bab4c964c1d677c6d5557f6ef18a7/docs/issues/search-target-capture-repeats-source.md)

in a separate passage trial on the same fixture, ranking took 147 ms, compact
hydration 102 ms and rich capture 171 ms. four serial native waits accounted for
221 ms within hydration and capture. source windowing took 1 ms and rich tree
construction 0.1 ms. the six ordinary trials spent 52–55 ms before fetch.

the final rank statement took 83 ms on the passage request. three separate
postgres replays of the same statement on the freshly seeded corpus took a
median 54 ms to plan and 6 ms to execute. the fixture had no stored vectors.

resolve when both searches meet 400 ms through the ordinary signed-in picker.
preserve rank, visibility, reading scope, existing-link identity and full
capture. a failure before the first verified offer leaves no selectable row.
a later item-local refusal leaves an earlier verified option selectable and
discloses the remaining failure. capture and scope each admit their own serialized inputs in phase
order, including the 10 mib per-item limit.

earlier measurements cover query planning, capture reuse and delivery of a
verified result while later proof continues. [previous investigations](https://github.com/NielsdaWheelz/nexus-web/blob/c0e1548b2270c0525483ab6fcb46fca507ad0063/docs/issues/search-target-capture-repeats-source.md)
