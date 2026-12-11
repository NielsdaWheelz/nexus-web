# three reader transitions restyle the whole text

showing an inspection, dismissing a selection and saving a first mark each restyle the megabyte chapter on both builds. each full pass begins after the measured input and is separate from the paint attribute write, which restyles a paragraph.

on the android 16 emulator, showing the inspection and dismissing the selection each restyled 4,898 elements. the first-mark save counted 4,954 elements in its full update. the full passes took 136–163 ms of recalc thread time on the named gate build and 396–477 ms on `fb49e4117`. the cause of the full pass is unresolved. see `~/.local/state/nexus-web/reader/highlight-cost/green/round-8/full-update-counts.json` and its `bench-*.trace.json` traces.

resolved when each transition restyles a number of elements independent of the amount of text, or the cause is named and owned by another record.
