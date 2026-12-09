# android inline image saves exceed 400 ms

the owner kept 3 mib and 4096 pixels per side and approved a 12,000,000-pixel total for qualification. on the galaxy s22 the new limit refused the four-pixel-over png in 100.4 ms and saved the 4k chart within 297.6 ms. the first 12-megapixel replay saved a 3 mib jpeg in 518.1 ms. the later `phone-priority-36b` replay removed two waits in the javascript queue. fifteen of sixteen png, jpeg, webp and rotated jpeg trials saved within 368.2 ms. one warm png reached the bridge in 174.0 ms, finished validation in 430.4 ms, showed pixels and a caret at 643.1 ms and acknowledged durability in 737.0 ms. measure all these times from the android picker callback.

reproduce on macbook with the detached rehearsal and owned handset. select the exact-limit png, jpeg, or webp from downloads. `phone-area-34` records the first 12-megapixel replay. `web-34` recorded 206 desktop timings with a maximum durable save of 275.8 ms before the lab timed out opening the next workspace. the earlier `web-32` desktop replay passed 160 trials under the old pixel limit.

resolved when the final desktop and handset builds pass every cold and warm row in the [qualification matrix](../inline-note-images.md) at 400 ms or less, including original pixels, editable caret and durable save. keep the release fenced until that result.
