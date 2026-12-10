// The drop: one record per click, every transition it makes, and what the
// popup is told. Pure: no browser, network, clock or randomness. background.ts
// stores the records and runs their effects. The contract is docs/book-drop.md;
// docs/models/BookDrop.tla checks it, and each transition names its action there.
import type { Schema } from "@/lib/api/wire";
import { CONTENT_TYPE, type CaptureFailure, type ReceiptSummary, type SaveTarget } from "@/extension/capture";

declare const __NEXUS_ORIGIN__: string;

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

// what the popup is told
export type Disc = "off" | "on" | "breathing";
export interface Read { readable: boolean; summary: ReceiptSummary | null }   // learnt while a popup is open; never stored
export interface Slip { id: string; url: string; card: Card; cover: { bytes: ArrayBuffer; type: string } | null; discs: [Disc, Disc, Disc];
                        word: "reading" | "added" | "in nexus" | "already in your library" | "undoing" | "undone" | "not added";
                        tail: string | null; verbs: ("undo" | "open" | "sign in" | "add again")[]; open_url: string | null }
export interface ViewMessage { primary: string | null; slips: Slip[] }   // the primary, then refusals, then the rest, newest first
export type ViewCommand = { kind: "hello"; window_id: number } | { kind: "undo"; id: string } | { kind: "again"; id: string } | { kind: "sign_in" };

/** A click: the model's Click. */
export function held(id: string, at: number, url: string, origin: Origin, card: Card): DropRecord {
  return { id, at, url, origin, card, laps: 0, stage: { at: "Held" } };
}

/** A click nexus is never asked about. */
export function refused(id: string, at: number, url: string, card: Card, failure: CaptureFailure): DropRecord {
  return { id, at, url, origin: { kind: "None" }, card, laps: 0, stage: { at: "Refused", failure } };
}

/** What the shell runs next, the model's Look, Deliver and Remove; null: settled. */
export function effect(record: DropRecord): Effect | null {
  const stage = record.stage;
  switch (stage.at) {
    case "Held": return { kind: "Lookup", url: record.url };
    case "Bound": return { kind: "Fetch", url: record.url };
    case "Asked": case "Retracting": return { kind: "Deliver", write: stage.write };
    case "Removing": return { kind: "Remove", media_id: stage.media_id };
    case "Kept": case "Undone": case "Refused": return null;
  }
}

/** The settle table. A pair it does not list returns the record unchanged, so
    a late answer cannot move a record that has moved on. A Conflict is the
    model's Dead, earned by the shell's Again, Moved, Probe and Judge. */
