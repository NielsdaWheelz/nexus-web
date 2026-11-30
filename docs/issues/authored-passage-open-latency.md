# opening an indexed annotation exceeds 400 ms

in a signed chromium run on the local release stack, opening an exact annotation
chunk and span from the desktop launcher took 546 and 444 ms from click to the
requested route and marked words. the same note operations took 291 and 334 ms.
the first exact-reference lookup in the fresh page took 1,473 ms. three subsequent
lookups took 134–241 ms. these are individual timings, not percentiles.

reproduce with a published multi-window annotation and note. open each second
chunk and span by its exact ref. measure lookup admission separately from click
to the matching route and complete marked range. resolve when both fit 400 ms on
the supported reader, with location, admission and rendering measured separately.
