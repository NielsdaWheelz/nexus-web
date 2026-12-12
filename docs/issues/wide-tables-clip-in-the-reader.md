# wide tables clip in the reader

**problem.** when a table needs more width than the reader column gives it, the unit's paint containment clips the extra width. there is no way to scroll to the clipped cells. the containment predates reader forms.

**impact.** a reader at phone width can lose table headings, values or entire columns.

**evidence.** `~/.local/state/nexus-web/reader/page-6-forms/green/forms-book-study-390-4-wide-table.png` shows the table of editions clipped at the right edge at 390 css px and step +4.

**resolved when** every cell of a wider-than-column table can be read at phone width.
