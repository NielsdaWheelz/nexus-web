# a reload re-applies a restored reader's old arrival

problem: entry delivers `InspectSource` for every restored pane whose current
href carries an arrival (`?loc=`, `#fragment-`, `#highlight-`, …): the store
seeds `pendingPaneEntryDeliveryByPaneId` from `sourceTargetFromHref` of each
initial pane (`apps/web/src/lib/workspace/store.tsx:176-182`). a reader that the
user has since scrolled is moved back to the arrival on every reload, over its
durable reading position.

impact: every reload of a workspace with a located reader. exposure on the
0292-era backup (count-only census, 2026-10-21): 5 current `/media/` visits
with arrival params and 3 with a hash, across 6 rows.

the owner decided this in [position rules 5 and 6](../reader-position.md#rules).
only a fresh entry address offers a boot activation. the position owner records
consumption in the history entry. a restored visit comes back in place.

on 2026-12-10, the macbook apparatus replay at `5acf20f75` opened and marked
the correct column. after the close press, reload showed the column again.
boot minted a fresh `Open` delivery and the previous in-memory claim was
gone. the trace receipt is under
`~/.local/state/nexus-web/apparatus/5-arrival/reload-5acf20f75/`.

resolved when a fresh deep link lands once, a reload preserves the saved
place and closed connections pane, and a new explicit press follows again.
verify the same sequence through the handset's incoming navigation.
