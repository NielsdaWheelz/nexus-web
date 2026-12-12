# pencil awaits a live webkit reader check

macbook playwright webkit 27.2 drew the exact dotted rule at .28 em when
the highlights were registered over laid-out text. dotted paint was
136 pixels at row 66, against the solid control's 266 pixels at row 59.
the earlier inline-registration probe drew neither underline nor the
background control. chromium, firefox and android webview drew the
dotted rule as well.

resolved when the reader registers one pencil over a placed citation in
webkit, paints the rule in every room, and removes its paint and hit area
when its last visible facet switches off.
