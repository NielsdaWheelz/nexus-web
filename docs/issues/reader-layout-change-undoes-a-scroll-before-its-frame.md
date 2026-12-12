# a layout change undoes a scroll that comes before its frame

recorded 2026-12-12 on the kept-target branch, from its review. by reading; not injected. owner: the position's pr 2.

## problem

a layout change still puts back a place the port has left when the port moves between the layout invalidation and the frame that re-applies it. this breaks rule 11's last sentence in [the position](../reader-position.md).

`invalidate` stores the placement held at that moment (`scrollport.ts:202-205`). the port's next frame takes the layout branch and calls `reflow` with that stored placement (`scrollport.ts:185-187`). the measure that refreshes the held placement (`text/TextSurface.tsx:114-120`) runs in that frame only when nothing is held (`scrollport.ts:189-190`) or when the frame is not a layout frame. so if the port moves after the invalidation and before the frame, `reflow` finds the port away from where the positioner left it, retires the kept target, as it should, and then re-applies the placement from before the move (`position.ts:329-333`).

the window is open only to moves the reader does not count as input. a wheel, touch, key or scrollbar press calls `retireReflow`, which drops the stored placement before the frame (`scrollport.ts:217-221`), and the frame measures instead. a focus, scroll anchoring, browser find and a fling's coast after the last touch do not.

main did the same through its kept target, so the kept-target fix did not cause it.

## impact

a reader whose focus, find or anchoring moves the port in the same task as a resize, a step or a late face loses the new place and sees the old one. how often the two share a frame is unknown.

## evidence

none by run. the kept-target journeys stepped the type about two seconds after the focus scroll, never in its frame (`~/.local/state/nexus-web/reader/kept-target/`).

[a layout change during a fling](reader-layout-change-fights-a-fling.md) is the same staleness of the held placement, met there by momentum. a fix to how the held placement is kept likely answers both.

## how to inject

after a landing, scroll the port without input (set `scrollTop` from script, or focus a link off screen) and change the column's width in the same task, on desk and on the emulator, five runs a build beside main. it is reproduced if the frame's re-application writes the port back to the place before the scroll.

## resolved when

the injection runs on desk and on the emulator, and after the fix the port keeps the place it was moved to in every run, with the layout change answered there.
