# the phone running head adds a full restyle on chapter open

on a sectioned megabyte epub at 412 css px, the installed android 16 emulator app opened the chapter with one 4,893-element style update on `4cb1a7a97` and two on `fb49e4117`, which includes #1250. the section navigation group was visible only on the latter build. two interleaved pairs each reproduced the count on cold and warm opens.

the second full update took 469–470 ms of renderer thread time on cold opens and 418–421 ms on warm opens. total thread time in full style updates rose from a median 444 to 931 ms cold and from 390 to 814 ms warm. the paired traces and `running-head-summary.json` are in `~/.local/state/nexus-web/reader/highlight-cost/green/round-8/`.

on `fb49e4117` the second update is a style recalc forced inside a `requestAnimationFrame` callback in the authenticated shell's chunk, 1.9–2.5 s after the first. the traces carry no invalidation tracking to identify the mutation.

**resolved when** the running head still appears and preserves the reading position, with one full reader style update on cold and warm opens of the same fixture.
