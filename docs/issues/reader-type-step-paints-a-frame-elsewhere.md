# a type-size step paints a frame elsewhere

## problem

at rest, a type-size step can paint the regrown text at the old scroll offset before the layout re-application restores the held place.

`setStep` writes `data-size` on the root synchronously (`lib/theme/size.ts:14-19`). the text surface calls `geometryChanged` from a react layout effect (`TextSurface.tsx:278`), and `scrollport.ts:175-196` schedules the reflow for the next animation frame. a rendering update between the size change and the write presents the new layout at the old offset.

## impact

the reading line can show another paragraph or go blank for about 160 to 200 ms on the android emulator. at 7.40, a step up showed 7.23, seventeen paragraphs above. a step down left the reading line blank, about 7,600 px past the held place.

## evidence

the injection runs are under `~/.local/state/nexus-web/reader/cold-open-inject-2/a/runs/`. in `emulator-reflow-00-V2.json`, the sampler read 7.23 at 61.8 ms after the step. the reflow began at 62.2 ms and wrote at 65.8 ms. `emulator-reflow-01-base.json` and `emulator-reflow-01-Rmin.json` show a blank frame followed by 7.40 on the closing step. the transient appeared on 4 of 15 first steps across the emulator's non-base arms and on the closing step on main. it precedes the arms' changes.

the cold-open fix's j4 saw zero transient frames, including blanks, in six first steps on desktop and six on the emulator, three at 7.40 and three at 6.200 on each. the frame reads are in `~/.local/state/nexus-web/reader/cold-open-fix/green/runs/` under `desk-j4-*` and `emu2-j4-*`.

## resolved when

at a place main already lands correctly, run ten type steps up and ten down on the emulator. every painted frame from each step through its settle must show the held paragraph on the reading line. a blank reading line counts as a failure.
