# the book drop

**promise.** one click adds the page, the pdf, the epub or the x thread. the slip says `added` once the click is on this device; from then the tab, the popup and the browser may close. no item waits on another. the slip shows what the page says of itself: title, author, date, picture. `undo` takes back only what this click made, while the slip is open. an item nexus already holds is `already in your library`: no copy, no undo.

baseline `b0aa691704b0`, extension 1.1.8. no wire, schema, migration or server change. [prototype](https://claude.ai/artifact/PjgNufhfvM1PtqfgQRjR5b) approved 2026-12-09; owner decisions of that date are marked **(owner)**. where the prototype and this page differ, this page stands.

**the cause.** `background.ts:69` holds one memory-only `operation`. `admit` (`:186-197`) refuses a second click while the first runs, is unanswered, or waits on sign-in or a permission. an unanswered send is a modal state. only the credential survives a restart, by an owner decision of 2026-10-13 (`docs/reauthoring.md:1154`, #600) that this page reverses. that is the design working as written, so the cut replaces the owner rather than its branches.

paths are relative to `apps/web/src/extension/` unless they start elsewhere.

## what the reader sees

| thing | rule |
| --- | --- |
| click | the toolbar button, `add link to nexus` on a link and x's share row each make one record, and the popup opens on it. a click on a url whose record is still unsettled shows that record and makes no second. |
| reading | a web page is read in its tab **(owner)**. until that read is stored the slip says `reading` and the tab must stay. a link, an x post and a tab firefox lets no script read (its pdf viewer) store the url alone and say `added` at once. |
| added | the record is in indexeddb. sending needs sign-in and a network; a click made without either waits and says which. |
| first glance | title, byline, date and picture from the page's own metadata, shown before the read ends. the read's title and byline replace them; nexus's summary replaces those once the item is readable; until then nexus titles it with a placeholder. no picture: a cloth cover. |
| three discs | on this device · in nexus · readable, lit in order. the words carry the state; the discs never carry it alone. |
| undo | on the open slip only **(owner)**, while the click is its own doing: before nexus answers, while it sends, and once kept if this click created the item. closing the popup ends the offer. an undo already pressed is finished by the background. |
| already | nexus found the url: `already in your library` and `open`. if that item had no readable copy, this page's copy is sent to it, as today. |
| the drop | under the slip: every refusal not yet shown, with its reason; then every other record still moving, newest first, five at most, then `and n more`. no verbs. a refusal is never folded away. |
| peek | the toolbar button's context menu gains `show the drop` **(owner)**. it opens the popup on the drop alone and adds nothing. |
| badge | `!` while a refusal waits to be shown, or while unsent records wait on sign-in or an extension update. otherwise empty. |
| lifetime | when the popup closes, every settled record it showed is deleted. a record that settles with no popup open is deleted at once, except a refusal, which waits to be shown. the drop is an outbox, not a history. |
| gone | library filing **(owner)**, `remove from nexus…`, `allow access`, `check again`, `forget request`, `retry`. one all-sites permission at install **(owner)** replaces every prompt. the popup follows the browser's light or dark **(owner)**. |

## content owners

each owner fixes what good looks like before green, as one table in the pr description (states × both themes, with a screenshot each), and the cases assert it. the tables below are the contract until that table replaces a cell.

**slip designer.** one slip, 360 px wide. grammar: a state word, an optional tail, at most two verbs. lowercase. the word never changes meaning between kinds of item.

| state | discs | word | tail | verbs |
| --- | --- | --- | --- | --- |
| a read in progress (no record yet) | breathing · off · off | `reading` | `keep this tab open` | none |
| `Held` `Bound` `Asked`, gate open | on · breathing · off | `added` | `sending`; `Bound`: `fetching the file` | undo† |
| same, offline | on · off · off | `added` | `will send when it can reach nexus` | undo† |
| same, signed out | on · off · off | `added` | `sign in to send` | undo†, sign in |
| same, outdated | on · off · off | `added` | `update the extension to send` | undo† |
| `Kept`, mine, not yet readable | on · on · breathing | `in nexus` | `being read` | undo, open |
| `Kept`, mine, readable | on · on · on | `in nexus` | `ready` | undo, open |
| `Kept`, not mine | on · on · on when readable, else off | `already in your library` | none | open |
| `Retracting` `Removing` | breathing · off · off | `undoing` | none | none |
| `Undone` | off · off · off | `undone` | `nothing was kept` | add again |
| `Refused` | off · off · off | `not added` | the failure's fixed message | none |

† only when `canUndo`. `open` goes to `/media/<id>` when readable, else `/imports?selected=media:<id>` (`background.ts:127-129`). readable is what the open popup's read last learnt; before it answers, not readable.

| part | paint |
| --- | --- |
| surface | `--surface-canvas`, padding `--space-4`, `html, body { width: 360px }` as now |
| cover | 72 × 96, `--radius-xs`. the picture with `object-fit: cover`; else cloth `--cloth-<n>`, `n = 1 + fnv1a(url) % 8` (`app/(authenticated)/stats/material.ts:2`), untitled, its joint a 1 px rule of `--ink` at 20% set 6 px in from the left edge: the title stands beside it |
| title | `--font-serif` `--text-md` `--ink`, three lines at most |
| byline | `--text-sm` `--ink-muted` |
| date · site | `--apparatus-font` `--ink-faint`; the date as `toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })`, omitted when it does not parse |
| discs | 8 px; on `--accent`, off `--edge-strong`, breathing pulses between them |
| word, tail | `--apparatus-font`; word `--ink`, `Refused` word `--danger-ink`; tail `--ink-muted` |
| verbs | plain `<button>`s in Button's own styles, `components/ui/Control.module.css`: `Button.tsx` drags route drawings into the popup chunk. `sign in` takes `.strong`, the rest are plain |
| drop rows | title `--text-sm` `--ink`, one line; word and tail as above |
| motion | a disc lights in `--duration-base` `--ease-snap`; breathing runs at `--duration-deliberate`. reduced motion already zeroes both (`app/globals.css:474`) |

roles: `<main>`; the slip an `<article aria-labelledby>` its title; word and tail in one `Announcement` (`level="Polite"`, `components/feedback/Announcement.tsx`); discs `aria-hidden`; verbs are buttons named by their word; the drop a `<ul aria-label="also in the drop">`, each row's state as text. on open, focus rests on the slip (`tabindex="-1"`), never on `undo`. good means: a reader who sees one frame of the slip knows whether the tab may close.

**fixture designer.** owns the pages the cases click, under `apps/web/.nexus-lab/cases/fixtures/`, served by the case at `http://fixtures.nexus-capture.test:<port>/`. good means each page isolates one claim:

| file | content |
| --- | --- |
| `article.html` | about 1,200 words in `<article>`; `og:title`, `meta[name=author]`, `article:published_time`, `og:site_name`, `og:image` → `cover.png`; a `<title>` unlike its `og:title` |
| `heavy.html` | one article of at least 1.5 MB of paragraphs, with its own metadata of `article.html`'s kinds, the unlike `<title>` included |
| `empty.html` | a heading and no article text |
| `paper.pdf`, `book.epub` | small valid files |
| `gate.html`, `gated.pdf` | the page sets cookie `k=1`; the pdf answers 403 without it |
| `slow.pdf` | headers at once, body held until the case releases it |
| `links.html` | links to the three pdfs, the epub, `article.html` and `https://x.com/nexus/status/1` |

**doherty.** every press paints its response in the frame it lands. toolbar click to a slip showing a title or `reading`: 400 ms. link, x and pdf-tab clicks to `added`: 400 ms. `article.html` to `added`: 400 ms. `undo` to `undoing` or `undone`, `add again` to `added`: 400 ms. `heavy.html` must show `reading` within 400 ms; its time to `added` is measured and reported, not bounded, because the read stays in the tab **(owner)**. an observation over a bound fails the case.

## the drop

one module, `drop.ts`, owns the record, every transition and what the popup is told. it is pure: no `browser.*`, no `fetch`, no clock, no randomness. `background.ts` is the shell: it stores records, runs effects and holds no truth of its own. `drop.ts` imports from `capture.ts` only; nothing it imports imports it.

```ts
// drop.ts — published first; every other lane builds against it
export type Payload = { kind: "web_article" | "pdf" | "epub"; blob: Blob; filename: string; size: number; sha256: string };
export type Origin =
  | { kind: "Page"; payload: Payload }   // read in the tab before the record existed
  | { kind: "File" }                     // a url whose bytes the background fetches
  | { kind: "XStatus" }                  // only the link leaves the browser
  | { kind: "None" };                    // born refused: nothing was taken
export interface Card { title: string | null; byline: string | null; published: string | null; site: string; image: string | null }
export type Write =                      // the exact request, frozen before it is first sent
  | { kind: "Source"; request: Schema<"CreateExtensionSourceRequest"> }
  | { kind: "Capture"; request: Schema<"CreateCaptureRequest">; blob: Blob; removal_revision: string }
  | { kind: "Retain"; library_id: string; media_id: string; request: Schema<"PlaceItemRequest"> };
export type Stage =
  | { at: "Held" }                                             // nexus has been asked nothing
  | { at: "Bound"; lookup: SaveTarget; send_id: string }       // File only: its bytes are being fetched
  | { at: "Asked"; write: Write }                              // the write may have reached nexus
  | { at: "Kept"; media_id: string; attempt_id: string | null; mine: boolean }
  | { at: "Retracting"; write: Write }                         // undo pressed while Asked
  | { at: "Removing"; media_id: string }
  | { at: "Undone" }
  | { at: "Refused"; failure: CaptureFailure };
export interface DropRecord { id: string; at: number; url: string; origin: Origin; card: Card; laps: number; stage: Stage }  // at: the shell's stamp, for order
export type Effect =
  | { kind: "Lookup"; url: string } | { kind: "Fetch"; url: string }
  | { kind: "Deliver"; write: Write } | { kind: "Remove"; media_id: string };
export type Outcome =
  | { kind: "Looked"; lookup: SaveTarget; send_id: string } | { kind: "Fetched"; payload: Payload }
  | { kind: "Landed"; media_id: string; attempt_id: string | null; mine: boolean }
  | { kind: "Conflict"; target_moved: boolean } | { kind: "Refused"; failure: CaptureFailure } | { kind: "Removed" };
export type Gate = "open" | "signed_out" | "offline" | "outdated";
export function held(id: string, at: number, url: string, origin: Origin, card: Card): DropRecord;               // a click
export function refused(id: string, at: number, url: string, card: Card, failure: CaptureFailure): DropRecord;   // a click nexus is never asked about
export function effect(record: DropRecord): Effect | null;            // null: settled
export function settle(record: DropRecord, outcome: Outcome): DropRecord;
export function undo(record: DropRecord): DropRecord;
export function canUndo(record: DropRecord): boolean;
export function again(record: DropRecord): DropRecord;                // Undone → Held, laps 0; else unchanged
export function handover(record: DropRecord): DropRecord;             // rule 7: another account signed in

// what the popup is told
export type Disc = "off" | "on" | "breathing";
export interface Read { readable: boolean; summary: ReceiptSummary | null }   // learnt while a popup is open; never stored
export interface Slip { id: string; url: string; card: Card; cover: { bytes: ArrayBuffer; type: string } | null; discs: [Disc, Disc, Disc];
                        word: "reading" | "added" | "in nexus" | "already in your library" | "undoing" | "undone" | "not added";
                        tail: string | null; verbs: ("undo" | "open" | "sign in" | "add again")[]; open_url: string | null }
export interface ViewMessage { primary: string | null; slips: Slip[] }   // the primary, then refusals, then the rest, newest first
export type ViewCommand = { kind: "hello"; window_id: number } | { kind: "undo"; id: string } | { kind: "again"; id: string } | { kind: "sign_in" };
export function slip(record: DropRecord, gate: Gate, read: Read | null): Slip;   // the designer's table, as code; cover null
export function badge(records: DropRecord[], shown: ReadonlySet<string>, gate: Gate): "!" | "";
```

| stage | nexus may hold | `effect` | `undo` → | `canUndo` |
| --- | --- | --- | --- | --- |
| `Held` | nothing | `Lookup` | `Undone` | yes |
| `Bound` | nothing | `Fetch` | `Undone` | `lookup.target === null` |
| `Asked` | this write | `Deliver` | `Retracting`, when the write is own | the write is own |
| `Kept` | the item | none | `Removing`, when `mine` | `mine` |
| `Retracting` | this write | `Deliver` | unchanged | no |
| `Removing` | the item | `Remove` | unchanged | no |
| `Undone` | nothing of this click | none | unchanged | no |
| `Refused` | nothing of this click. two refusals say otherwise in their message: an undo nexus would not take, and a change of account | none | unchanged | no |

a write is *own* when it binds no existing item: `Source.request.expected_target === null`, `Capture.request.source_binding.target === null`; `Retain` never is.

`settle`, complete; rows are tried in order. any pair not listed returns the record unchanged, so a late answer cannot move a record that has moved on. `Conflict` is a verdict the shell has earned (below), never a bare status.

| stage | outcome | next |
| --- | --- | --- |
| `Held` | `Looked`, item readable (`lookup.item?.has_readable_copy`) and `item.placements.all_membership.retained` | `Kept { media_id: target.media_id, attempt_id: item.source_attempt?.id ?? null, mine: false }` |
| `Held` | `Looked`, item readable, not retained | `Asked { Retain { library_id, media_id, request: { included: true, expected_order_revision, expected_removal_revision } } }`, the library and order revision from that membership (`background.ts:296-300`) |
| `Held` | `Looked`, source `XStatus`, any origin | `Asked { Source { request: { id: send_id, url, expected_target: lookup.target, expected_removal_revision } } }`. a page read for it goes unused: nexus knows x urls that `xTarget` does not (`python/nexus/services/x_identity.py:80-94`), and saves them whatever their origin today (`background.ts:303-306`) |
| `Held` | `Looked`, source `Browser`, origin `Page` | `Asked { Capture }` built as `background.ts:319-321` with `id: send_id` |
| `Held` | `Looked`, source `Browser`, origin `File` | `Bound { lookup, send_id }` |
| `Held` | `Looked`, source `Browser`, origin `XStatus` | `Refused` (`E_CAPTURE_CONTENT`) |
| `Bound` | `Fetched` | `Asked { Capture }` from the lookup, the payload and `send_id` |
| `Asked` | `Landed` | `Kept` |
| `Asked` | `Conflict`, target not moved | `Held`, laps unchanged: only a revision moved (a removal elsewhere; for `Retain`, a sibling add), and the next lookup reads the new one |
| `Asked` | `Conflict`, target moved | `laps < 2`: `Held` with `laps + 1`; else `Refused` (`E_RESOURCE_CONFLICT`) |
| `Retracting` | `Landed`, `mine` | `Removing` |
| `Retracting` | `Landed` not `mine`, `Conflict`, `Refused` | `Undone` |
| `Removing` | `Removed` | `Undone` |
| `Removing` | `Refused` | `Refused` (`couldn’t undo this. it is in your library; remove it there.`) |
| `Held` `Bound` `Asked` | `Refused` | `Refused` |

**effects**, run by the shell, each against the existing wire. every request to nexus carries `REQUEST_TIMEOUT_MS` (30 s, `background.ts:20`); the put runs to its capability's expiry (`nexusClient.ts:199-207`).

- `Lookup`: `GET /extension/save-target` → `Looked` with a `send_id` the shell mints.
- `Fetch`: `fetch(url, { credentials: "include", redirect: "follow" })` then `readDocument` under the session's limits (`background.ts:369`, `:378-381`) → `Fetched`. a response that is not ok, or a failed read → `Refused` with that failure. no response while the browser reports itself online: seven tries on the schedule, then `Refused` (`couldn’t download this link.`).
- `Deliver`. `Source`: `POST /extension/sources` → `Landed { mine: created }`. `Retain`: `PUT /extension/libraries/{id}/items/{ref}` → `Landed { mine: false }`. `Capture`, three legs: `POST /extension/captures` (`Published` → `Landed { mine: created }`; `Rejected` → `Refused`; else `UploadRequired`) → `putBytes` → `POST …/confirm { generation, expected_removal_revision }` → `Landed`.
- `Remove`: `GET /extension/items/{id}/removal-preview` → `DELETE /extension/items/{id}` with that revision → `Removed`. a 404 from either is `Removed`.

**a create accepted twice is not a replay.** it supersedes the upload before it: a new generation, a new put, and a stale answer for the confirm still running (`media_upload_sessions.py:317`, `:379-380`). confirmation can outlast the proxy's 30 s (`lib/api/proxy.ts:379`; `docs/issues/capture-confirmation-exceeds-client-deadline.md`), so a client that began again on every silence would chase its own tail. the shell therefore remembers, in memory and per send id, the confirm whose bytes are up, and an unanswered confirm is resent as it was. it returns to create only when told the upload is gone: 409 `E_UPLOAD_GENERATION_STALE` or `E_UPLOAD_CAPABILITY_EXPIRED`, 404 `E_UPLOAD_SESSION_NOT_FOUND`, a put that failed or expired, or a restart, which costs one more upload.

**a 404 or a 409 is not a verdict.** a moved fence, a taken id, a changed target and a busy database all answer 409, three of them under one code (`users.py:48`, `api/edge.py:99-105`, `docs/issues/capture-conflicts-share-one-code.md`). believed as a conflict, a busy refusal returns the record to `Held` with its write still alive in the network. so `Deliver` meets either status with two questions the wire can settle, each a fresh request sent after the refusal:

| question | asked how | answer |
| --- | --- | --- |
| did the world move under the write? | `GET /extension/save-target` again. compare `target` (both fields) and `expected_removal_revision` with the write's; for `Retain`, the item's `placements.all_membership.order_revision` and the removal revision | nothing moved → resend, after the schedule's wait |
| did the write land? | `Source`: `GET /extension/sources/{id}`; 200 yes, 404 `E_IMPORT_NOT_FOUND` no. `Capture`: `DELETE /extension/captures/{id}`; 409 `E_UPLOAD_ALREADY_PUBLISHED` yes; 204 no, and the session is gone. `Retain`: no | landed → resend; the replay reads it |
| moved, and not landed | | `Conflict`, with `target_moved` when the `target` differed; a `Retain` write has no target, so never |

any other answer to either question is nothing known: resend later. a resend after a refusal waits on the schedule below, indexed by the count of refusals running; the seventh without a verdict, about two minutes in, becomes `Refused` with the last failure, so a refusal that is permanent and names no cause the questions can see (an ambiguous target, a pinned part) ends. an answer the record already holds is no evidence, because it may be older than the write. the verdict rests on one premise: the removal revision only advances, and what a reader can see at a url changes back only through that reader's own removal, which advances it. then a write that has not landed once the world has moved never will. the premise is a single reader's; see trade-offs.

**answers**, classified in one function, by status first: a 5xx is nothing known whatever its code, `E_INTERNAL` included, which `nexusClient.ts:124-126` calls a defect. five codes are read, each for one decision.

| answer | meaning |
| --- | --- |
| 2xx | the outcome |
| none (network, timeout), 408, 429, ≥ 500 | nothing known: resend after `[1, 2, 4, 8, 15, 30, 60]` s, then every 60 s (`justify-retry-schedule`). while `navigator.onLine` is false every resend waits the last step, 60 s, because a file's fetch counts no try then and would resend each second; `online` is the prompt wake |
| the put | no response: nothing known. storage refused it: back to create, counted as a refusal without a verdict. that holds for any status storage answers, 5xx, 408 and 429 included, since they are storage's and not nexus's: a storage outage that outlasts seven refusals refuses the record. it outlived its capability (`E_UPLOAD_EXPIRED`): back to create once; a second expiry running is `Refused` (`this file took too long to upload.`) |
| 401 | clear the credential if it is still the one this request carried (`background.ts:220` clears whichever is current); gate `signed_out`; no outcome |
| 426 | gate `outdated`; no outcome |
| 409 `E_UPLOAD_GENERATION_STALE`, `E_UPLOAD_CAPABILITY_EXPIRED`; 404 `E_UPLOAD_SESSION_NOT_FOUND` | the upload is gone: forget its confirm and resend from create; count this toward the seven refusals without a verdict, shared with other refusals without a verdict, so an upload session nexus keeps losing cannot cause re-uploads for ever; these are nexus's answers about its upload session, not storage's |
| any other 404 or 409 in `Deliver` | the two questions |
| 409 `E_RESOURCE_CONFLICT` in `Lookup` or `Remove` | busy: resend. in `Remove` the resend reads the preview again |
| 404 in `Remove` | `Removed` |
| any other 4xx, `Rejected`, an answer the client cannot decode | `Refused`: a replay of the same bytes would get it again |

a refusal touches its own record and stops nothing else. the gate is what stands between the drop and nexus, derived and never stored: no credential → `signed_out`; a 426 seen → `outdated`; `navigator.onLine === false`, or the last request got no response → `offline`; else `open`. `signed_out` and `outdated` stop the pump. `offline` does not, because the browser's word on it is unreliable: sends fail and wait for the timer. wakes: sign-in, `online`, a popup opening, startup, the retry timer.

**rules.**

1. `added` is shown only for a record already in indexeddb. after that nothing reads the tab.
2. no transition of one record reads another. the only shared facts are the gate and nexus.
3. a write is stored in `Asked` before it is first sent, and resent byte for byte until answered. an unanswered send is a retry, not a state.
4. a record leaves `Asked` or `Retracting` only on a verdict: its write landed; or it is dead, having not landed while the world moved under it; or a replay of its bytes would be refused again. nothing else moves it, but rule 7.
5. nexus alone decides identity. the device never compares urls to decide what is new, only to avoid a second record for an unsettled one.
6. undo never forgets. while `Asked` it lets the write land, then removes what landed. removal advances the viewer's removal revision (`media_deletion.py:446`), and every write carries the revision it was made under (`users.py:42-48`), so a copy of the request still in the network is refused when it arrives.
7. the drop serves one account. `browser.storage.local["nexusDropAccount"]` holds its user id. when a session reads another id, every record passes through `handover`: `Held` and `Bound` become `Held` for the new account, every other unsettled record becomes `Refused` (`signed in to another account before this finished. it may be in the first.`); a `Kept` record remains kept with `mine: false`, so the new account cannot undo the first account's item; the key is rewritten.
8. memory holds only derived things: the credential's session, reads in progress, open ports and what each has shown, click admissions awaiting their store turn, claims, counts, the confirm whose bytes are up, item reads and pictures. losing all of it loses work, never a click.

**storage.** indexeddb database `nexus-drop`, version 1, one store `records` keyed by `id`; blobs are stored as blobs. every transition is one readwrite transaction: get, apply, put. a later schema change bumps the version and empties the store; there is no migration. the credential key `nexusCaptureCredential` is unchanged, so 1.1.8's pairing survives.

**the pump**, in full. the claim is taken before the first await and held through the commit, so a record never has two runs.

```ts
async function pump(id: string): Promise<void> {
  if (claims.has(id)) return;                                       // one run a record
  const control = new AbortController(); claims.set(id, control);
  let again = false;
  try {
    const record = await get(id), next = record === undefined ? null : effect(record);
    if (record === undefined || next === null) { await sweep(id); return; }
    if (gate() === "signed_out" || gate() === "outdated") return;
    let outcome: Outcome | null = null;
    try { outcome = await run(record, next, control.signal); }      // run asks the two questions itself
    catch (error) { if (!control.signal.aborted) outcome = classify(id, next, error); }   // null: nothing known
    if (outcome !== null) { await commit(id, now => effect(now)?.kind === next.kind ? settle(now, outcome) : now); counts.delete(id); }
    else if (!control.signal.aborted) { later(id); return; }
    again = true;
  } catch { later(id); }                                           // a failed store step is nothing known
  finally { claims.delete(id); }
  if (again) { push(); void pump(id); }
}
// undo:  await commit(id, record => { const next = undo(record); if (next !== record) claims.get(id)?.abort(); return next; }); push(); void pump(id);
// again: await commit(id, again); push(); void pump(id);
```

a rejected store `get` or `commit` in `pump` keeps the stored stage and waits on the retry schedule; it advances the unanswered count.

`classify` keeps three counts a record, in memory: sends without an answer and refusals without a verdict, each indexing the schedule, and expiries running.

worked example, an article undone while its confirm is unanswered. click → page read → `Held` (`added`) → `Looked`, no target → `Asked { Capture }` → create answers `UploadRequired`, bytes put, confirm sent. the reader presses `undo`: the confirm is aborted, the record becomes `Retracting` (`undoing`), the popup may close. `Deliver` runs again and resends the remembered confirm: `Published`, whether the first had landed or this one did → `Landed { mine: true }` → `Removing` → preview, delete → `Undone`. nexus holds nothing, and any stray copy of the confirm now carries a stale removal revision.

and a 409 while `Asked { Source }`, expecting no target at revision 7. look again. no target, revision 7: nothing moved, resend. a target, revision 7: read the attempt; found, so the write landed and the resend answers `Landed { mine: true }`; not found, so another save took the url and this write is dead: `Conflict { target_moved: true }` → `Held`, lap 1 → `Looked` → `already in your library`.

## protocol

popup ⇄ background, one port `VIEW_PORT`, the two types above. the popup never fetches and never stores.

`hello` is sent once on the popup's first focus, since firefox can preload the document on mousedown. a direct toolbar click opens the default popup url and adds the active tab on hello. a programmatic open gives the popup a tagged url for dispatch, then restores the default. a hello with the matching window and tag consumes its presentation: a link or x add names its record as primary, a peek names none. a tagged hello with no matching presentation shows the drop alone. a port already focused in that window takes a new presentation as its primary.

what a port is sent: its primary; then every `Refused` record; then every unsettled record, newest first. a record a port has shown stays in its list until the port closes, whatever becomes of it. a read in progress has no record; the shell sends its slip itself, under the id and url its record will take: the card so far, `breathing · off · off`, `reading`, `keep this tab open`.

what is deleted: when a port closes, every settled record it showed. when a record settles as `Kept` or `Undone` and no open port shows it, that record, at once, unless a pending presentation names it. after five seconds an unclaimed presentation releases its pin and the same sweep applies. its url still identifies the popup as programmatic. a `Refused` record stays until a port has shown it and closed.

a toolbar click, in the background (`click`):

1. the tab's url is not http(s) → a `Refused` record (`nexus can’t add this page.`). every record born refused is made by `refused`, with origin `None`.
2. an unsettled record or a read in progress for the same url → that one.
3. `xTarget(url)?.kind === "status"` → an `XStatus` record.
4. otherwise inject `content.js` into the tab. firefox refuses (`E_CAPTURE_INJECTION`) → a `File` record. accepted → send `take` and hold a read in memory until it ends.

clicks run one at a time through the url check and birth commit, so overlapping clicks cannot both create a record.

a link click (`menuClick`) makes `XStatus` for an x status and `File` for anything else, with no injection. `addX` keeps its validation (`background.ts:675-686`): an x status makes `XStatus` with the share's preview as its card; an x article is step 4 on the sender's tab, because only its tab can read it (`xShare.ts:87`). it answers `{ accepted: true, message: null }` once the record or the read exists, else the failure's message, as `xShare.ts:153-154` expects.

content script, one port, one request, two replies, then disconnect:

```ts
type ContentRequest = { kind: "take"; source_url: string };
type ContentReply = { kind: "card"; card: Card } | { kind: "article"; packet: ArticlePacket }
                  | { kind: "unreadable"; message: string } | { kind: "failed"; failure: CaptureFailure };
```

`card` is posted before extraction starts. the read ends in a `Page` record (`article`), a `Refused` record (`unreadable`, `failed`), or, when the port drops first, a `Refused` record saying `the page closed before nexus finished reading it.` tab removal also ends a read while `executeScript` still waits. reads run side by side, one a tab: the single `contentWaiter` (`background.ts:74`, `:88-90`) becomes a map keyed by tab id. the packet's size is nexus's to refuse (413); the session's limit is not known to a signed-out click.

## the wire it stands on

unchanged, wire revision as is. `GET /extension/save-target`, `POST /extension/sources`, `GET /extension/sources/{id}`, `POST /extension/captures`, the signed `PUT`, `POST /extension/captures/{id}/confirm`, `DELETE /extension/captures/{id}`, `GET /extension/items/{id}`, `GET /extension/items/{id}/removal-preview`, `DELETE /extension/items/{id}`, `PUT /extension/libraries/{id}/items/{ref}`, and the session routes. the client relies on seven server facts, each read from source:

1. a create with a known id and the same intent is accepted again, as a new generation, or answers `Published` once published (`media_upload_sessions.py:204-208`, `:317`); it checks the target, not the revision (`:279`).
2. a published session answers `Published` to any confirm (`:379-380`, `:397-398`).
3. the same source id with the same payload only reads (`media_source_ingest.py:416-430`).
4. a removal advances the removal revision that every publication and source compares (`media_deletion.py:446`, `users.py:42-48`).
5. `DELETE /extension/captures/{id}` answers 204 when absent or unpublished and 409 `E_UPLOAD_ALREADY_PUBLISHED` otherwise; `GET /extension/sources/{id}` answers 404 `E_IMPORT_NOT_FOUND` until the source exists (`media_source_ingest.py:477-481`).
6. a busy database answers 409 `E_RESOURCE_CONFLICT`, the code of a moved fence (`api/edge.py:99-105`).
7. `created` is a stored fact of the write, not of the answer: a replayed source reports it from the attempt (`media_source_ingest.py:724-730`) and a published session from its row (`media_upload_sessions.py:803-822`). undo's let-it-land rests on this: the resend that learns a write landed also learns whose item it is.

## model

[BookDrop.tla](models/BookDrop.tla), tlc 2.19. three clicks on one url, an x post and two captures, one rebinding lap each. every write ever sent stays deliverable for ever; a lookup may be answered with any state the world has had since it was sent; nexus may once refuse a write for no cause. the two questions are device steps, not an assumption. `BookDrop.cfg` checks `TypeOK Admits OnDevice OneItem LeavesNothing DeadStaysDead` and the liveness property `Settles`; `BookDropSolo.cfg` checks `SoloSettles`, one click settling while the others are stalled for ever, with a capture alone (`Lone = b`, as committed) and with the x post alone (`Lone = a`). results are in the table under acceptance. it is a bounded check, not a proof: three clicks, two send ids each.

three clicks, because two prove less than they seem to. with one undo each, a refusal and a second verdict both need a third contender: a two-click model never reaches `Refused`, and holds every claim about it vacuously. [BookDropReach.tla](models/BookDropReach.tla) therefore names fourteen states the model must be able to reach (a refusal; a rebinding that ends `already`; a causeless conflict survived; an undo waiting on a write that has landed; two removals), each run as an invariant that tlc must violate. a model that cannot reach a state proves nothing about it.

what the invariants are worth. `LeavesNothing` (an undone or refused click has no item, now or at any later delivery) and `DeadStaysDead` (a write judged dead had made no item and never makes one) are the design's claims. `OneItem` is nexus's own guard, restated. `OnDevice` and `Admits` hold by construction, since nothing clears a record and nothing guards a click; they are there so that today's design fails them.

each mutation fails its own property: `Fence=FALSE` → `LeavesNothing` (a late copy of the request recreates an undone item); `WriteAhead=FALSE` → `LeavesNothing`; `Resolve=FALSE` → `LeavesNothing` (the old `forget request`); `LetLand=FALSE` → `LeavesNothing`; `Ask=FALSE` → `DeadStaysDead` (a bare 409 believed); `Leave=TRUE` → `DeadStaysDead` (an item leaves the reader's sight without a removal: the single-reader premise, broken on purpose); `Durable=FALSE` → `OnDevice` (today's memory-only owner); `SingleSlot=TRUE` → `Admits` (today's `admit`).

writing it changed the design four times. undo while sending first deleted the upload session, the server's own inverse for an unpublished capture; tlc found the trace where the session is deleted, a stray create reopens it and a stray confirm publishes it, with no removal to move the fence. hence rule 6. a write sent before its stage is stored can be undone as if it never left; hence rule 3. a conflict was at first any 409: a busy post lands after its refusal, under a record already back in `Held`, where undo asks nexus nothing. hence rule 4 and the two questions. and the first question at first read whatever lookup answer the record held: tlc found one older than the write, taken for news. hence fresh requests.

not modelled: the tab read and the file fetch (they touch only the browser); the put and the upload's generation, a liveness hazard under a 30 s deadline that a model without time cannot show; the retain write; an existing item without a readable copy; the gate and backoff (they delay sends and change no transition); the acquisition guard on removal, read in the same effect; the bound of seven on refusals without a verdict, which the model waits out instead; the lap a moved revision does not spend (the model spends one on every verdict, so its click is refused sooner); an interrupted effect, which is an effect run again; and an x post that nexus later folds into an item found by another route, whose replay answers `created: false` (`source_attempts.py:195-215`, `media_source_ingest.py:733-745`): the slip says `already`, and an undo leaves the survivor.

## work split

two prs in order. within pr 2 the lanes share no file, and the core publishes `drop.ts`'s types before the others start. one implementer takes the lanes in order and one adversary reads the final diff; the model for both is opus. the driver and the shell need the strongest hands: real-firefox chrome scripting, and abort and port lifetimes.

**pr 1 · `lab/extension-driver`.** complete alone: it proves today's 1.1.8.

| owner | exclusive files and cut |
| --- | --- |
| driver | new `python/scripts/lab_extension.py`; `python/pyproject.toml:96-110` (add it to pyright's `include`); `python/scripts/lab_firefox.py:183-186` (delete the fallback to the installed application, and with it `docs/issues/lab-firefox-falls-back-to-installed-app.md`). |

the surface, over `lab_firefox.NativeFirefox.command`:

```python
def chrome(firefox, script: str, *args) -> JsonValue      # run in chrome context, then return to content
def install(firefox, dist: Path, state_dir: Path) -> Extension  # zip dist to <state_dir>/nexus.xpi, POST moz/addon/install {path, temporary: true}, pin the button
def offline(firefox, on: bool) -> None                    # Services.io.offline; going off also prunes open connections (fact 9)
def held(extension, url: str, origin: str, ca_file: Path, wire_revision: int) -> int  # the oracle, below
class Extension:
    def click_toolbar(self) -> int                        # chrome's Date.now() just before the click
    def popup(self, script: str, *args) -> JsonValue      # in the open popup's document; raises when none is open
    def press(self, name: str) -> int                     # focus the one visible button so named, send a real Enter, check it landed there; chrome's Date.now() before it
    def close_popup(self) -> None                         # a native Escape
    def link_menu(self, css: str, label: str) -> int      # context-click a page element, run the labelled item; chrome's Date.now() before it
    def toolbar_menu(self, label: str) -> int             # the button's own context menu; chrome's Date.now() before its command
    def background(self, script: str, *args) -> JsonValue
```

facts already paid for, proven on firefox 156 and 158, to be re-proven here:

1. chrome context needs geckodriver's `--allow-system-access`, which `lab_firefox.py:232` passes.
2. the button is not in the navbar: pin it with `CustomizableUI` from `moz-src:///browser/components/customizableui/CustomizableUI.sys.mjs`, wait for `getWidget(id).provider`, then click the inner `toolbarbutton` of `capture_nexus_local-browser-action`.
3. the popup is not a tab. reach its document with `document.querySelector('browser[webextension-view-type="popup"]').browsingContext.currentWindowGlobal.getActor("MarionetteCommands").executeScript(...)`; the background page with `ExtensionParent.GlobalManager.getExtension(id).backgroundContext.browsingContext` the same way.
4. a synthetic `click()` in the popup is not user input: focus, then a real Enter. a native Escape closes the panel.
5. the link menu: context-click, then `#contentAreaContextMenu menuitem[label=…]` `.doCommand()`, then `hidePopup()`.
6. sign-in opens a new window; its form sits behind `<summary>Use email and password</summary>`. headless, the popup stays open when that window takes focus (firefox 162, pr 1's probe), so a case closes it with `close_popup` after sign-in.
7. `network.dns.localDomains = fixtures.nexus-capture.test` (set through `chrome`) points the fixture host at loopback; `.test` passes the server's url check.
8. a restart keeps the profile under `state_dir` and the add-on's storage; the temporary add-on itself must be installed again.
9. offline is `offline(firefox, True)`: `Services.io.offline = true` through `chrome`, then `net:prune-all-connections`. `lab_firefox.py:260` sets `network.disable-localhost-when-offline`, which refuses new loopback sockets, but on firefox 162 the h2 session the extension already holds to nexus answers until it is pruned (pr 1's probe). the prune closes idle connections, so a case goes offline only before the gesture under test, with nothing of the drop in flight. every offline case leans on this.

not yet proven, and pr 1's to prove: `moz/addon/install` of the zipped build; the button's own context menu; popup timing through marionette; that a temporary add-on's indexeddb survives a restart and reinstall, shown with a throwaway write from `background` (if it does not, `extensions.webextensions.keepUuidOnUninstall` and `keepStorageOnUninstall`); and 1.1.8's optional origins on a fresh profile. 1.1.8 asks for them only from the popup's `allow access` press (`popup.tsx:78-86`) and otherwise parks (`background.ts:252`), so on the baseline every case presses `allow access` when it is offered, with `extensions.webextOptionalPermissionPrompts = false` so the request resolves without a doorhanger, or one more driver method that accepts it. a failure is reported, not worked around in the product.

the run must find a stock firefox, geckodriver and certutil on `PATH`, in a directory the run owns; with the fallback gone, `open_native_firefox` refuses to start otherwise. headless only. no pattern kills, no docker restarts.

a case is a python file. `./scripts/lab --fake-providers -- python/.venv/bin/python apps/web/.nexus-lab/cases/book_drop.py`, from a dedicated checkout with no root or web dotenv files. it reads `NEXUS_LAB_CONTEXT`, builds the extension for the run (`NEXUS_EXTENSION_NEXUS_ORIGIN=<web_origin> bun run build:extension` in `apps/web`, with `NEXUS_EXTENSION_STORAGE_ORIGIN=<storage.origin>` until pr 2 deletes that pin), serves the fixtures from a thread, opens firefox with `web_tls.ca_file`, installs and signs in as `seed`.

the oracle is the reader's own lookup, never a row count: the media row outlives a removal until its teardown job runs (`media_deletion.py:485-486`). `held(url)`: read the credential from the background's `browser.storage.local`, then `GET <web_origin>/api/extension/save-target?source_url=<url>` with that bearer and the wire header, verified against `web_tls.ca_file`, from outside firefox so it counts while firefox is offline. `target === null` is zero items; a target is one; 409 `E_SOURCE_TARGET_AMBIGUOUS` is a duplicate. budget: at most 200 lines of python.

**pr 2 · `feat/book-drop`.** the hard cut, extension 1.2.0.

| lane | exclusive files |
| --- | --- |
| core | new `drop.ts`; `docs/models/BookDrop.tla`, `BookDrop.cfg`, `BookDropSolo.cfg`, `BookDropReach.tla` (already written beside this page) |
| shell | `background.ts`, `content.ts`, `capture.ts`, `nexusClient.ts`, `apps/extension/manifest.json`, `apps/web/scripts/build-extension.mjs`, `apps/extension/README.md` |
| slip | `popup.tsx`, `popup.module.css`, `popup.html` |

core, `drop.ts`:

1. the contract above, verbatim. import `SaveTarget`, `CaptureFailure` and `ReceiptSummary` as types, `Schema` from `@/lib/api/wire` as a type, and the constant `CONTENT_TYPE` (`capture.ts:152`).
2. `held` and `refused` build the two births (`laps: 0`; `refused` takes origin `None`); `effect`, `undo`, `canUndo`, `again` from the stage table; `handover` from rule 7; `settle` from its table, one `switch` on `stage.at` with an inner test of `outcome.kind`.
3. `slip` from the designer's table. once readable, the read's summary precedes the stored card; until then nexus supplies a placeholder title, so the page read's title and byline remain.
4. `badge`: `!` when a `Refused` record is in no port's shown set, or when an unsettled record exists and the gate is `signed_out` or `outdated`.
5. no helper is exported that the shell or the slip does not call. target 220 lines.

shell:

1. `capture.ts`: delete `CapturePhase`, `ViewState`, `ViewCommand`, `ItemCommand`, `ViewMessage` (`:34-80`) and rewrite the header (`:1-3`). add `original_published_date` to `ReceiptSummary`'s pick (`:30`). keep `Preview`, `AddXCommand`, `xTarget`, the packet, `sha256Hex`, `readDocument`, `CONTENT_TYPE` and the limits. response types project only fields this client consumes. the content script constructs the packet in canonical key order; the shell serializes it directly.
2. `nexusClient.ts`: add `discard: (id, signal) => call(token, "DELETE", `/captures/${id}`, undefined, signal)` beside `confirm` (`:190`); decode `original_published_date` with `nullable` in `item` (`:56`). `putBytes` (`:199-207`) tells its three failures apart: an expiry already past or the capability's own timeout firing → `E_UPLOAD_EXPIRED`; a response that is not ok → `E_UPLOAD_TRANSPORT` carrying its status; no response → `E_UPLOAD_TRANSPORT`, status null. nothing else changes.
3. `content.ts`: `ContentRequest` and `ContentReply` (`:30-42`) become the two unions above. `serve` (`:78-103`) posts `card` first, then the result of `extract`, then disconnects. `extract` (`:107-152`) takes `{ source_url }`, decides `x_article` itself as `xTarget(location.href)?.kind === "article"`, and drops `previewText`. add `card()`: first non-blank of `meta[property="og:title"]`, `document.title`; `meta[name="author"]`, `meta[property="article:author"]`; `meta[property="article:published_time"]`, `meta[name="date"]`, `time[datetime]`; `meta[property="og:site_name"]`, `location.hostname`; `meta[property="og:image"]`, `meta[name="twitter:image"]`, kept only when it resolves to http(s). delete `bind`, `download` and their section (`:292-325`), `content` (`:28`), `PREVIEW_MAX_CHARS` (`:44`) and the imports only they used.
4. `background.ts`, rewritten around the pump. keep, moved: the credential load (`:78-81`); the two menus and their listener (`:83-85`) plus a third, `show the drop`, in `contexts: ["browser_action"]`; `present` (`:198-211`), its pending value now `{ window_id, primary: string | null }`; the session read of `ensureSession` (`:256-261`); the fetch of `acquire` (`:378-381`); `inject` and `outsideContract` (`:389-448`) without `documentIds`, its waiter in a map by tab id; the receipt poll (`:449-487`) reduced to: while a focused port's primary is `Kept`, read `sourceAttempt` then `item` on `RECEIPT_POLL_MS`, keep a `Read` in memory; the sign-in flow (`:618-630`), which afterwards applies rule 7, wakes every record and presents again; the revoke of `disconnect` (`:643-648`), which no longer refuses while work is in flight; `addX`'s validation (`:675-686`) and its reply.
5. `background.ts`, new: the indexeddb store (open, all, get, commit, delete; inline, about 30 lines); `pump`, `run` (the four effects, the remembered confirm, the two questions), `classify` (the answers table and the two counts), `later`, `gate` as above; `click` per the protocol section; `sweep` and the pin; per port, the set of ids it has shown, deleted from the store on disconnect when settled; the picture: when a port's primary has `card.image`, `fetch` it once with `credentials: "omit"`, `referrerPolicy: "no-referrer"`, keep it when `image/*` and at most 2 MiB, send its bytes in the slip; `browserAction.setBadgeText({ text: badge(...) })` after every commit and every port change, no colour set; at startup, `pump` every record.
6. `background.ts`, deleted with no replacement: `__NEXUS_STORAGE_ORIGIN__` (`:16`); `PinnedSource`, `Bytes`, `Write`, `Operation` (`:28-66`); `operation`, `stopped`, `notice`, `revocationFailure`, `revoking` (`:69-73`); the permission listener (`:110-113`); `unresolved` through `attach` (`:115-150`); `viewCommand` (`:151-185`); `admit` (`:186-197`); `report`, `run`, `requireOrigins` (`:212-254`); `account`, `pin`, `add`, `accepted` (`:265-353`); the rest of `acquire`, its page-principal branch included (`:354-377`, `:382-388`); `sendPlacement` through `sendRemoval` (`:488-606`); `TERMINAL` and `VERIFICATION_REJECTIONS` (`:24-27`); the imports of `writeRefused` and `placementSettlement` (`:5-6`).
7. `apps/extension/manifest.json`: `version` `1.2.0`; `permissions` (`:28-37`) become `["<all_urls>", "identity", "scripting", "storage", "menus"]`; delete `optional_permissions` (`:52-55`).
8. `apps/web/scripts/build-extension.mjs`: delete the storage pin (`:37`, `:46`) and the origin pinning (`:56-63`).
9. `apps/extension/README.md`: say the client is an outbox and point here.

slip:

1. `popup.html`: `:3` loses `data-theme`; `:6` becomes `content="light dark"`; `:9` gains `blob:` in `img-src`; rewrite the comment (`:2`, `:7-8`).
2. `popup.tsx`, rewritten, about 120 lines. first statement after the css imports: set `document.documentElement.dataset.theme` from `matchMedia("(prefers-color-scheme: dark)")` and on its `change`. keep the port, `connect` and the external store (`:21-56`, `:88-89`) cut down to the two view types; `hello` on focus (`:57-72`) without the tab query. one `Slip` component and one row component; the first slip is the primary when the message names one. the cover makes a blob and its object url from the bytes in an effect and revokes it on cleanup. imports: `Announcement`, `fnv1a`, `components/ui/Control.module.css` styles, the two css files, the module css, the view types. no `Fact`, no chooser, no removal copy.
3. `popup.module.css`: rewritten from the paint table. the popup scrolls above 560 px because refusals never fold. tokens only; `lint:css-tokens` closes the bundle.

**hard cut.** no flag, no fallback, no second owner, no reader of an old shape. 1.1.8 keeps working against the same wire until it is replaced; nothing of it is stored, so nothing is migrated.

**budget.** pr 1 remains capped at +200; pr 2 ends at 2,004 handwritten lines across the ten client files and `drop.ts`, an accepted honest floor in place of the 1,900 cap. the remaining lines own the transition table, storage and request lifetimes, extraction and evidence, checked wire projections and the slip; `xShare.ts` and the server remain untouched.

the popup chunk was 335,322 bytes with 32 drawings at `7abe4fb9a`; record both again, and no drawing may remain.

**records to change with the code.** before deleting `docs/issues/release-extension-uncertain-filing-refusal.md` (its interface is gone), carry its stopped-oracle paragraph and the lines that keep it prohibited (`:6-10`, `:21`) into a new `extension-lost-answer-oracle-stopped.md`: that file is the prohibition's only home. delete `popup-ships-unreachable-route-glyphs.md` once no drawing ships, and amend `extension-popup-pointer-qualification.md` for the slip and drop's shared scrolling surface; refusals remain uncapped. rewrite `capture-confirmation-exceeds-client-deadline.md` to its backend half: the client resends the same confirm. amend `capture-conflicts-share-one-code.md`: the extension no longer reviews; it takes the independent evidence that record asks for, and the record stays open for the wire. in `docs/reauthoring.md`, add this cut to the firefox extension row (`:1094`) and a decision-log line that the 2026-12-09 outbox supersedes the 2026-10-13 crash-resume drop. amend `firefox-1-1-0-installed-qualification.md` for 1.2.0's owner checks. add `book-drop-server-phase.md` and `book-drop-handset.md` (the owner's signed-build checks: the permission prompt on update, one x share-row add of a post and one of an article, a pdf behind a real login).

## acceptance

real firefox, headless, through pr 1's driver. cases name controls by role and accessible name, never by class. an absence is asserted once, after a presence anchor on the same slip. each case times its own gestures against the doherty bounds: from the dispatch time `click_toolbar`, `press`, `link_menu` or `toolbar_menu` returns to the popup's `Date.now()` in a `MutationObserver`, armed before a press with the awaited text asserted absent; a toolbar click makes a new document, so text already there at the first read is bounded by that read. a gesture that opens the popup is seen no sooner than chrome's `popupshown` on its panel, which ends the panel's opening transition, so its time is the later of the two. a measured interval understates by under 4 ms and overstates by under 6 ms (pr 1's probe). items are counted with `held`.

1. **red.** write pr 2's cases first and record each failing on the baseline. the controls must pass there, pressing `allow access` when 1.1.8 offers it.
   - *not blocked.* add `slow.pdf` from `links.html` and hold its body. in a second tab click the toolbar on `article.html`. the second slip reaches `in nexus` while the first still says `added`. release the body; the first follows.
   - *safe to close.* load `article.html`, go offline, click; at `added` close the tab and the popup; zero items. online: one item.
   - *restart.* load, go offline, click, `added`; zero items. quit firefox, start it on the same profile, install again, go online: one item.
   - *undo.* click, and at `in nexus` press `undo`: `undone`, zero items. again offline: `added`, `undo`, `undone`; online: zero items. again online, pressed the moment it is offered: `undone` in the end and zero items, whichever stage the press caught. an undo against a write held unanswered is not staged (see the oracle note); the model carries it.
   - *again.* `add link to nexus` on `paper.pdf`, `undo`, `add again`: one item, and it is the pdf's.
   - *already.* with the item present, click: `already in your library`, a control named `open`, none named `undo`, still one item. the same through `add link to nexus` on a link to it: the popup opens on that slip.
   - *first glance.* `article.html`: its title, author, date and a loaded picture (`naturalWidth > 0`) within 400 ms. the pdf link: a cloth cover in `--cloth-<n>` with no text and no `img`, titled beside it with its link text.
   - *reading.* `heavy.html`: `reading` within 400 ms, then `added`. close the tab while it says `reading`: on the next open the drop lists it as `not added` with its reason, and zero items.
   - *refused unseen.* go offline, `add link to nexus` on the link to `article.html`, close the popup at `added`, go online: the badge shows `!`. `show the drop`: the row says `not added` with its reason. close: the badge is empty and the row is gone.
   - *peek.* `show the drop` on `article.html` with nothing waiting: the popup opens, zero items. the same holds when its first focus arrives after five seconds. after dismissing a peek before it focuses, a direct toolbar click still adds the active tab.
   - *signed out.* on a fresh profile, click: `added`, `sign in to send`. sign in: one item.
   - *refused.* click on `empty.html`: `not added` and its reason, zero items.
   - *x link.* `add link to nexus` on the x link: `added`, then `in nexus`; one item for that url.
   - *control: article.* a toolbar click on `article.html` yields one item with its title.
   - *control: files.* `add link to nexus` on `paper.pdf` and on `book.epub` yields one item each.
   - *control: cookie.* visit `gate.html`, then add `gated.pdf` by link and, separately, by a toolbar click on its tab: one item each. red here on the candidate is a finding for the owner, not a prompt to restore the page-principal download.
2. **green.** every case passes twice in a row on the candidate. `./scripts/test` passes. tlc repeats the model results from the committed files: `java -cp tla2tools.jar tlc2.TLC -config BookDrop.cfg BookDrop.tla`, the same with `BookDropSolo.cfg` and again with its `Lone = a`; each mutation as `BookDrop.cfg` with its one constant flipped and the `PROPERTIES` line dropped, since an invariant trace needs no liveness; and each witness as `BookDrop.cfg` with the `PROPERTIES` line dropped and `INVARIANTS` naming that witness alone, run against `BookDropReach.tla`.
3. **refactor.** bring the code to the house rules (`justify-*` comments where they apply), count the lines against the budget, take one independent adversarial review of the final diff, then delete the cases and fixtures and rerun `./scripts/test` on the cleaned head. keep the driver and the model.

model results of 2026-12-09, to be reproduced at step 2:

| configuration | result |
| --- | --- |
| `BookDrop.cfg` | no error: six invariants and `Settles`. 80,083,607 states generated, 4,560,552 distinct, depth 67. 51 min 23 s; the invariants alone, 70 s |
| `BookDropSolo.cfg` | no error: `SoloSettles` over the same graph. `Lone = b`, 41 min 24 s; `Lone = a`, 36 min 32 s |
| eight mutations | each violates the property it names, in traces of 12, 7, 7, 13, 8, 21, 3 and 2 states |
| fourteen witnesses | each reached, in traces of 7 to 38 states |

run on 18 cores, the three liveness checks side by side; allow an hour for each. the files checked: `BookDrop.tla` sha256 `117d8e5af858380a1d5a4d1fddf6a5c667f9fe1d475b6708d56ed433543c5d66`, `BookDrop.cfg` `70201d76…1473`, `BookDropSolo.cfg` `4ba60d3f…226e`, `BookDropReach.tla` `da8db610…5247`.

the x share row runs only on x's own pages and is not staged; it is the owner's hand check.

## trade-offs and non-goals

stated, not absorbed.

- **the read stays in the tab (owner).** `added` waits on readability, and a tab closed while the slip says `reading` loses the click, visibly. i recommended storing the raw html and extracting from the copy; the owner preferred output identical to today's. the record's `Origin` hides where extraction ran, so that choice can be reversed inside `content.ts` and the shell's `click` without touching the machine.
- **undo dies with the popup (owner).** a mistake noticed a minute later is removed in the app. an item queued offline cannot be cancelled once its popup has closed. the prototype's undo on rows of the drop is gone.
- **crash-resume returns.** the owner dropped it on 2026-10-13 (#600); a durable outbox is that decision reversed, at the cost of an indexeddb store and the write-ahead rule. a later change to the store's shape empties it: clicks still queued at that update are lost.
- **undo while sending completes the send first.** an undo pressed during a large pdf's upload finishes the upload, then removes the item. the cheaper path is unsafe; the model's `LetLand` trace is why.
- **a 409 names no cause.** the shell spends one read, and for a capture one delete, to learn whether a refused write is dead. another save taking the url costs a lap, and the third refuses; a removal elsewhere costs no lap but, for a capture in flight, one more upload. a write refused seven times running without a verdict, about two minutes, is taken as refused for good; if it was a long-busy database after all, a copy still in the network could land under a slip that said `not added` or `undone`. the server phase should give the fence, the target and busy their own codes, and a cancelled send id a tombstone; the questions then collapse to reading one answer.
- **the verdict assumes one reader.** leaving a shared library, or another reader's unpublished x work resolving, can take an item out of sight without moving the removal revision (`users.py:3-5`). a write judged dead could then land: an item under a slip that said `already`, `undone` or `not added`. the `Leave` mutation is that trace. nothing in this cut closes it; the tombstone would.
- **a 5xx is waited out.** a write nexus answers with 5xx is resent every minute for as long as it does. the drop shows it; the badge does not. today's client stops everything on `E_INTERNAL`.
- **an upload must fit one capability.** a file that cannot be put inside 300 s (`python/nexus/config.py:160`) is refused on its second expiry; today's client fails on the first.
- **an undo nexus refuses, and a change of account, leave what they found.** a refused undo or an unsettled write handed over says so in its refusal; a handed-over `Kept` instead says `already in your library` to the new account while the item remains in the first.
- **undo re-reads the removal guard.** `Remove` takes the acquisition revision in the effect that uses it, on every try. an item saved again elsewhere in those seconds is removed with it.
- **a defect is not a verdict.** an answer the client cannot decode refuses its record without knowing what landed. that is a bug to fix when seen, not a state to design for.
- **one all-sites permission.** firefox asks once when 1.2.0 replaces 1.1.8. the page-principal download of a same-origin link is deleted; every file is fetched by the background with the browser's cookies, as pdf tabs and cross-origin links already are. *control: cookie* is the proof.
- **a file's bytes are fetched after `added`.** a link that later proves not to be a pdf or epub, or to be too large, becomes `not added` after the popup may have closed. so does an article too large for nexus. the badge and the drop are how the reader learns.
- **readable is not the drop's business.** a record is settled once nexus holds the item. extraction failing afterwards shows in imports, and on the slip only while it is open.
- **the cloth is untitled.** the 16 px title beside it names the book; a bare board can look like a picture still on its way.
- **the picture costs one request.** the background fetches the page's declared image, without cookies or referrer, only while a popup shows that slip. it is never stored and never reaches nexus, which has no cover column for these kinds.
- **a failed page-read store write can lose the click.** a page read whose `put` fails for any cause but quota ends with no record; rule 1 holds because it never said `added`.
- **a toolbar birth can fail silently.** if its store write fails, `hello` opens the drop without a reason specific to that click.
- **a link birth can fail silently.** if its store write fails, the link menu opens the drop without a reason specific to that click.
- **the drop needs indexeddb.** a store that cannot open stops the drop; failure messages do not infer firefox's privacy settings. a failed drop read shows a lone `not added` slip in place of the drop until the next read succeeds; stored records are untouched.
- **a stalled body holds its fetch.** after headers, the read waits until the browser ends it, an offered undo aborts it, or a restart discards the run; the header timeout does not bound the body.
- **no lost-answer oracle in the lab.** an earlier one was stopped by automatic review and its record forbids retrying or rerouting it. the property rests on the model and on the seven server facts above. the owner may lift this; nothing here assumes it.
- **five times fewer lines was not reached.** the owner's mutable fields go from 19 to none, its phases and flags to eight stages and four effects, the popup's controls to four verbs. the honest floor is accepted: what remains is reduction, decoding, readability and x's share menu, which this design does not touch, and the verdict costs what the modal review used to.
- not in this cut: any server change; a cover or added date in nexus; admitting at create so `in nexus` precedes the upload; fetching article links on the server; undo until the first highlight or note; distinct conflict codes and the tombstone; the lit toolbar mark; chrome; android. all but the last three are the server phase, which waits on the rust acquisition milestone (`docs/rust-migration-prs.md` rows 16 and 18) **(owner)**.
