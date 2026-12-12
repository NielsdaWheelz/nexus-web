# a media's language is the source's free text

**problem.** `media.language` is written as the source gives it, cut to 32 characters: an epub's `dc:language` (`epub_ingest.py`), a video's snippet, a feed, the enrichment model. nothing checks that it is a language tag. `English`, `eng` and `en_US` can all be stored.

**impact.** the reader sets it as `lang` on a document's text ([the page](../reader-page.md), rule 6). an invalid tag misnames the text to assistive technology and to any future hyphenation.

**evidence.** in `~/.local/state/nexus-web/reader/page-6-forms/green/forms-hyphenation.json`, `English` is stored as written. it is not a registered language tag. in that pre-hold run at 390 px, the book computed `hyphens: auto` and broke no words.

**owner.** the writers. each should store a canonical tag or nothing, and one migration should bring the stored rows to the same form. a reader-side check would leave the stored language invalid.

**resolved when** every writer stores a tag that `Intl.getCanonicalLocales` returns unchanged or stores null, and the stored rows are converted once.
