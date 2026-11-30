# popup ships unreachable route glyphs

the capture receipt’s js still defines 32 drawings. four render in the popup:
the library trigger, checked membership, locked library and uncertain change.
the shared chooser also supports creation and mixed selections, both unreachable
for a single item with creation disabled. the remaining 26 belong to routes
and resource schemes. the receipt works; their cost is package weight.

at `7abe4fb9a` the normal firefox build produced a 335,322-byte popup chunk
(104,201 bytes with gzip -9) and 34 drawings. removing the unused host stage
and its providers leaves 310,178 bytes (96,866 gzip) and removes its dismiss and
disclose drawings. firefox showed all four receipt drawings across confirmed,
locked and uncertain placements. the bundle still includes `scroll`,
`file-text` and `nexus-lectern`.

`lib/panes/paneRouteModel.ts` retains no rendered export in the popup, but its
top-level route table reads destination labels and resource drawings, then
compiles every route. both pane context consumers and the native-client recents
dependency reach that table. moving just one import leaves the others.
separating the route table’s construction in a disposable build still shipped
22 drawings through other registries.

verify with `node scripts/build-extension.mjs` from `apps/web`. count the
drawing constructors in the emitted popup js and exercise confirmed, locked and
uncertain placements in firefox. close when the package carries only the
drawings the receipt can show and hosted route and scheme presentation agree
with the current application.
