# ingest

ingest turns a source someone points at (a url, a file, the page in front of them, an email, a podcast transcript) into a media's content, durably: an acceptance is never lost, the work runs in the background, and a failure is visible with the recovery that can still help.

owners (`python/nexus/services/`): `source_types.py` (the vocabulary, a leaf the supervisor reads), `source_attempts.py` (the attempt rows, their enqueue, the recovery policy and `media_source_supersessions`), `media_source_ingest.py` (admission: url accept, embedded children, transcript requests, retry, refresh, repair), `source_runner.py` (the `ingest_media_source` job), `source_adapters.py` (acquisition per source type), `source_publication.py` (the fence, progress, terminal failure and the job's queue hooks), `email_ingest_service.py` (email configuration, receipts and admission), `media_upload_sessions.py` (upload sessions), `source_targets.py` (exact saved-source identity and frozen target admission), `extension_sessions.py` (the extension bearer). routes: `api/routes/media_sources.py`, `api/routes/media_uploads.py`, `api/routes/email_ingest.py`, `api/routes/extension_captures.py`, `api/routes/extension_sessions.py`. clients: `apps/web/src/lib/imports/ingest.ts` (the web's url and upload protocol, and the menu's `requestSourceRefresh`), `apps/web/src/extension/` (the Firefox capture), `apps/web/src/app/share/ShareCapture.tsx` (the Android share page).

## concepts

- **attempt chain.** a media's `media_source_attempts` rows, ordered `attempt_no desc, created_at desc, id desc`; the latest controls source work and recovery; x body selection belongs to its capture binding. status runs `accepted → queued → running → succeeded | failed`; an attempt born for a known source is born `succeeded` or `failed`, mirroring its media. the payload carries source facts: `ingest_purpose`, `request_reason` (transcripts), `storage_path` (a browser packet/file or an email body), `article_id` (the expected identity of an independently acquired native x article), `source_binding` (verified article identity and nullable media/latest-attempt target), `base_reader_generation` and verified type/size/hash on every browser input and `capture_id` on a synchronously accepted complete x capture. x author-thread attempts additionally carry explicit nullable `capture_input`, `parent_source_attempt_id` and `extension_source`; ordinary settled reuse requires the latest acquisition to have succeeded, even when a failed refresh retained a readable copy. quoted captures use their occurrence's queue job, without child media or a source attempt.
- **supersession.** a run whose source another media already holds settles onto that winner, transfers CURRENT holdings/placements through `library_entries.transfer_current_media_references`, and claims its own media for teardown. loser-only entries keep their id, position and timestamp; duplicates keep the winner id/position and earliest timestamp. winner removal markers survive; loser suppression carries unless the winner was independently readable before transfer. suppressed viewers gain no default holding. a redirect locks affected viewers before media and libraries. a current lectern pin keeps its row and slot. an existing winner keeps its own row and the duplicate slot closes. publication transfers current rows. `media_source_supersessions(source_attempt_id, media_id, created_by_user_id)` keeps every loser attempt's destination and original actor, including a failed acceptance whose retry found the winner. supersession mappings die with the winner; logical x revision aliases and captures have their own retained lifetime. url retries resolve this mapping before answering a still-present loser; another actor's id is refused. historical mappings with unprovable ownership retain null and refuse replay. the same mapping records a user url join, with `is_url_join` distinguishing it from a superseded execution. a join starts no processing attempt or history event and confers no extension replay. the mapping owns current destination identity, not historical processing outcome.
- **successor.** same-source recovery after `a` has the id `uuid5(a, "successor")`. every same-source recovery admission (retry, refresh, system repair) creates exactly that row, so a request that already landed finds its own effect. a newly confirmed browser replacement instead owns a fresh attempt through its upload receipt; it is not an api recovery successor.
- **identity.** youtube video, readable x thread, standalone logical x post, native x article and an exact web url use their owning deduplication rules: their admission takes one advisory lock per source identity (I12), then reuses the media that source already became (a web article whose `canonical_url` is the normalized url and that is not in teardown; a redirecting url, or an article in teardown, is found only by the run, which supersedes). owned retained ordinary imports also reuse an exact original url while their canonical key is null; an active match refuses a fresh admission with 409 `E_SOURCE_IMPORT_ACTIVE`, as does any different x thread attempt already in flight; failed x work retains its existing recovery instead of accepting a fresh save; multiple matches require selection. ordinary url receipts follow current source provenance; a capture-input receipt retains its original attempt and media ids independently of current destination availability. email identity belongs to the owner’s retained receipt, described below.
- **recovery.** one policy over the latest attempt: an in-flight attempt whose exact job is dead offers repair; a failed attempt its creator can re-acquire offers retry (a native X source whose refresh failed keeps its readable copy, so its media stays ready and the retry is still offered); a same-source-terminal error, or a stored source whose bytes are gone (`E_SIGN_UPLOAD_FAILED`, `E_STORAGE_MISSING`), offers nothing. refresh is offered and admitted by one predicate (`source_refreshable`): the creator's settled source on a ready or failed media with no such restriction. every rule reads the attempt's `error_code`.
- **run.** the job marks the attempt running, keeps a detached snapshot, acquires with no transaction open, then settles: the url families publish through their owners (web article, youtube, podcast transcription) and the runner mirrors the media's outcome; files, browser articles and X sources are prepared here and published in the runner's terminal transaction (native X positions follow canonical source generations and explicit unresolved-position adoption). only catalogued terminal codes settle a failure, each a typed refusal no retry changes (a lost stored source never comes back; a publication its store refuses, `E_RESOURCE_CONFLICT`, refuses again), at once; anything else re-raises to the job runtime's failure disposition. a held job leaves its source attempt unfinished; podcast transcript failure settles at dead-letter.
- **upload session.** bytes go browser -> storage directly (Vercel caps bodies at 4.5 MB) and become media only after the server verifies them. the client mints the session id; the intent (kind, filename, content type, size, origin `LocalFile | BrowserCapture{source_url, sha256, source_binding}`) never changes. local uploads keep a destination draft; their confirmation freezes the removal fence and destinations. browser captures always acquire into personal all, with separate later placement edits. every create of an unpublished, unrejected session advances its generation: a new staging path `uploads/sessions/<id>/<generation>/` and a fresh five-minute url, so a failed PUT is answered by creating again, never reported. confirm copies the current generation's staged object to a fresh candidate under `media/<candidate media>/candidates/`, verifies size, content type, sha-256 and the file signature (or the strict article packet), then publishes once. a deterministic refusal (`E_SOURCE_INTEGRITY`, `E_INVALID_FILE_TYPE`, `E_FILE_TOO_LARGE`, `E_CAPTURE_TOO_LARGE`) settles the session `Rejected`; only removal remains. Imports derives its state set-wise (`UPLOAD_SESSION_DERIVED_STATE_SQL`): `Published`, `VerificationFailed`, `CapabilityExpired` (the url lapsed with no publication: Retry upload picks the original file and creates again) or `AwaitingBytes`; local uploads keep `upload:<session id>` after publication. browser captures use `media:<id>` after publication; an unpublished bound capture uses its target media, and an unbound one its upload session.
- **x thread identity.** `x_source.x_thread_matches` owns proved primary holders and unresolved unpublished matches, including frozen capture inputs and logical aliases. ordinary acquisition prefers published holders; extension lookup considers both sets and refuses distinct matches. the query carries facts, not acquisition authority.
- **browser acquisition.** lookup matches exact normalized requested/final urls and published capture provenance, native article ids, or proved x thread membership. only unreadable thread admissions match an attempted permalink. normalization preserves queries and drops fragments; ambiguous sources refuse. a readable match is retained through absolute default-library inclusion without a source attempt. an unreadable match is overwritten on the same creator-owned media, preserving placements and authored evidence. create/confirm repeat identity lookup under source/media locks and require the frozen latest attempt. completion of that same attempt is allowed; a newer attempt refuses. confirmation stamps the current reader generation as the replacement base. source pins and epub publication guards remain binding.
- **capture input.** every accepted browser attempt owns immutable candidate path/type/size/hash and `source_binding`; confirmation never changes the current `MediaFile`. workers prepare those bytes, then atomically publish file/body, title/credits, provenance and source success. captured file metadata replaces source-owned values, including absent authors; untitled files use `Untitled PDF` or `Untitled EPUB`. ordinary import metadata keeps its supplemental policy. the prior reader survives failure. old workers lose the latest-attempt fence, including dead-letter callbacks. shared stored-source retry/refresh stamps a new reader base while reusing the original bytes.
- **extension operation.** the background owns one unresolved mutation in memory; closure detaches presentation. unknown writes retry the same identity, bytes and guards. known conflicts never rebase silently. only credentials persist across restart. source extraction, page pinning, popup admission and saved controls are owned by [extension capture](extension-capture.md).
- **share page.** `/share?text=` uses the document intake to admit links and native shared files into all. an actual native manifest permits arrival admission; browser/main links and plain text require a press. plain text uses the authored capture owner and retains its date and note id through retries. [sharing](sharing.md) owns the presentation and native handoff.
- **email message.** an authenticated inline mime body enters personal all. `email_ingest_receipts` uniquely owns `(owner_user_id, message_key)`: sha256 of `message-id\0` plus normalized message-id, or `raw-mime\0` plus the complete raw bytes. a nullable media pointer means permanently suppressed. removal detaches that pointer in its guarded transaction; physical teardown detaches remaining pointers. named-library unfiling does not suppress. receipts retain only identity for the account’s lifetime; generic media/provider fields carry no private digest. duplicates never file, store or enqueue again. candidate body storage occurs once outside the database transaction; a viewer-locked serializable admission commits receipt, media, attempt, holding and job together. unused objects belong to the existing sweep. sender and outer sent date are private attempt provenance, never author credits or publication dates.

email availability is one validated configuration resolver shared by ingress and `/me`: secret, owner uuid and canonical ascii receiving address are all required. only that owner sees the address; configuration availability makes no delivery-health promise. mime selection validates part/depth limits, excludes attachments and nested messages, then uses standard-library html/plain body semantics. attempts store closed `EmailSourcePayload{storage_path, provenance}`; provenance is `{sender_name, sender_address, sent_at}`, with explicit nullable name/date. stored-source recovery preserves it. the worker permanently rejects only declared content/size errors; all operational and malformed responses throw. this establishes application disposition, not smtp deferral. activation and paired worker releases belong to [the release gate](../issues/release-email-import.md).

## native x articles

`x_client.lookup_x_carrier` inspects the submitted post before any thread search.
article metadata plus one unambiguous official expanded article url identifies a
native `article:<id>` child; a missing article field is qualified absence only
on that lookup. `x_article_inspections(thread_media_id, carrier_post_id)` owns the
current observation. no row is uninspected; null `article_id` is a negative; a
known id with null `article_media_id` means the child was deleted. discovery,
child admission, destination assignment and enqueue commit under the root
attempt's fence. thread enumeration and child acquisition then run independently.

the child has source type `x_article`, the carrier post as `provider_target_ref`,
and its expected article id in the attempt payload. it rechecks identity through
the official api. `article.plain_text` publishes as literal escaped prose with
an explicit api-text notice: original formatting/media are absent and completeness
is unverified. no body, malformed body or teaser-only responses fail
`E_X_ARTICLE_BODY_UNAVAILABLE`; identity drift fails `E_X_ARTICLE_IDENTITY_CHANGED`.
each settles independently and permits explicit later retry. direct article urls fail
400 `E_X_ARTICLE_POST_LINK_REQUIRED` before admission, asking for the article's
post link. the native provider id alone dedupes articles; their
verified link is `canonical_source_url`, leaving the generic canonical url key
unclaimed. verified browser captures share native identity from birth; incompatible older snapshots cause explicit identity conflict, never conversion or duplication.

`x_article_sources(media_id, source_attempt_id, completeness)` owns current-body
provenance. prepared native publication commits it with body, metadata, reader
generation, attempt success and reindex admission. failed/pending attempts cannot
relabel an existing copy. after browser publication, api retry/refresh and stale
api publication refuse. extension adds retain readable browser copies; failed/pending unreadable copies admit new browser input.

the extension resolves before extraction. `/i/article/<id>` names the article;
`/<username>/article/<id>` names its carrier. a local verified association or one
official lookup outside the transaction resolves the latter. status urls use
author-thread ingestion, never DOM post capture. direct verified article capture
creates `provider=x`, `provider_id=article:<id>` with a browser source attempt;
publication writes `XArticleSource` without inventing a carrier or tweet.
native child discovery shares its identity lock and reuses that media. an older
non-native snapshot with the same verified identity refuses native attachment.

capture publication owns literal authored text. article previews derive from
`x_article_inspections` for the authorized reading thread and exact captured
revision, without native `document_embeds` rows. their caption/source link never
enters canonical text or indexing; the current occurrence binds the card. only
direct submitted-carrier lookup admits an article; secondary posts and edit discovery never enqueue
additional articles. an edited carrier cannot inherit an older revision's card.
the submitted revision's independently admitted child remains a related import
when edit resolution advances the displayed post; that relationship does not
transplant its preview onto the newer revision.
main's native publisher proves thread membership, retains canonical post ids,
reparents inspections before loser teardown and owns source-generation changes,
positions and annotation identity. no aggregate-thread replacement path remains.

a re-add files all linked children, including failed ones, without retrying them.
uninspected carriers and explicitly deleted children require fresh discovery on
that write. reads never resurrect children. ordinary x url admission refuses a fresh command while work is active; exact accepted-uuid replay stays read-only. extension source admission instead owns a fresh attempt and supersedes unreadable pending work. no duplicate capture conversion or merge is performed.

## contracts

http (`Data{data}`; the web reaches them under `/api`):

| route | request | answer | retry rule |
|---|---|---|---|
| `POST /media/from-url` | `{id, url, expected_removal_revision, destinations:[library_id]}` | 202 `{import_ref, media_id, source_attempt_id, created, processing_status}` | `id` is the client's attempt id, a version 4 uuid (successor and system ids are version 5, so a client never names one): a surviving own receipt answers identity without acquisition or filing effects, regardless of submitted guards; another user's id is 409 `E_RESOURCE_CONFLICT`; a fresh acquisition or join must pass the frozen removal fence and destination authority atomically; a stale fence is 409 `E_RESOURCE_CONFLICT`; an appended destination compares no library order. the viewer lock serializes an account's acceptances; one that waited behind another retries on a fresh snapshot, and six attempts lost to contention are 409 `E_RESOURCE_CONFLICT`, so clients send one at a time. a fresh join of an active video or canonical article records its own accepted id and actor against the existing media in the same transaction as filing. replay preserves later unfiling and returns that id, with `created=false`. `created` is true only when the answered attempt is this request's and its media's first |
| `GET /media/source-attempts/{source_attempt_id}` | none | `{source_attempt_id, media_id, import_ref, settled}` | read-only canonical destination under current media visibility. the requested attempt id is retained; `settled` follows the current destination's latest source attempt, including after supersession, because a retry or refresh can find a different holder. unavailable or invisible is 404 `E_IMPORT_NOT_FOUND`. processing outcomes belong to Imports |
| `POST /media/{id}/retry` | `{expected_attempt_id}` | 202 `{media_id, source_attempt_id, job_id}` | the expected attempt's successor exists: 202 with it; a stale expectation: 409 `E_RESOURCE_CONFLICT` with `current.attempt_id`; nothing to retry: 409 `E_RETRY_NOT_ALLOWED` |
| `POST /media/{id}/refresh` | `{expected_attempt_id}` | 202 `{media_id, source_attempt_id, job_id}` | the expected attempt's successor exists: 202 with it; a stale expectation: 409 `E_RESOURCE_CONFLICT` with `current.attempt_id`; the expected run still in flight answers itself; a settled refreshable source gets a successor (a native X article first keeps its readable copy published); otherwise 409 `E_RETRY_NOT_ALLOWED` |
| `POST /media/{id}/repair` | `{kind: "Source", expected_attempt_id, expected_job_id}` or `{kind: "Search", expected_revision, expected_job_id}` | 202 `SourceRepair` or `SearchRepair` | the same attempt (revision) and job, no longer dead, is the repair that landed; stale: 409 |
| `POST /ingest/email` (public to session auth) | raw mime ≤2 mib; `X-Nexus-Wire`, `X-Nexus-Email-Recipient`, `X-Nexus-Email-Signature` | 200 `{outcome: accepted \| duplicate, media_id: uuid}` or `{outcome: suppressed, media_id: null}` | hmac-sha256 over `UTF8("nexus-email\n" + revision + "\n" + canonical_recipient + "\n") \|\| raw_mime`; full recipient must match configured owner address. fixed size bound while streaming, then authenticate before mime/receipt reads. 400 `E_INVALID_REQUEST` invalid sender/mime/inline body; 413 `E_SOURCE_TOO_LARGE`; 401/403 authentication/recipient; 426 wire; 503 `E_EMAIL_INGEST_UNAVAILABLE` invalid optional configuration or `E_DATABASE_BUSY` contention. other failures retain ordinary error handling |

uploads and captures (`Data{data}`; the web under `/api`, the extension under `/api/extension` with its bearer and `X-Nexus-Wire`, 426 on another wire):

| route | request | answer | retry rule |
|---|---|---|---|
| `POST /media/uploads` | `{id, kind: pdf \| epub, filename, content_type, size_bytes, library_ids}` | `UploadRequired{import_ref, session_id, generation, upload_url, content_type, expires_at}` \| `Published{import_ref, session_id, media_id, source_attempt_id, created, current_placements}` \| `Rejected{import_ref, session_id, code}` | the same id and intent: an unpublished, unrejected session advances its generation; a settled one answers as settled. another intent: 409 `E_UPLOAD_INTENT_MISMATCH`; another user's id: 409 `E_RESOURCE_CONFLICT`. refusals before any write: 400 `E_INVALID_FILE_TYPE`, `E_FILE_TOO_LARGE` (the server's limit), `E_INVALID_REQUEST` |
| PUT `upload_url` | the exact bytes, only `Content-Type`, no credential | storage's 2xx | before `expires_at`; a failure is answered by creating again |
| `POST /media/uploads/{session_id}/confirm` | `{generation, expected_removal_revision, destinations:[library_id]}` | `Published` | a surviving published receipt returns identity and current placements at any generation, without applying new choices; an unpublished stale fence: 409 `E_RESOURCE_CONFLICT`, with bytes reusable until expiry; expired: 409 `E_UPLOAD_CAPABILITY_EXPIRED`; a stale generation: 409 `E_UPLOAD_GENERATION_STALE`; no bytes: 400 `E_STORAGE_MISSING`; a recorded rejection: its 4xx again; confirmation lock timeout or retry exhaustion: 503 `E_DATABASE_BUSY`, retaining the frozen command; storage down: 500 `E_STORAGE_ERROR` |
| `DELETE /media/uploads/{session_id}` | none | 204 | absent is done; published: 409 `E_UPLOAD_ALREADY_PUBLISHED`. the account removes its own session of either origin |
| `GET /extension/save-target` | `source_url` | `{source, target, item, expected_removal_revision}` | exact read-only identity; missing source attempt on unreadable media and ambiguous sources refuse |
| `POST /extension/sources` | `{id, url, expected_target, expected_removal_revision}` | `FromUrlOut` | x status only; a fresh id owns a fresh attempt; exact replay reads its receipt |
| `GET /extension/sources/{source_attempt_id}` | none | `SourceAttemptOut` | current authorized destination, including supersession; never acquisition |
| `POST /extension/captures` | `{id, kind, source_url, filename, content_type, size_bytes, sha256, source_binding}` | upload answer union | frozen target or checked absence; no destinations or manual repair discriminator |
| `POST /extension/captures/{session_id}/confirm` | `{generation, expected_removal_revision}` | `Published` | same upload generation and target; receipt replay precedes current checks |
| `DELETE /extension/captures/{session_id}` | none | 204 | unpublished session cleanup only; published is 409 |
| `POST /auth/extension-sessions` (account) | none | 201 `{id, token, created_at}` | a new token per call; the extension keeps the last |
| `GET`, `DELETE /auth/extension-sessions/current` (bearer) | none | `{user_id, email, display_name, limits}`, 204 | a revoked or unknown token is 401, which the extension reads as revoked |

