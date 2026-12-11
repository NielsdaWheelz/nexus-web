# workspace poll delays a saved highlight's paint

the background `/api/imports/summary` poll can refresh `/api/me/workspace-presentations` during a highlight save. in the three overlapping 260 kb second-colour saves, the measured excess was 1.6–1.8 s in main pair 1, 0.8–0.95 s in branch pair 1, and 2.0–2.1 s in branch pair 2.

each excess subtracts the range of `usableMs` in the same build's unaffected pairs from the overlapping pair's `usableMs`. the android emulator traces and measurements are in `~/.local/state/nexus-web/reader/highlight-cost/green/round-5/`.

resolved when a paired replay with the poll overlapping the save and with it idle shows the foreground save and painted frame proceeding independently of the refresh.
