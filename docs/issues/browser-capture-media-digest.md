# establish retention of the media-level browser capture digest

`media.browser_capture_sha256` and its partial index once selected the oldest readable media with matching capture bytes. #910 removed that lookup. source admission and publication still write the field. no current application query was found to read it by value. the upload session records the capture's declared digest, the accepted attempt records the verified digest, and a materialized document file carries its source digest.

those records have different lifetimes. a historical media-level digest could be the only surviving evidence for a capture. source inspection does not establish installed equivalence. the field and its index remain intact.

resolve by identifying what provenance the product or its operator retains. if retirement is chosen, compare every retained media digest against attributable capture evidence, including superseded attempts and captures with missing session or file rows. preserve any unmatched fact before considering a cut. the old lookup is in `191ae4461^:python/nexus/services/media_upload_sessions.py`. current writes are in `python/nexus/services/media_upload_sessions.py` and `python/nexus/services/source_adapters.py`.
