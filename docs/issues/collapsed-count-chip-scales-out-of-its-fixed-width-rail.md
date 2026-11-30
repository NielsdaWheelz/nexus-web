# The collapsed count chip scales out of its fixed-width rail

**Status:** historical rail chip retired; text-only scaling of the current count is unverified
**Origin:** Imports workspace cutover, Phase 6 chain W2 re-review, 2026-09-09
**Current area:** `apps/web/src/components/imports/Imports.module.css` (`.attentionCount`)

The navigation reauthor (#545, `00a5cac3a`) removed the right-anchored
utility chip. The collapsed rail now shows the account mark. The visible
attention count is in the account menu's Imports row. The measurements
below describe the retired rail layout.

## What is wrong

The collapsed rail is fixed px (`--navbar-collapsed-width: 48px`, a 20px glyph),
while the count chip inside it is sized in rem: `--text-2xs` (0.6875rem),
`padding: 1px var(--space-1)` (0.25rem), inside a footer padded with
`--space-2` (0.5rem). The chip is right-anchored to the link and grows leftwards,
so raising the document's root font size grows the chip while the link it is
anchored to narrows.

At a 16px root the widest chip (`99+`) measures 27x17 inside a 31px link, well
within the rail. Measured with a throwaway case at a 22px root
(`document.documentElement.style.fontSize = "22px"`), the same chip is 37x22 with
its left edge at x=-1 while the rail spans x=0..48 and the link has narrowed to
25px: the chip overflows its link and the rail clips it
(`.rail { overflow: hidden }`). Browser zoom is safe because px scales with it;
**text-only** scaling is not, and the spec's navigation rubric asks for legible
counts under zoom.

the former browser check measured only the default root font. its link-box
bound was tighter than the rail, but it did not cover text scaling.

## Historical prerequisites

A decision on which unit wins, which is a design call, not a local fix: making
the chip px removes text-scaling from the one number the chrome shows, and making
`--navbar-collapsed-width` rem changes a global token every rail consumer reads.

## Historical proposed fix

Preferred: express the collapsed rail's width (and the footer's padding) in the
same unit the chip is typed in, so the whole chrome scales together. Otherwise
clamp the chip's typography in px, since it lives in a px chrome — noting that
px typography removes text-only scaling from the one number this chrome shows,
which is why the unit is a design call and not a local fix. manually inspect
the `99+` chip with the document root enlarged and restore the setting afterward.

## Acceptance

With the rail collapsed, open the account menu at the default root font
size and at 22px. The capped `99+` count stays legible inside the Imports
row and the row still speaks the exact count.
