# qualify cold android chapter playback within 400 ms

on 2026-12-06 an exact candidate rehearsal on macbook reached the correct 1:30 chapter in media3 after 458 ms. the two-minute recording advertised one minute. the run overlapped workspace startup and observed the playing snapshot on a 50 ms polling loop. the account api logged two nearby player reads. that trace leaves the cause and the first precise playback time unresolved.

the instrumented repeat used the first playing callback, labeled account requests and timed source byte ranges. it reached the 1:30 chapter in 272 ms with one admitted native player read and the expected decoded duration. the earlier overrun keeps cold timing open for release.

on 2026-12-07 the signed samsung on `733a92acc` played the correct 1:30 passage. the actual touch-dispatch bracket and lossless android output put the cold start between 1205 and 2115 ms. its only account `/player` request took 667 ms on the predecessor api while startup requests were in flight. a warm timestamp reached the correct passage with a 519 ms upper bound. a warm chapter-list seek reached it within 327 ms. read-only postgres plans measured 18 ms apiece inside the point-admission and descriptor statements. these plans leave most of the cold delay unaccounted for. source first-byte timing remains open.

the second cold attempt reached the same passage in 779 to 1509 ms, with a 440 ms api request. the surrounding host sample showed cpu stalls and no api memory pressure or cpu quota throttling. the sample covers concurrent work. the point-read patch removes two recursive authorization queries per successful open and retains the old http results on macbook postgres. [prerequisite repair](https://github.com/NielsdaWheelz/nexus-web/pull/1215)

close with a cold and already-open repeat on the enrolled signed handset. measure from the actual chapter press to the first correct decoded passage and record account admission, source delivery and first playing separately. include startup traffic and preserve every measured result. the [400 ms acceptance](../podcast-resume.md#acceptance) applies to each observation.
