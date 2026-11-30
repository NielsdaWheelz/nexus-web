# reader alignment repeats source-owner reads

status: open. area: reader map.

generic alignment batches compact item admission for canonical refs in the
requested reading. capture, admission and placement still run per ref.
incident graph reads now hydrate only the far item the map displays. historical
alignment still rechecks the exact edge and side, and proves placement of the
retained citation words independently of its display item. publication conflicts
leave an occurrence unavailable.

on a disposable macbook postgres fixture, the ordinary web map with twelve
generic spans on one owner went from 503 to 338 sql statements after compact
admission batching. a twelve-row incoming frozen-citation map went from 247
to 125 after selecting the display side. complete paired map outputs matched.
per-occurrence identity, attribution and bounded word reads remain.

after one warm-up on a shared apple m5 pro lab, five authenticated chromium
requests for the twelve-citation map took 1.40–2.02 s from fetch dispatch to
full json decode. response headers arrived at 1.40–2.01 s. all five exceeded
400 ms. this measures one route and workload. the fixed transport and auth
cost and the browser's first usable map frame remain unmeasured.

resolved when repeated owner reads stop growing per occurrence while current
and historical rows retain their extents, unavailable states, publication
checks and order. compare statement counts on the same fixture. separate fixed
route cost from evidence work and measure time to the usable map frame.
