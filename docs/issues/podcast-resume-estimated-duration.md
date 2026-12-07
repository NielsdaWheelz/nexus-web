# a short feed estimate can truncate a chapter start

android clamps an explicit start to descriptor duration during installation. the browser can wait for the decoder. a listener tapping 1:30 in a two-minute recording advertised as one minute can hear 1:00. this is a source trace awaiting end-to-end reproduction. [android](../../apps/android/app/src/main/java/app/nexus/android/playback/NexusPlaybackService.kt#L613) · [browser](../../apps/web/src/lib/player/browserEngine.ts#L426)

use spoken time markers. hear 1:30 on both clients with the short estimate, and verify an out-of-range request stops at the actual two-minute end without a false natural-end action. record the old and new result. [pr 1](../podcast-resume.md)

the candidate reached 1:30 on the first playing snapshot in chromium and media3 with a 1:00 feed estimate and two minutes of decoded audio. seeking beyond the actual end left the queue entry selected, and replay began at zero. the physical signed-handset audio check remains open. [installed qualification](podcast-resume-installed-cutover.md)
