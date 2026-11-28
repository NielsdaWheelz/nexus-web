# android can mark an incomplete reading copy downloaded

the native transfer extracts the signed response with `ZipInputStream`. an
empty body or a short html body can yield zero entries without throwing. after
obtaining the cursor, `OfflineStore.publish` marks the staging directory ready
without checking for `reader.json` or a pdf’s required `document.pdf`. the shelf
then offers a copy it cannot read.

the empty and html cases were checked with openjdk 21. no such response was
observed on the phone that showed highlights when opening an epub from the
library. that symptom was reproduced separately with a ready epub in the index.

resolve when incomplete acquisitions fail before publication, an invalid
existing copy offers recovery, and valid downloads still open offline.
