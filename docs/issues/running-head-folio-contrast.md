# running-head folio contrast

the specified faint folio ink is below 4.5:1 at its small text size on the light
reader page and in the press and study phone chrome. it can be hard to read.

source colours: `apps/web/src/lib/documentReader/documentReader.module.css`
defines light reader muted ink `#7a7468` on `#faf8f3` (4.37:1).
on phones, `.controlRow` is unpainted and the mobile `.chrome` paints
`--surface-canvas` in `apps/web/src/components/workspace/PaneShell.module.css`.
`apps/web/src/app/globals.css` gives `--ink-faint` on that canvas as
`#6f6f76` on `#0e0e10` in `dark` (3.87:1), `#7a7a80` on `#faf8f3` in
`light` (4.02:1), and `#8fa295` on `#15201b` in `elvish` (6.19:1).
ratios use srgb relative luminance. the dark reader pair exceeds 4.5:1.

the running-head direction explicitly requires faint folio ink. resolve by
approving muted ink for the folio, or revising the owning faint token palette.
resolved when small folio text reaches 4.5:1 in both page themes and all three
phone rooms, with the approved running-head hierarchy intact.
