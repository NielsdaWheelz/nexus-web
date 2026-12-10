# a scene break is guessed from its paragraph

**problem.** the sanitizer strips `class`, so a source's centred `* * *` arrives as a plain paragraph, and a book's form would indent it and the paragraph after it. the surface stamps `data-break` on a paragraph of at most 32 characters that holds only ornaments or white space ([the page](../reader-page.md), rule 5). the rule is a guess about how books mark a break.

**impact.** a break written another way is missed: an image, an empty `div` (which the renderer does not show at all), a row of full stops. a short paragraph that is only a dash is taken for a break and centred. either costs one indent.

**evidence.** none from the corpus: it was not on the machine when the rule was written. when the source gives an asterism followed by a white paragraph, the sanitizer emits the pair. the asterism hugs the preceding line and the white paragraph adds one blank line below it. see `~/.local/state/nexus-web/reader/page-6-forms/green/forms-book-solar-1440-0.png` from the first review.

**resolved when** the forms a break takes are counted across the restored corpus's books, the rule is shown to catch the common ones, its false positives are listed, and adjacent breaks collapse or an ornament has white above and below.
