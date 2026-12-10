# capture conflict causes share one code

`E_RESOURCE_CONFLICT` identifies a stale acquisition fence, an occupied attempt/session id, and an owned busy transaction. no structured field separates these causes. a status alone cannot establish which cause occurred.

the hosted capture client uses generic refusal copy and explicit destination review. extension 1.2.0 no longer reviews: it rereads save-target and probes whether the write landed, then retries or takes a verdict from that independent evidence. no server prose is parsed. the extra requests remain necessary while the wire merges these causes.

the same edge code reaches library, collection and assistant commands. it does not prove that an object changed, remains present, or that an earlier unknown write failed. those owners need independent state evidence for such claims.

evidence: `python/nexus/services/users.py:48`; `python/nexus/services/media_source_ingest.py:341,351,358`; `python/nexus/services/media_upload_sessions.py:556`; `python/nexus/api/edge.py:97`; `apps/web/src/app/share/ShareCapture.tsx` failure projection and `apps/web/src/extension/background.ts` recovery classification.

resolved when the wire identifies the fence separately and both capture clients consume that structured distinction without unnecessary review. a wire change belongs to the book drop’s server phase.
