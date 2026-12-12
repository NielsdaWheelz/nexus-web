# the reader drops a scroll that ends during a reload

the runtime drops a reading observation while the document is refreshing.
closing the window reports nothing, so a scroll that ends inside it is saved
only after another movement. leaving first loses the new place. on the emulator,
the window extends 0.2 to 0.75 s past landing after an open and lasts 0.2 to 0.3 s
after a highlight.

in the forced set in `~/.local/state/nexus-web/reader/unchanged-reload-inject-2/`,
the place was saved within one second of the close in 0 of 10 runs on main and
0 of 10 with the equal-reload fix. `injection-S.diff` held the place in the runtime
and saved it in 10 of 10. review rejected it because the progress port owns
unsaved places under [rule 9](../reader-position.md#rules). a place followed or
ruled inside the window could be overwritten by the older observation.

resolved when, in ten counted runs forced to finish scrolling in the window,
the place saved within one second of its close equals the observed reading
line's place. a place that arrives from elsewhere or is ruled inside the window survives.
if the document's identity changes inside the window, nothing from the old
document is saved.
