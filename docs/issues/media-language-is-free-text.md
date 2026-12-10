# a media's language is the source's free text

**problem.** `media.language` is written as the source gives it, cut to 32 characters: an epub's `dc:language` (`epub_ingest.py`), a video's snippet, a feed, the enrichment model. nothing checks that it is a language tag. `English`, `eng` and `en_US` can all be stored.

**impact.** the reader sets it as `lang` on a document's text ([the page](../reader-page.md), rule 6). a value that is no tag names no language to the browser: a phone does not hyphenate that book, and a screen reader keeps its own voice. nothing breaks.

**owner.** the writers. each should store a canonical tag or nothing, and one migration should bring the stored rows to the same form. the reader should not check: a check there would hide the writers' fault and still not hyphenate the book.

**resolved when** every writer stores a tag that `Intl.getCanonicalLocales` returns unchanged or stores null, the stored rows are converted once, and a book whose source says `eng` hyphenates on a phone.
