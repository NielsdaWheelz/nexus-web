# installed composer nudge exceeds its paint target

on macbook, product revision `be196d761` and lab `20261209-012103-b3fa8f4af15f`,
the arm64 android 15 emulator's webview 124.0.6367.219 took up to 289.1 ms
after a cold start and 321.1 ms in a warm document to paint a composer
ramp key adjustment. every sample met the 400 ms bound. the 100 ms aim
was missed. the corresponding browser maxima were 32.5 ms and 30.9 ms.

evidence is `talkback-06/attempt-01/paint-android.json` in the macbook
[verification directory](../generation-imprint.md#verification-record).
the fixture uses `home` or `end` on the focused range. after observing the
new effort in an animation frame, it records the following frame. attribute
the delay on the installed path and repeat the five cold and five warm
samples to verify the fix.
