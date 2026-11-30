# lexical search response time on a small catalog

on macbook, the lexical resources request for `labneedle` took a median 818 ms
over eight warm, individually timed requests on a 28-occurrence disposable
catalog at `61df2196c`. the real route served an injected authenticated viewer
and local postgres. the measurement includes database admission, retrieval,
presentation and response serialization. setup, process startup, browser
transport and first visible feedback were outside the timer.

an interleaved trial removing two unused native fields and a name alternative
took a median 850 ms for the same response. combined samples ranged from 528 ms
to 1,177 ms on an active mac. the private evidence is
`nexus-cleanup-20261129/schema-ownership/keyword-fixture/compare.json`.
the full-search response exceeded 400 ms here. the first frontend response to
typing can arrive earlier through local or direct results.

on a fresh 27-occurrence mac catalog at `527ea2618`, the signed-in launcher
echoed `labneedle` and showed the search action by the next frame at 21 ms.
the first matching title appeared by the next frame at 827 ms. opening full
search showed its pane at 44 ms and the first matching title at 848 ms after
the click. lexical preview and full requests took 675 and 778 ms. a direct
title query for `fixture work` showed its first matching title at 308 ms.

the documents-only lexical route returned the same two results through the
signed-in web and instrumented api. five warm api reads took 506–873 ms
(median 672), with median stage times of 294 ms for indexed selection and
341 ms for presentation. the selected compact passages shared one authored
helper call. separate five-read runs measured 168 and 262 ms median for it.
see [the helper issue](authored-helper-spawns-per-read.md).

two private sql trials specialized the sole unfiltered workspace scope and
the absent frozen selection. applying both preserved every raw row and score
on this snapshot and reduced median statement time from 116 to 105 ms.
both add conditional paths to the query builder. mixed scopes can admit
catalogue-only readings, and frozen selections can admit individual passages.
the trial covered only the original fixture and scope. the launcher was timed
with the original query. the 10 ms statement difference explains little of
its 427 ms overrun.

resolve when the ordinary journey shows the first matching result within 400 ms
with equivalent rank, scope, evidence and activation. retain separate timings for
the local action, first matching result and full response. private evidence is
`nexus-cleanup-20261129/pr23/profile-run`.
