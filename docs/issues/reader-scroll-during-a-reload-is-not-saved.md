# the reader drops a scroll that ends during a reload

the runtime drops a reading observation while the document is refreshing.
closing the window reports nothing, so a scroll that ends inside it is saved
only after another movement. leaving first loses the new place.

how long the window stays open after an open was measured in the equal-reload
runs in `~/.local/state/nexus-web/reader/equal-reload/`, on main `f93349192`
with and without the equal-reload fix. landing is the first state with
`restored: true` in a run's `data.events`; a window runs from a state with
`refreshing: true` to the next with `refreshing: false`. on the android emulator,
counting every window that closed after landing in the open journey:

- with the fix (`green/runs/verified-open-j1-00..11`): 18 windows in 12 opens,
  closing 295 to 2,348 ms after landing.
- without it (`red/runs/emulator-native-open-j1-00..12`): 21 windows in 13 opens,
  closing 336 to 2,986 ms after landing.

on desk chromium the same journey's windows closed 169 to 466 ms after landing
with the fix (`green/runs/verified-desk-j1-*`, 12 windows) and 243 to 611 ms
without it (`red/runs/desk-standalone-j1-*`, 13 windows). on the emulator a
highlight's window lasted 242 to 275 ms with the fix (`green/runs/verified-act-j2-*`)
and 204 to 274 ms without it (`red/runs/emulator-native-cost-j2-*`).

two reloads open these windows. the first observation of an embed target opens its
own window after landing in every open of a document with a linked embed: with the
fix, in all 12 emulator opens, 980 to 1,526 ms after landing; in `verified-open-j1-07`
it is refreshing from +1,040 to +1,333 ms. the first sync reloaded in 8 of those 12
opens: its window opened 1.1 to 1.3 s before landing in three, 274 to 1,978 ms after
it in three, and in two it arrived inside the embed's window and kept it open. the equality check runs when the response
arrives, so it does not shorten the window; the windows with the fix are no shorter
than those without it.

in the forced set of a second injection round, `~/.local/state/nexus-web/reader/unchanged-reload-inject-2/`,
run on the older main `f5500a661`, the place was saved within one second of the close
in 0 of 10 runs on that main and 0 of 10 under injection D
(`analysis/tables.md`, e3force emulator). D is the equality check this fix ships,
line for line. the committed fix ran no forced set. `injection-S.diff` held the place
in the runtime and saved it in 10 of 10. review rejected it because the progress port
owns unsaved places under [rule 9](../reader-position.md#rules). a place followed or
ruled inside the window could be overwritten by the older observation.

resolved when, in ten counted runs forced to finish scrolling in the window,
the place saved within one second of its close equals the observed reading
line's place. a place that arrives from elsewhere or is ruled inside the window survives.
if the document's identity changes inside the window, nothing from the old
document is saved.
