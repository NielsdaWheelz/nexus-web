# reload before workspace metadata save

lab `20261113-061648-5bf68ae90a13` on `89b3b14ab` observed two Imports panes
(one selected, one unselected) after closing details and immediately reloading.
`merge-smoke-native.json` and `merge-smoke-chromium-failure.txt` retain the failure;
the pre-reload saved binding was not captured. separate material views are legal.

the inferred hazard is stale layout on reload before metadata acknowledgement:
workspace metadata waits for 200ms between edits and starts an async
pagehide flush; `model.ts:97-124` retains saved panes and appends an unmatched
incoming material view. these owners predate lit rule; causation is unproved.

sigla recurrence at `41c99d124`, run `20261117-141010-b0d0bb50b404`: all four
chromium/firefox `w3` repetitions restored the wall and its focused show, then an
immediate reload retained the saved show and opened the incoming scoped index in
a new active pane. the first trace reload starts about 32ms after back, within
the save debounce. the old pane id therefore cannot identify the reloaded index.
this narrows the timing evidence; it does not establish the save boundary's cause.

resolve with a controlled save hold: compare immediate reload against reload
after actual local-binding acknowledgement, checking pane identities, selection
and collapsed details. do not replace the boundary observation with a sleep.

a later hosted check isolated two other causes of stale local metadata. a held
server mirror blocked a subsequent local pane edit, and reader-column measurements
restarted the edit debounce. local and mirror writes now advance independently.
the matched control reopens the same pane id and size after its local commit.
the original duplicate-pane sequence still needs its immediate-reload comparison.

apparatus reproduced the save boundary at `49cdde0f1` on 2026-12-10. in a
1368 px column, the inspector close was visible and reload started about
2 ms later. the last pre-close workspace write and the first post-reload
write both contained the open inspector. the first post-reload write preceded
the document-map response by over a second. the address repainted and all
six remote rows were inactive. the saved workspace restored its old column.
the trace is under `apparatus-browser-focused-49cd/column/arrival-artifacts`
in the private macbook evidence directory.

the apparatus close-and-reload case passed at `b13266584` on 2026-12-11.
the outgoing local save was held before its transaction, and the replacement
document restored the collapsed inspector with the same pane identities.
the other browser cases checked acknowledged saves, copied tabs and a newer
tab's committed layout. evidence is in the macbook
`apparatus-pinned-b13266584/workspace-reload` rehearsal.

the imports and sigla duplicate-pane cases above still lack a reproduction
that holds their outgoing save and observes the restored pane identities and
selection. they remain open here.
