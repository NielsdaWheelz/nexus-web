# a layout change paints a frame elsewhere

## problem

at rest, any layout change, a type step or a width change, can paint the new layout at the old scroll offset before the layout re-application restores the held place.

`setStep` writes `data-size` on the root synchronously (`lib/theme/size.ts:14-19`). the text surface calls `geometryChanged` from a react layout effect (`TextSurface.tsx:278`), or from its resize observer on a width change (`TextSurface.tsx:262`), and `scrollport.ts:175-196` schedules the reflow for the next animation frame. a rendering update that falls between the change and the re-application's write presents the new layout at an offset the reader did not choose.

## impact

the reading line can show another paragraph or go blank for one frame, seen on desktop chromium and on the android emulator. on the emulator at 7.40, a step up showed 7.23, seventeen paragraphs above, for about 160 to 200 ms. a step down left the reading line blank, about 7,600 px past the held place. a 48 px narrowing at 6.200 showed 6.199, the paragraph above.

## evidence

the injection runs are under `~/.local/state/nexus-web/reader/cold-open-inject-2/a/runs/`; the frame reads are each run's `trace.paint.changes`. in `emulator-reflow-00-V2.json`, the sampler read 7.23 at 61.8 ms after the step. the reflow began at 62.2 ms and wrote at 65.8 ms. first-step transients appeared on 4 of 20 first steps across the emulator's four non-base arms (V2 00, V2 01, V2x 02, V1 04; none in R-min). the closing step showed a blank frame followed by 7.40 on the emulator in base 01, R-min 01 and V1 02, and on the desk in `desk390-reflow-02-Rmin.json`. it precedes the arms' changes and is on main.

the cold-open fix's j4 round one, on the branch's first commit over main at `a42d3c661`, saw zero transient frames, including blanks, in six first steps on desktop and six on the emulator, three at 7.40 and three at 6.200 on each (`~/.local/state/nexus-web/reader/cold-open-fix/green/runs/`, `desk-j4-*` and `emu2-j4-*`). round two, on the tree merged with main at `c8e75bdb9` (`green/round-2/runs/`), saw zero in six first steps per device by the summary's rule, which counts a frame whose animation frame falls at or after the step. it has one ambiguous desktop sample, `desk-j4-deep-2`: a frame whose animation frame began 0.5 ms before the size write read 7.24 at the unchanged offset 26.9 ms after it, and the next frame re-applied and read 7.40. the method cannot tell whether that read was painted, because a frame's post-paint read can fall after later frames begin.

after the 48 px narrowing in j4 at the shallow place, all 9 emulator runs read 6.199 in one frame whose animation frame began 0.6 to 21.4 ms after the width change and whose read came 28.5 to 57.7 ms after it. that frame's offset is 158,283 px: not the offset before the change (145,711 px) and not the re-application's write (158,311.6 px), which came later. the 9 are 3 on main (`red/runs/emu-shallow-j4-shallow-{1,2}`, `red/runs/emu2-j4-shallow-1`) and 6 on the branch (`green/runs/emu2-j4-shallow-{1,2,3}`, `green/round-2/runs/emu2-j4-shallow-{1,2,3}`). main's files record only the frame timestamp, which is used there as the animation frame's start. desktop showed none.

## resolved when

on desktop and on the emulator, at a place main lands correctly, run ten type steps up, ten down and ten width changes. every painted frame from each change through its settle shows the held paragraph on the reading line. a blank reading line counts as a failure. the method must tell a painted frame from a layout read; the present sampler cannot.
