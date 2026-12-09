# arrow keys on a retained rate skip its nearest stop

found by source reading on 2026-12-08 at `ecb19f703`; not reproduced at runtime.

`PlaybackRateEditor.tsx` places its range at `nearestRateIndex(value)`. a retained
rate off the ladder, such as 1.33×, therefore rests at 1.25×. arrow-left moves the
range one index and sends 1×. `stepRate(1.33, -1)` in `lib/player/playbackRate.ts`
says the step below is 1.25×: the first stop strictly past the actual rate. the
editor and the stepping rule disagree for every retained rate whose nearest stop
lies in the direction of travel.

impact: one key press skips a stop. only rates saved before the ladder existed are
affected. pointer and touch are not.

the shared ramp in [the imprint](../generation-imprint.md) keeps this behaviour:
its range rests at one stop and cannot stand between two.

resolved when a key from a retained rate lands on the stop `stepRate` names, in
both directions, or the owner accepts the skip.
