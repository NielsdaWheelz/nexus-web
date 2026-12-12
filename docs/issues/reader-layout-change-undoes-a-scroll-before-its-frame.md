# a layout change undoes a scroll that comes before its frame

recorded 2026-12-12 on the kept-target branch, from its review. by reading; not injected. owner: the position's pr 2.

## problem

a layout change still puts back a place the port has left when the port moves between the layout invalidation and the frame that re-applies it. this breaks rule 11's last sentence in [the position](../reader-position.md).

`invalidate` stores the placement held at that moment (`scrollport.ts:202-205`). the port's next frame takes the layout branch and calls `reflow` with that stored placement (`scrollport.ts:185-187`). the frame does measure, through `change` (`position.ts:335, 339`), but only after `reflow` has chosen what to re-apply from the placement stored at invalidation (`position.ts:333`). so if the port moves after the invalidation and before the frame, `reflow` finds the port away from where the positioner left it, retires the kept target, as it should, and then re-applies the placement from before the move (`position.ts:329-333`).

the window is open only to moves the reader does not count as input. a wheel, a touch move, a reading key (the arrows, space, page up and down, home and end) or a scrollbar press calls `retireReflow`, which drops the stored placement before the frame (`scrollport.ts:217-221`), and the frame measures instead. a focus, scroll anchoring, browser find and a fling's coast after the last touch do not.

main did the same through its kept target, so the kept-target fix did not cause it.

## impact

a reader whose focus, find or anchoring moves the port after a layout change is noticed and before the next frame loses the new place and sees the old one. how often that happens is unknown.

## evidence

none by run. the kept-target journeys stepped the type about two seconds after the focus scroll, never in its frame (`~/.local/state/nexus-web/reader/kept-target/`).

[a layout change during a fling](reader-layout-change-fights-a-fling.md) is the same staleness of the held placement, met there by momentum. a fix to how the held placement is kept likely answers both.

## how to inject

the window runs from an invalidation to the next frame. a type step (`text/TextSurface.tsx:279`) and a pane reorder (`components/workspace/WorkspacePaneCanvas.tsx:114`, `scrollport.ts:21-25, 81`) invalidate in the task that makes them. a width change does not: it reaches `invalidate` only through a resize observer (`text/TextSurface.tsx:263-265`, `scrollport.ts:76, 198`), which the browser delivers after the frame's animation callbacks, so a script scroll in the same task is measured by its own frame first and the observer then stores the fresh place. this ordering is by reading. so, after a landing, scroll the port without input (set `scrollTop` from script, or focus a link off screen) in the same task as a type step, or in a task after a resize observer on the column has delivered and before the next frame, on desk and on the emulator, five runs a build beside main. it is reproduced if the frame's re-application writes the port back to the place before the scroll.

## resolved when

the injection runs on desk and on the emulator, and after the fix the port keeps the place it was moved to in every run, with the layout change answered there.
