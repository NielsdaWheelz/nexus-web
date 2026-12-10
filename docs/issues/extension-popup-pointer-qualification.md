# qualify native wheel delivery in the book-drop popup

trusted pointer activation and typing were observed in the former receipt.
its library chooser and reviewed removal controls are gone in extension 1.2.0.

wheel qualification remains open. the slip and drop now share `.popup`, with
`max-height: 560px` and `overflow-y: auto`. five moving rows are shown, but
refusals never fold, so this surface still scrolls. the old list's failed native
wheel delivery does not qualify or condemn this surface.

evidence: `apps/web/src/extension/popup.module.css` and `popup.tsx`. the earlier
headless webdriver wheel action returned success without delivering a wheel
event. on 2026-11-04 the owner chose to continue headless; visible/native desktop
verification was declined. status remains `not_run`, owner-deferred.

resolved when an ordinary trusted wheel event reaches the actual popup and
changes its scroll position, with the slip's controls still usable. keyboard
scrolling or javascript scrolling does not substitute. desktop access requires
new scoped approval. establish delivery without geometry changes or a product
seam. the separate waiver of the signed extension's installed smoke check does
not expand desktop approval or qualify wheel delivery. the stopped oracle
remains prohibited in
[its own record](extension-lost-answer-oracle-stopped.md).
