# workspace poll delays a saved highlight's paint

the background `/api/imports/summary` poll can refresh `/api/me/workspace-presentations` during a highlight save. when that work lands inside the save, the painted frame can arrive 1.7–1.9 seconds later on both main and the highlight gate branch.

the 260 kb second-colour traces on the android emulator show the overlap in main pair 1 and branch pairs 1 and 2 under `~/.local/state/nexus-web/reader/highlight-cost/green/round-5/`.

resolved when a paired replay with the poll overlapping the save and with it idle shows the foreground save and painted frame proceeding independently of the refresh.
