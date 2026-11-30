# passive player tabs receive the full queue on engine notifications

the web lock holder publishes its entire queue index on each engine notification. a passive tab reuses the manifest object for the same queue and revision after the broadcast has already cloned its entries.

on 2026-11-29, two authenticated chromium tabs played a real episode on a shared m5 pro mac. four five-second windows used queues of 512, 10,000, 10,000 and 512 distinct entries through the normal playback-session endpoint. 10,000 is the admitted limit. each window was followed by six relative seeks from the passive tab.

| entries | entry records received per window | sampled passive renderer allocation (megabytes) | p95 sender-to-first-read | seek press to changed passive frame (12 seeks per size) |
| ---: | ---: | ---: | ---: | ---: |
| 512 | 9,728–10,752 | 15.1–16.7 | 1.9–9.0 ms | 11–33 ms |
| 10,000 | 200,000 | 54.3–54.9 | 14.9–16.0 ms | 18–37 ms |

the chromium allocation sampler used a 16,384-byte interval and included collected objects across the entire passive renderer. concurrent labs shared the mac. the transfer cost grew with queue length. every observed seek gave visible feedback within 400 ms.

a proposed queue-id/revision reference could lose a final pause. the owner answered a resync while playing, then paused. the paused reference's lock check finished before the earlier full reply. with resync already pending and no matching entries, the receiver dropped the pause and kept playing on screen after the last message. a bounded tla+ model reproduced this ordering. older open tabs also misread the new index variant. isolating messages by release while sharing the audio lock would strand their passive controls.

keep this open. resolve when a measured reduction in receiver work preserves late observation, the final state after reordered lock checks, occurrence identity, ownership handoff, and controls in already-open tabs. compare input-to-frame timing and allocation on the same queue sizes.
