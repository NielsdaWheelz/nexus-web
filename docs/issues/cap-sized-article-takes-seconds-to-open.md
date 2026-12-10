# a cap-sized article takes seconds to open on desktop

with a signed-in chromium profile, publish the 2,095,294-byte article from the [find reproduction](cap-sized-article-find-can-stall.md) as one reader unit. close other reader panes, restart chromium, and open the article. measure the end of the reader response and the first animation frame with the article visible.

on the desktop lab, the median from response end to first frame was 7,737 ms at `821835309` and 7,803 ms at `7f804b7ae`. one cpu profile per build sampled about 2.5 and 3.1 seconds in dom text and range work, and 2.9 and 3.7 seconds in canonical chunk provenance. the raw profiles are in the `coordinates-2` evidence under `red/review-base-paired/` and `green/review-qualified/`.

reader coordinates pr 5 owns replacing those walks. resolution requires the same article to reach its settled, usable place within 400 ms from open, as [reader position rule 14](../reader-position.md) requires. repeat on desktop and on a handset with a saved place away from the start, and record the time to that place and the response-end-to-first-frame interval separately.