export function settle(record: DropRecord, outcome: Outcome): DropRecord {
  const to = (next: Stage, laps = record.laps): DropRecord => ({ ...record, laps, stage: next });
  const stage = record.stage;
  switch (stage.at) {
    case "Held": { // Looked
      if (outcome.kind === "Refused") return to({ at: "Refused", failure: outcome.failure });
      if (outcome.kind !== "Looked") return record;
      const { lookup, send_id } = outcome;
      const { item, target, source } = lookup;
      if (item?.has_readable_copy && target !== null) {
        const all = item.placements.all_membership;
        if (all.retained) return to({ at: "Kept", media_id: target.media_id, attempt_id: item.source_attempt?.id ?? null, mine: false });
        return to({ at: "Asked", write: { kind: "Retain", library_id: all.library_id, media_id: target.media_id,
          request: { included: true, expected_order_revision: all.order_revision, expected_removal_revision: lookup.expected_removal_revision } } });
      }
      // Nexus knows x urls that xTarget does not, and saves them whatever was taken.
      if (source.kind === "XStatus") return to({ at: "Asked", write: { kind: "Source",
        request: { id: send_id, url: record.url, expected_target: target, expected_removal_revision: lookup.expected_removal_revision } } });
      const origin = record.origin;
      if (origin.kind === "Page") return to({ at: "Asked", write: capture(record.url, lookup, origin.payload, send_id) });
      if (origin.kind === "File") return to({ at: "Bound", lookup, send_id });
      // justify-defect: only refused() makes a None record, and no transition returns a Refused record to Held.
      if (origin.kind === "None") throw new Error("a record born refused was looked up");
      // XStatus: xTarget saw a status nexus does not, and nexus wants bytes this click never took.
      return to(refusal("E_CAPTURE_CONTENT", "nexus couldn’t read this page."));
    }
    case "Bound":
      if (outcome.kind === "Refused") return to({ at: "Refused", failure: outcome.failure });
      return outcome.kind === "Fetched" ? to({ at: "Asked", write: capture(record.url, stage.lookup, outcome.payload, stage.send_id) }) : record;
    case "Asked":
      if (outcome.kind === "Landed") return to({ at: "Kept", media_id: outcome.media_id, attempt_id: outcome.attempt_id, mine: outcome.mine }); // Got
      if (outcome.kind === "Refused") return to({ at: "Refused", failure: outcome.failure });
      if (outcome.kind !== "Conflict") return record;
      // Dead. Only a revision moved: the next lookup reads the new one, and spends no lap.
      if (!outcome.target_moved) return to({ at: "Held" });
      return record.laps < 2 ? to({ at: "Held" }, record.laps + 1)
        : to(refusal("E_RESOURCE_CONFLICT", "this link kept changing in nexus. try again."));
    case "Retracting": // Retracted; Dead
      if (outcome.kind === "Landed" && outcome.mine) return to({ at: "Removing", media_id: outcome.media_id });
      return outcome.kind === "Landed" || outcome.kind === "Conflict" || outcome.kind === "Refused" ? to({ at: "Undone" }) : record;
    case "Removing": // Removed
      if (outcome.kind === "Removed") return to({ at: "Undone" });
      return outcome.kind === "Refused"
        ? to({ at: "Refused", failure: { ...outcome.failure, message: "couldn’t undo this. it is in your library; remove it there." } }) : record;
    case "Kept": case "Undone": case "Refused":
      return record;
  }
}

/** The press, the model's Undo. While Asked it lets the write land (rule 6). */
export function undo(record: DropRecord): DropRecord {
  const stage = record.stage;
  switch (stage.at) {
    case "Held": case "Bound": return { ...record, stage: { at: "Undone" } };
    case "Asked": return own(stage.write) ? { ...record, stage: { at: "Retracting", write: stage.write } } : record;
    case "Kept": return stage.mine ? { ...record, stage: { at: "Removing", media_id: stage.media_id } } : record;
    case "Retracting": case "Removing": case "Undone": case "Refused": return record;
  }
}

export function canUndo(record: DropRecord): boolean {
  const stage = record.stage;
  switch (stage.at) {
    case "Held": return true;
    case "Bound": return stage.lookup.target === null;
    case "Asked": return own(stage.write);
    case "Kept": return stage.mine;
    case "Retracting": case "Removing": case "Undone": case "Refused": return false;
  }
}

/** Undone → Held, laps 0; else unchanged. */
export function again(record: DropRecord): DropRecord {
  return record.stage.at === "Undone" ? { ...record, laps: 0, stage: { at: "Held" } } : record;
}

/** Rule 7: another account signed in. Laps spent against the first account's
    library are not spent against the second's. */
export function handover(record: DropRecord): DropRecord {
  switch (record.stage.at) {
    case "Held": case "Bound": return { ...record, laps: 0, stage: { at: "Held" } };
    case "Asked": case "Retracting": case "Removing":
      return { ...record, stage: refusal("E_CAPTURE_CHANGED", "signed in to another account before this finished. it may be in the first.") };
    case "Kept": return { ...record, stage: { ...record.stage, mine: false } };
    case "Undone": case "Refused": return record;
  }
}

/** The slip designer's table, as code. The read's summary comes before the
    stored card once the item is readable: until then nexus titles it by a
    placeholder (`X post <id>`, the filename). The shell adds the cover. */
