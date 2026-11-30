# ranked link picker exceeds the first-result budget

on `73058c5fc`, all six signed-in mac chromium trials exceeded 400 ms from the
last input event to the first frame with a visible, enabled result.

| first ranked offer | trial 1 | trial 2 | trial 3 |
| --- | ---: | ---: | ---: |
| article title | 561 ms | 437 ms | 464 ms |
| native passage | 918 ms | 778 ms | 669 ms |

the first enabled option matched the first streamed offer every time. the
passage was the same 67-scalar article fragment on all three searches, with
its full rich capture. the fixture contained 15 visible articles and one
private article. the backend used release node 22.23.2 and the deterministic
local embedding provider. another lab ran on the same mac. the fixture and
host load differed from earlier runs, which prevents a causal comparison.

resolve when both searches meet 400 ms through the ordinary signed-in picker.
preserve rank, visibility, reading scope, existing-link identity and full
capture. a failure before the first verified offer leaves no selectable row.
a later item-local refusal leaves an earlier verified option selectable and
discloses the remaining failure. capture and scope each admit their own serialized inputs in phase
order, including the 10 mib per-item limit.

earlier measurements cover query planning, capture reuse and delivery of a
verified result while later proof continues. [previous investigations](https://github.com/NielsdaWheelz/nexus-web/blob/c0e1548b2270c0525483ab6fcb46fca507ad0063/docs/issues/search-target-capture-repeats-source.md)
