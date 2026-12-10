# the desk: inputs and rooms the lab did not observe

problem: the desk (`docs/desk.md`, built 2026-12-10) was proven in lab chromium
with a mouse and keys, in the press room, and once in the study. these were
not observed, and must not be described as observed:

- touch: the 250 ms hold that starts a spine or header drag, the 44 px spine
  and its always-visible close under `(any-pointer: coarse)`, a hybrid device.
- a screen reader's speech. the accessibility tree was checked (a toolbar named
  `Shelved panes` owning its spines, `{name}, shelved`, twins with their detail
  and `pane i of n`); what a reader says of `aria-owns` was not heard.
- forced colours, reduced motion, and the solar room.
- the 150 ms fade itself, and that a load does not blink: no case samples
  opacity. both rest on reading the code.
- firefox and webkit. the row, the spine's `writing-mode`, the container query
  and `inert` slots ran in chromium only.
- the frame cost of re-dividing the row through the nav's 200 ms width
  transition, and with heavy pane bodies. the two timed presses (a spine, a
  companion) drew their first frame in 40 to 163 ms on light fixture panes,
  and one spine press took 312 ms on a loaded host.

impact: unknown. none is a known defect.

resolved item by item: delete a line when the thing has been watched on a real
device or browser and behaves as `docs/desk.md` says, or when a defect found
there has its own record.