export function slip(record: DropRecord, gate: Gate, read: Read | null): Slip {
  const summary = read?.readable ? read.summary : null;
  // creditNamesForRole's labels (lib/contributors/credits.ts:52-55), inline: drop.ts imports from capture.ts only.
  const authors = summary?.contributors.flatMap(credit => credit.role === "author"
    ? credit.credited_name.trim() || credit.contributor_display_name?.trim() || [] : []).join(", ");
  const card: Card = summary === null ? record.card : { ...record.card, title: summary.title || record.card.title,
    byline: authors || record.card.byline, published: summary.original_published_date ?? record.card.published };
  const base = { id: record.id, url: record.url, card, cover: null, open_url: null };
  const stage = record.stage;
  switch (stage.at) {
    case "Held": case "Bound": case "Asked": {
      const undoable: Slip["verbs"] = canUndo(record) ? ["undo"] : [];
      if (gate === "open") return { ...base, discs: ["on", "breathing", "off"], word: "added",
        tail: stage.at === "Bound" ? "fetching the file" : "sending", verbs: undoable };
      const tail = { offline: "will send when it can reach nexus", signed_out: "sign in to send", outdated: "update the extension to send" }[gate];
      return { ...base, discs: ["on", "off", "off"], word: "added", tail, verbs: gate === "signed_out" ? [...undoable, "sign in"] : undoable };
    }
    case "Kept": {
      const readable = read?.readable ?? false;
      const media_id = read?.summary?.media_id ?? stage.media_id;   // the read follows the attempt to the item that holds it
      const open_url = readable ? `${__NEXUS_ORIGIN__}/media/${media_id}`
        : `${__NEXUS_ORIGIN__}/imports?selected=${encodeURIComponent(`media:${media_id}`)}`;
      if (!stage.mine) return { ...base, open_url, discs: ["on", "on", readable ? "on" : "off"], word: "already in your library", tail: null, verbs: ["open"] };
      return { ...base, open_url, discs: ["on", "on", readable ? "on" : "breathing"], word: "in nexus",
        tail: readable ? "ready" : "being read", verbs: ["undo", "open"] };
    }
    case "Retracting": case "Removing":
      return { ...base, discs: ["breathing", "off", "off"], word: "undoing", tail: null, verbs: [] };
    case "Undone":
      return { ...base, discs: ["off", "off", "off"], word: "undone", tail: "nothing was kept", verbs: ["add again"] };
    case "Refused":
      return { ...base, discs: ["off", "off", "off"], word: "not added", tail: stage.failure.message, verbs: [] };
  }
}

/** `!` while a refusal waits to be shown, or while unsettled records wait on sign-in or an update. */
export function badge(records: DropRecord[], shown: ReadonlySet<string>, gate: Gate): "!" | "" {
  const stalled = gate === "signed_out" || gate === "outdated";
  return records.some(record => record.stage.at === "Refused" ? !shown.has(record.id) : stalled && effect(record) !== null) ? "!" : "";
}

/** A write is own when it binds no existing item; undo may take back only those. */
function own(write: Write): boolean {
  switch (write.kind) {
    case "Source": return write.request.expected_target === null;
    case "Capture": return write.request.source_binding.target === null;
    case "Retain": return false;
  }
}

/** The capture write as background.ts built it, under this record's send id. */
function capture(url: string, lookup: SaveTarget, payload: Payload, send_id: string): Write {
  // justify-defect: settle reaches a capture only for a Browser source; an XStatus source takes the Source row first.
  if (lookup.source.kind !== "Browser") throw new Error("browser capture requires browser source");
  return { kind: "Capture", blob: payload.blob, removal_revision: lookup.expected_removal_revision,
    request: { id: send_id, kind: payload.kind, source_url: url, filename: payload.filename, content_type: CONTENT_TYPE[payload.kind],
      size_bytes: payload.size, sha256: payload.sha256, source_binding: { x_article_id: lookup.source.x_article_id, target: lookup.target } } };
}

function refusal(code: string, message: string): Stage {
  return { at: "Refused", failure: { code, message, status: null } };
}
