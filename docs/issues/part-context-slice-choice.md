# overlapping part and note slices give one mark different context

when a note crosses a part's cut on the same fragment, the picker's passage key takes context from the first containing slice. quote capture uses the body slice for the overlap. the scoped reader uses the widest containing slice, which also governs excerpt clipping. the first and widest choices both predate coordinates pr 3 at `a1940a88d`.

reproduce with the fragment `outside ref pre beta tail cut post note end OUTSIDE`. the part body covers `[8,29)` and its retained reference admits the footnote at `[12,43)`. for `beta` at `[16,20)`, the body gives `ref pre` and `tail cut`. the scoped reader gives `pre` and `tail cut post note end`. the capture's body scope currently has no match for the note-only word `post`.

both sets of context place the overlap. no visible failure is proved. if a client mints a passage identity from the scoped reader's context, the same passage could have two ids.

resolved when the contract specifies the first containing slice in scope order, with the body before its notes, and the picker key, `quote_capture` and scoped reader give the same context for `ref`, `beta` and `post` on this fixture.