[extension capture](extension-capture.md) owns the firefox package, authentication,
activation, one-click save and receipt controls. the article packet remains one
utf-8 json object in fixed order (`url, base_url, title, content_html, source_html,
byline, excerpt, site_name, published_time`), at most 4 mib; source html is at most
64 kib. `decode_article_packet` is its strict decoder at verification and processing.

the web carries the returned `source_attempt_id` in an accepted url's media route. it resolves that acceptance before mounting a reader, then replaces the route with the settled canonical media. identity settles when the latest source is terminal or its exact job is dead: no admitted execution can still move it. this says nothing about content usability. explicit repair, retry or refresh can reopen identity work. waiting and failed reads retain a route to Imports. post-save placement resolves current settled identities, including stopped work; an active source's view-import action opens the in-progress list rather than selecting a provisional media.


an upload receipt stores its publication time, original media and original source attempt together. the attempt must belong to that media. historical sessions may share an attempt. a retry or supersession never rewrites a surviving receipt. hard teardown deletes receipts for the removed media.

published upload `current_placements` is the canonical named placement snapshot,
including removal revision, or null when the media is removed/unavailable. it
reports current state rather than proving the submitted choices applied. source
and upload receipts ordinarily share media lifetime: normal hard teardown deletes
them. the sole exception is an actor-owned succeeded `x_post` attempt whose entire
payload is `{capture_id:<uuid>}` for a retained capture, with no job and a finish
time. this synchronous capture acceptance retains its original `media_id` as a
historical target after physical media deletion. replay first checks the same
actor, client attempt id and exact capture payload, then returns the original
accepted capture, target, created flag and ready outcome. it performs no current
media lookup, acquisition, destination write or resurrection.

