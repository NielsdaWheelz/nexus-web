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

resolve by timing first meaningful feedback and the lexical result separately
on the same supported public search journey. attribute any budget miss to its
owning stage and verify the repair on the same workload with equivalent results.
