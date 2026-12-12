# phone sheet admission can outlast 400 ms

the measured main build used `components/ui/ActionMenu.tsx` for phone admission. the integrated cutover uses `components/menus/MenuHost.tsx` for both doors.

on android 16 at 412 css px with webview 133, a phone sheet can mount with
its body unusable for more than 400 ms. reproduce by opening the reader
pane's more-actions sheet on main or the contents sheet from the running head.

real adb taps measured time to visible body in ms on main and on the
restored running head. cold starts on first open after opening the reader.
warm reopens in the same reader. receipt starts at the capture-phase click.

| sheet | event | receipt | samples past 400 ms |
| --- | ---: | ---: | ---: |
| main more actions, cold | 983.2 | 896.8 | 1 of 1 |
| main more actions, warm | 234.1–497.7 | 224.9–487.7 | 2 of 4 |
| contents, cold | 587.6–744.6 | 577.7–735.3 | 5 of 5 |
| contents, warm | 198.0–230.1 | 188.6–221.8 | 0 of 5 |

in the separate trace pass, both builds armed the 150 ms timer through
`initialFocus → settleMobile` and re-armed it through a `ResizeObserver`
callback. what resized is unidentified. the trace observed steady geometry
for the head, controls envelope, reader port and visual viewport, and a
steady port offset. the traces' body timestamps are later observations
from that pass. the table uses the timed admissions.

the raw stacks, viewport and load measurements are in
`~/.local/state/nexus-web/reader/running-head/red/part-one/main-tap-measurements.json`
and `~/.local/state/nexus-web/reader/running-head/green/followup/contents-door.jsonl`.
the cutover's downloaded-reader replay covers visibility after keyboard
closure. [signed menu proof](../menus.md#proof-and-delivery)

at `1da3c5f05`, signed chromium touch runs measured one initial and five
warm opens per door in each of two reader visits. all 24 were usable in
the first sampled frame. contents took at most 46.3 ms and more at most
31.0 ms. both visits opened contents before the first more sample. see
macbook `menu-running-head-green-1da3c5f05/browser-running-head`.

both installed runs at the same revision passed on api 35 with webview
`124.0.6367.219`. all 24 opens were usable in the first sampled frame.
contents took at most 21.9 ms and more at most 18.5 ms. the first more
sample followed the contents sequence. see macbook
`menu-running-head-green-1da3c5f05/native-b-running-head`.

the separate `menu-running-head-cold-more-1da3c5f05` run opened more as the
first menu in both fresh signed browser visits. both were usable in the
first sampled frame, with a 28.3 ms maximum. an android launcher error at
guest boot blocked the installed run before input. the retry
`menu-running-head-cold-more-prebuild-1da3c5f05` built the same product
before boot and verified both installs against that apk digest. both first
opens were usable in the first sampled frame, at 80.4 ms and 87.8 ms. owned
device and runtime cleanup passed, and all 48 output hashes reopened.
both doors on the android 16 handset remain open.

resolved when the body of a phone sheet is visible within 400 ms of the tap
on every sample.
