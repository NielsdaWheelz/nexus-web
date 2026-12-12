# a layout change during a fling fights it

recorded 2026-12-11 at `6ce325a19`, from the position's injection round. owner: an injection round of its own, then the position's pr 2.

## problem

when the layout really changes while a fling coasts, the base answers by writing the place it held against the momentum. a script write does not stop a fling on this webview, so the reflow and the coast pull the port back and forth until the momentum dies or the reflow gives up. the opposite arm, leaving the port alone once it has scrolled, which stops [the first-scroll undo](reader-phone-first-scroll-undone.md), makes no write and leaves the shift unanswered. neither is the behaviour to require. rule 11 says what a layout change must do; how to honour it during a fling is what is unproved.

## impact

a reader who steps the type size, or whose face or image arrives, during a fling sees the text tug against the fling for a second or two, and on the base the reader may report a positioning failure. with the other arm, deep in a long chapter, the reading place is lost by thousands of pixels.

## evidence

android 16 emulator, cpu throttle set to four (measured about 3.3), a type step during a fling, ten runs a build (`a/runs/emulator-T3-*` under `~/.local/state/nexus-web/reader/position-0-inject/`), and five undisturbed flings a build (`emulator-T3c-*`):
- the step was armed 150 ms after the last touch and fired 155 to 1,766 ms after it.
- base: one reflow per run, 2 to 12 writes (twelve is the loop's cap, `TextSurface.tsx:203`), over 1.1 to 2.6 s, the port up to 4,714 px from the target between writes. in 4 of 10 (02, 05, 07, 09) the reflow ran out its twelve attempts and settled `Unavailable` (`PositioningFailed`, `TextSurface.tsx:225`), which the navigator publishes as a failure. run 03 also made twelve writes and arrived on the last. the other six ended 2 to 41 px from where the paragraph stood at the step; the four failures ended 7 to 29 px from it.
- the other arm: no write. the paragraph ended 2,590 to 10,355 px below the line. these runs stepped at 136 to 143 thousand px into a 400-paragraph chapter, where the step shifts the text 9,915 to 10,597 px; near the top a step shifts it by tens of pixels (66 px at 1,046, from the desk's focus runs, unthrottled, `desk-T5-focus-*-B`, not the emulator's step).
- the undisturbed flings' "further 954 to 7,186 px" (ten runs, `T3c`) is distance left to one fixed end near 143,500 px, not ten fling lengths: every fling started from the same landing.
- in both builds, the fling's movement saved a new place (rule 8), as it should.

read, not run: for a change the app only observes (a face, an image, a viewport), the old layout cannot be measured once it has changed; the most the code knows is the last measured placement and the scroll since.

not known: how often a real layout change meets a fling; whether a late face or image behaves as the scripted step did (the probe called the step from script, not from a control a finger would have to touch); and whether shifting the port by what the layout moved, letting the fling run on, works. that design is untried.

## resolved when

a design is proved by injection, journey 9 of [the position](../reader-position.md#proof-and-delivery) gains a fling case with the tolerance that proof measures, and the case is green. the injection round comes before pr 2 is written; pr 2 builds what it proves.