all attempt creation requires an existing media row held `FOR KEY SHARE` through
commit; `source_attempts.create_attempt` owns this rule because the historical
target column has no media foreign key. ordinary attempts, supersessions targeting
the removed media, processing history and published upload support still undergo
their existing teardown. thereafter upload confirmation is 404; a url submission
without a surviving receipt must pass its original frozen removal guard before any
effect. no replay ledger or durable command journal is introduced. storage/provider i/o
runs outside viewer/library-lock transactions. staged bytes may exist physically
after expiry, but unpublished confirmation is admitted only before
`upload_url_expires_at`, using current database time under the session row lock.
both the initial check and publication check hold that lock; verification i/o
remains outside it. a publication already admitted can finish after expiry, and
a concurrent confirmation waits for its outcome before answering. a published
session always replays its receipt, including after expiry.

stored-source recovery requires the media's creator (403 `E_OWNER_REQUIRED`; an
unreadable media is 404). linked feed extraction additionally permits a reader
with current source authority and permitted access to the incomplete or unpublished
article. the source
owner's refresh policy drives both the action facts and admission; settled state,
same-source terminal errors and publication pins still constrain refresh.

in process: `accept_url_source` (a fresh session, frozen removal revision and destination ids), `accept_system_url_source` (the caller's transaction; the oracle corpus sends `uuid5(NAMESPACE_URL, "oracle:<key>")`; both refuse another user's id with 409, as over http), `accept_embedded_source` (non-x only, flush-only, requiring retaining parent identity/current visibility and preserving child removal markers; the publisher enqueues a created child with `source_attempts.enqueue_attempt` in its own transaction), `enqueue_podcast_episode_transcript_source_attempt`, `accept_x_capture`, `replace_x_capture`, `repair_source_for_system_media`, `reusable_embedded_source_media_ids`. readers of the policy: `source_recovery`, `source_refreshable`, `source_repairable_sql` (the media projection, whose answers Imports and the action menu show), `load_source_progress` (Imports). `rehome_supersessions` moves accepted destinations when a document is superseded.

