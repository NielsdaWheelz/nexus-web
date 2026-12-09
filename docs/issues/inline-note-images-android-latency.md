# android inline image saves exceed 400 ms

the 12-million-pixel envelope awaits qualification. the owner kept 3 mib and 4096 pixels per side and approved a 12,000,000-pixel total for qualification. on the galaxy s22 the new limit refused the four-pixel-over png in 100.4 ms and saved the 4k chart within 297.6 ms. a 3 mib jpeg at 12,000,000 pixels presented its image and editable caret in 333.5 ms but acknowledged the save in 518.1 ms. the write lease arrived at 279.7 ms and the commit request left at 439.5 ms. measure all these times from the android picker callback.

reproduce on macbook with the detached rehearsal and owned handset. select the exact-limit png, jpeg, or webp from downloads. the `phone-area-34` run records the new envelope. the earlier `phone-prewarm-32-reconnect` run recorded 423.3 ms at the 4096 × 4096 png boundary. its `web-32` desktop replay passed 160 trials with a 376.1 ms maximum for durable saves.

resolved when the final desktop and handset builds pass every cold and warm row in the [qualification matrix](../inline-note-images.md) at 400 ms or less, including original pixels, editable caret and durable save. keep the release fenced until that result.
