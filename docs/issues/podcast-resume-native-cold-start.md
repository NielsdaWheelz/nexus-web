# qualify cold android chapter playback within 400 ms

on 2026-12-06 an exact candidate rehearsal on macbook reached the correct 1:30 chapter in media3 after 458 ms. the two-minute recording advertised one minute. the run overlapped workspace startup and observed the playing snapshot on a 50 ms polling loop. the account api logged two nearby player reads. that trace leaves the cause and the first precise playback time unresolved.

the instrumented repeat used the first playing callback, labeled account requests and timed source byte ranges. it reached the 1:30 chapter in 272 ms with one admitted native player read and the expected decoded duration. the earlier overrun keeps cold timing open for release.

close with a cold and already-open repeat on the enrolled signed handset. measure from the actual chapter press to the first correct decoded passage and record account admission, source delivery and first playing separately. include startup traffic and preserve every measured result. the [400 ms acceptance](../podcast-resume.md#acceptance) applies to each observation.