job: `ingest_media_source {media_id, attempt_id, actor_user_id, request_id}` (background, heavy, retries after 60 and 300 s, keeps its dead row; hooks `source_publication.on_failure`, `on_dead_letter`, `import_history.on_source_job_outcome`).

## invariants

- web source comparison and admission locks use `url_normalize.normalize_url_for_identity`:
  display normalization minus its closed tracking-parameter set. names are decoded
  and matched case-sensitively; retained query components keep their bytes, order
  and duplicates. lookup applies this to existing media, attempt and upload provenance.
  acquisition urls and stored provenance retain tracking parameters. website admission
  keeps its first-attempt/final-url selection rules; extension lookup keeps its visible
  provenance selection. ambiguous matches refuse; existing duplicates are never merged
  by this identity rule.
- **I1** a run writes only inside `run_source_publication_phase`: media rows locked ascending, then the attempt, which must be the job's, in flight and latest, with the queue claim live.
- **I2** only the latest attempt may publish. ordinary url admission can join it; a fresh extension acquisition supersedes unreadable pending work and retires its waiting job. historical nonlatest attempts confer no publication authority.
- **I3** a terminal failure writes the attempt's `error_code` and the media's `last_error_code` in one transaction (a podcast transcript fails through its transcript owner and leaves the episode readable; a media whose publication is retained stays ready and the attempt alone carries the failure).
- **I5** a session's intent never changes; only verified bytes of its current generation publish, and publication is the `published_at` write under the session row lock (a rejection is fenced the same way).
- **I6** every extension upload route reaches only `BrowserCapture` sessions (loaded by viewer and origin kind; anything else is not found); the extension bearer authorizes nothing outside `/extension/*` and its own session route.
- **I8** extension lookup and commit share exact source identity, not byte identity. a frozen media/latest-attempt target preserves that media; checked absence refuses a newly appeared target. ready retention creates no source attempt. sha-256 proves candidate bytes, never permission to merge different sources.
- **I9** an epub's reader identities are never replaced: retry, refresh and repair refuse (409 `E_REPAIR_NOT_ALLOWED`) once a publication, fragment, reading position, highlight or anchor exists.
- **I10** an attempt has at most one same-source recovery successor, `uuid5(attempt.id, "successor")`; newly captured replacement bytes have their own receipt/attempt.
- **I11** an attempt commits `accepted` only with its job in the same transaction (url accept, system accept, transcript request, upload confirm, email, every recovery; an embedded child is enqueued by its publisher before that commit). nothing reconciles a jobless attempt.
- **I12** an explicit url accept locks the viewer `FOR NO KEY UPDATE`, then admission/source identities, then media rows in uuid order and the complete default/named library set. the fence and authority precede effects; a named destination advances its revision only by an actual insert. x quote publication locks source/alias identities before its parent media, occurrence and live queue claim; an embedded youtube child locks nothing (taking the url accept's key after rows would invert its order) and dedupes on `uix_media_canonical_url`, whose violation retries into reuse.
- bytes are written before the row that names them; an object no row names (a failed commit, a superseded file, a lost race, a reused capture's candidate, a write that lands after a teardown) is the storage orphan sweep's, at least 24 hours later; staged upload bytes expire with R2's one-day `uploads/` rule. nothing reserves a path.

## native x sources

`services/x_client.py` acquires the requested post or same-author thread plus one
hop of direct quotes, reply parents and repost targets. `schemas/x_source.py` owns
normalized evidence; `services/x_source.py` owns selected-capture queries,
read authority and account admission. retain full authored wording, url observations, supplied image
descriptions and attributed context. nested references never trigger another fetch.
author-thread searches explicitly begin at the provider's archive floor,
`2006-03-21T00:00:00Z`, on every page; omitting this bound restricts results to
the last 30 days. the existing post budget still limits acquisition.
`post_limit` means enumeration stopped at the configured bound; `exhausted` means
enumeration ended, not that every historical post remains available.

carrier/article inspection, search, edits, ancestors and saved-member discovery
request post fields alone. selected primaries and exact direct context request
only author and attachment-media expansions. reference ids remain post fields;
expanded post bodies are neither requested nor graph inputs. articles never
normalize carrier attribution. standalone quote acquisition starts with the
capture shape and preserves the exact requested revision.

the shared allowance is 32 logical operations by default, with batches/pages at
most 100; transport retries remain physical calls within one operation. admit a
lean discovery batch of at most `n` posts only when remaining operations are at
least `1 + ceil((h + n) / 100)`. `h` counts every fresh raw revision missing its
author or any declared media object, including disconnected candidates. exact
initial carrier inspection is exempt.
complete selected primaries before optional context and reselect after each
completion/context batch; reserve does not authorize enriching unselected posts.
optional context preserves `ceil(h / 100)` operations. refused discovery records
`operation_limit`; if required completion still exceeds the bound, `E_RESOURCE_LIMIT`
with dimension `Structure` holds the job and preserves the published copy. optional
exhaustion retains links and partial coverage. an admitted response missing required
expansions is a provider-protocol failure; explicit disappearance retains the
existing unavailable-post outcome. saved reads and title generation use retained
evidence without x calls.

`x_provider_response` logs one final received http json object's row counts at
the provider boundary, before semantic validation: data posts and expanded posts,
users, media, polls and places. absent/null collections count zero, objects one,
lists their length, other shapes null. absent `includes` means zero expansions;
null or non-object `includes` makes expansion counts null. these are response
occurrences, including evidence rejected later, without source text or credentials.
they establish neither billing deduplication nor spend;
intermediate transport retries retain their existing separate logs.

`services/x_ingest.py` publishes immutable capture payloads, canonical fragments
and pinned direct-context outcomes together. logical post aliases group proved
revisions; media selects captures through `x_post_media`, `x_thread_posts` or an
article slot's `target_x_post_capture_id`. primary thread order and placement ids
remain stable. quoted/context posts create no independent media, placement,
source attempt or metadata-naming job. ordinary non-x embeds keep their owners.

`x_post_captures.captured_at` is the original body observation time, null when
historical evidence did not retain it. `created_at` records capture-row creation.
new acquisitions require capture and check times; reusing identical evidence
preserves the existing capture's time, including null. standalone readers omit
an unknown saved date while retaining the post count. thread summaries retain
their publication time.

article publication retains its literal attributed excerpt before enrichment.
`capture_x_quote` acquires outside transactions and binds complete evidence only
under the live claim, current slot job and matching published source provenance.
failure keeps the excerpt or link. `archive_x_capture_assets` stores declared
images independently; missing bytes do not change body completeness or identity.
reads use retained bytes, never a provider fetch. `save post` accepts asynchronous
author-thread acquisition from a readable complete capture or excerpt. complete
input freezes the root and readable pinned one-hop context; excerpts supply only
the permalink to acquisition. retained captures keep their ids, words, context
and observation times. only the root can add primary membership; context does
not become primary merely by being frozen. retries preserve input, and supersession
carries it to the winning attempt. frozen input is worker authority, never a read
grant. acceptance survives presentation teardown without refiling or restarting
work; queue hooks treat a removed destination as superseded.

`x_post_saves` projects saved state in bounded repeatable-read batches. saved means
a readable primary physically held in a personal non-system collection; grants
and incidental quotations do not count. a unique saved thread takes precedence
over an existing standalone save. otherwise admission and projection share readable
primary-holder then unresolved-unpublished candidate selection. readable unheld
work can block saving and expose its authorized import recovery without claiming
a personal holding. completion without filing restores `save post`.

reader hosts observe this projection through the existing entry/import clocks.
`MediaAdmissions` owns uncertain save commands across pane unmount; 202 retires the
command before subsequent reads. failed observation retries no mutation. the
normal row exposes only `open on x` and `save post` / `open saved post`; image
archive recovery remains independent. exact-capture replacement and separate
post/thread commands have no route or control.

x highlights and passages belong to `fragment:<fragment_id>` with exact capture
publication and offsets, not a containing media. authorized publication establishes
account admission; admission alone never grants reading. live admitted writing can
retain the full capture and its admitted direct context after every presentation
is removed. sharing transfers only the grantor's pre-mutation readable manifest
([resource sharing](resource-sharing.md)). the existing content index owns each x
fragment once; posts and threads own no duplicate chunks.

the immediate title is the first
nonempty authored opening, shortened at a unicode word boundary within 120 code
points without splitting a grapheme. when that would retain only an opening mention
or hashtag, keep the grapheme prefix. textless evidence uses
`x post by @handle` or `x thread by @handle`. generated titles belong to the existing
metadata job, independently of source readiness.

## source refresh

`POST /media/{id}/refresh` requires `expected_attempt_id`; its 202 response is a
`SourceAdmission` with media, attempt and job ids. `services/media_source_ingest.py`
admits retry and refresh through one successor step while keeping their policies
distinct ([ingest](ingest.md)). authorization, the exact latest attempt and source
policy precede mutation; the new attempt and its job commit together. a resend of
the same expectation answers the successor that landed; a fresh stale expectation
conflicts. browser retries resend the original expectation.

a media retains its readable publication while refresh is queued, running, failed or
stopped (`retained_publication_sql`: a web article's or pdf's reader publication, a
native x source's saved copy): it stays ready, its reading state untouched, and the
refresh's publication replaces the copy only when it lands. the source attempt records
refresh failure (Imports shows it) and supports ordinary retry or exact dead-job
repair; refresh is offered again unless its error is same-source terminal. saved
evidence is never reconstructed from rendered fragments. first imports keep ordinary
failure behavior.

x refresh preserves logical post identity and selects immutable captures for the
refreshed publication. other parents stay pinned to their selected captures;
annotations retain their exact fragment and wording. the
[reader's position owner](reader-implementation.md) retains capture, fragment and
occurrence identity and offers explicit adoption when a position is unresolved.
article previews own no canonical text. title, retrieval status and image
availability do not replace body identity.
