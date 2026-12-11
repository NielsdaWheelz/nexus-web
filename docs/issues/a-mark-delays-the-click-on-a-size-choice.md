# a mark delays the click on a size choice

**problem.** with one yellow mark on the chapter, the time from pressing a text-size choice to its click reaching the page roughly doubles on the android emulator. the main thread is idle in that gap and no traced event fills it. the traces cannot tell the test harness's delivery of the release from the browser's routing of input when a mark is present.

**impact.** if it is the browser, a reader on a phone with a mark in the chapter waits about 60–100 ms longer for a size change to start. that comes out of rule 8's 400 ms: on the marked 260 kb chapter main's first correct frame had a median of 324.1 ms forward and 287.7 ms reverse, against 221.2 and 198.8 ms unmarked, and one marked main reverse took 400.5 ms.

**evidence.** android 16 emulator, webview 133, 260 kb chapter of ordinary prose, one yellow mark on paragraph 24, main `3585638eb`, five samples per cohort. press to click took a median 157.0 ms against 61.1 ms unmarked going forward, and 119.3 against 55.9 ms in reverse. click to first correct frame was 164.1 against 164.5 ms forward. the parent of the highlight fix, `fb49e4117`, shows the same delay with a mark (108–161 ms), so that fix did not cause it. the press and release were driven by playwright's `page.mouse.down()` and `page.mouse.up()` over cdp, not by `adb shell input`. the split per sample is in `~/.local/state/nexus-web/reader/page-6-forms/green/review-5/attribution-click-split.log`, the phase attribution in `attribution-main-260.log`, the parent pairs in `regression-marked-260.json` beside them, and the traces in `~/.local/state/nexus-web/reader/page-6-forms/red/review-5/` (`timed-M-*`, `timed-MY-*`, `timed-MPY-*`) and `green/review-5/` (`timed-NY-*`).

**owner.** none yet.

**resolved when** the cause is named, and either it is the harness, shown by a hardware tap or another input path giving equal press-to-click times marked and unmarked, or the delay is removed.
