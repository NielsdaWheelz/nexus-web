"use client";

// Reader marks retain the captured quotation; the highlight's one optional body
// is edited through its permanent local writing document. Placement never changes
// writing: unresolved captures remain beside their literal quotation.
import type { Dispatch, SetStateAction } from "react";
import { assertNever } from "@/lib/assertNever";
import type { SourceArrivalApplyTarget, SourceArrivalContext, SourceArrivalOutcome } from "@/lib/reader/sourceArrival";
import { createHighlightIntent, type Intent } from "@nexus/authored/commands";
import { emptyBody, type NoteBody, type BodyJson } from "@nexus/authored/body";
import { captureExcerpt, createPlainExcerpt, excerptCanonicalProof, excerptClipped, type ExcerptBody, type ExcerptView } from "@nexus/authored/excerpt";
import { normalizeQuote, passageId, passageKey } from "@nexus/authored/identity";
import type { AuthoredStore, HighlightColor, Locator, PassageState, QueryResult, SelectionCapture, SelectionLocation, ResourceProjection } from "@nexus/authored/types";
import type { PreparedResource, PreparedResources } from "@/lib/resources/preparedResources";
import type { LocalCommit, WritingRuntime } from "@/lib/notes/runtime";
import { ScopeQuoteScanner, normalizeScopeText, sourcePassageRange } from "@nexus/authored/scope";
import type { DraftAnchor, Inspection, Mark, MarkAnchor, Reader } from "./DocumentReader";
import { readingPublicationIdentity, type ReaderDocument, type ReaderTarget, type TextDocument, type TextUnit } from "./model";

const CONTEXT = 64;
const PAGE = 100;
const WHITE = /[\p{White_Space}\u001c-\u001f]/u;

export type Placement =
  | { readonly kind: "placed"; readonly anchor: MarkAnchor }
  | { readonly kind: "unlocated" }
  | { readonly kind: "unavailable" };
export interface ReaderAnnotation {
  /** The highlight uuid; marks and reader events carry it. */
  readonly id: string;
  readonly ref: string;
  readonly sourceRef: string;
  readonly color: HighlightColor;
  readonly selection: SelectionLocation;
  /** The row's data; its excerpt is non-null, and full once a clipped quote is filled. */
  readonly projection: ResourceProjection;
  /** null until this row has a complete display; existing displays survive refresh. */
  readonly display: { readonly projection: ResourceProjection; readonly resources: PreparedResources } | null;
  readonly readingRef: string;
  readonly placement: Placement;
  readonly body: NoteBody | null;
}
export interface AnnotationsState {
  readonly status: "loading" | "ready" | "failed";
  readonly error: unknown;
  /** Placed in document order, then unlocated; each id once. */
  readonly annotations: readonly ReaderAnnotation[];
  /** Topmost first: the narrower of two overlapping marks paints and hits first. */
  readonly marks: readonly Mark[];
}
/** The literal label and kind captured into the source stub with a new highlight. */
export interface SourceLabel {
  readonly kind: string;
  readonly label: string;
}

const highlightRef = (id: string) => `highlight:${id}`;
const mediaRef = (id: string) => `media:${id}`;
const chars = (text: string) => [...text];

/** The canonical owner of a mounted unit's offsets, or null for a public source unit. */
function ownerOf(doc: TextDocument, mediaId: string, unit: TextUnit): { mediaId: string; generation: number | null; fragment: string; captureId: string | null } | null {
  if (unit.xPost) return unit.xPost.owner ? { mediaId, generation: null, fragment: unit.xPost.owner.fragment_id, captureId: unit.xPost.owner.capture_id } : null;
  if (doc.part) return { mediaId: doc.part.mediaId, generation: doc.part.generation, fragment: unit.id, captureId: null };
  return { mediaId, generation: doc.generation, fragment: unit.id, captureId: null };
}

/** Every source whose highlights may paint on this publication. */
export function annotationSources(doc: ReaderDocument | null, mediaId: string): string[] {
  if (doc?.kind !== "text") return [mediaRef(mediaId)];
  const owners = new Set<string>();
  for (const unit of doc.units) {
    const owner = ownerOf(doc, mediaId, unit);
    if (owner) owners.add(owner.captureId ? `fragment:${owner.fragment}` : mediaRef(owner.mediaId));
  }
  return owners.size ? [...owners] : [mediaRef(doc.part?.mediaId ?? mediaId)];
}

/** A text selection's passage identity, exactly as the server's `text_quote` derives it:
 * NFC, every whitespace run one space, the normalized quote and the nearest 64 normalized
 * scalars each side, stripped of spaces only (python `strip` keeps U+FEFF; JS `trim` does
 * not). Raw code point offsets enter NFC space through their own normalized prefixes. */
export interface PassageKey { readonly normalized_exact: string; readonly prefix: string; readonly suffix: string }
const strip = (text: string) => text.replace(/^ +| +$/gu, "");
function collapse(text: string): { normalized: string[]; boundaries: number[] } {
  const nfc = chars(text.normalize("NFC"));
  const normalized: string[] = [];
  const boundaries = [0];
  for (let i = 0; i < nfc.length;) {
    let j = i + 1;
    if (WHITE.test(nfc[i]!)) { while (j < nfc.length && WHITE.test(nfc[j]!)) j++; normalized.push(" "); }
    else normalized.push(nfc[i]!);
    boundaries.push(j);
    i = j;
  }
  return { normalized, boundaries };
}
function passageOf(text: string, start: number, end: number): PassageKey | null {
  const raw = chars(text);
  const exact = strip(collapse(raw.slice(start, end).join("")).normalized.join(""));
  // whitespace alone has no passage identity; the highlight still keeps its literal capture.
  if (!exact) return null;
  const { normalized, boundaries } = collapse(text);
  const nfcStart = chars(raw.slice(0, start).join("").normalize("NFC")).length;
  const nfcEnd = chars(raw.slice(0, end).join("").normalize("NFC")).length;
  let from = boundaries.findIndex(boundary => boundary >= nfcStart);
  let to = boundaries.findLastIndex(boundary => boundary <= nfcEnd);
  while (from < to && normalized[from] === " ") from++;
  while (to > from && normalized[to - 1] === " ") to--;
  return { normalized_exact: exact, prefix: strip(normalized.slice(Math.max(0, from - CONTEXT), from).join("")),
    suffix: strip(normalized.slice(to, to + CONTEXT).join("")) };
}

export interface Capture {
  readonly sourceRef: string;
  /** passage_ref is bound when the command commits, through the permanent passage binding. */
  readonly selection: SelectionCapture;
  /** The passage owner is the text whose context keyed it: a part keys its own slice. */
  readonly passage: (PassageKey & { readonly source_ref: string }) | null;
}

/** The exact local capture of one reader selection; null when this source grants no annotation. */
export function captureSelection(doc: ReaderDocument, mediaId: string, anchor: DraftAnchor, body: ExcerptBody | null, excerptStart: number | null, excerptEnd: number | null): Capture | null {
  if (anchor.kind === "pdf") {
    // the shared pdf canonicalization admits at most 512 quads and a 2000-code-point quote.
    if (doc.kind !== "pdf" || doc.generation === null || anchor.quads.length > 512 || chars(anchor.exact).length > 2000) return null;
    const locator: Locator = { type: "pdf_page_geometry", media_id: mediaId, page_number: anchor.page, quads: anchor.quads.map(quad => ({ ...quad })),
      exact: anchor.exact, prefix: null, suffix: null, text_quote_selector: { exact: anchor.exact, prefix: null, suffix: null }, projection: null };
    // a geometric pdf selection has no textual passage anchor.
    return { sourceRef: mediaRef(mediaId), passage: null, selection: { publication: { kind: "reader", generation: doc.generation }, locator,
      quote_exact: anchor.exact, prefix: null, suffix: null, passage_ref: null, excerpt: createPlainExcerpt("", anchor.exact, "", "plain") } };
  }
  if (doc.kind !== "text" || body === null || excerptStart === null || excerptEnd === null) return null;
  const unit = doc.units.find(candidate => candidate.id === anchor.unit);
  const owner = unit && ownerOf(doc, mediaId, unit);
  if (!unit || !owner) return null;
  const text = chars(unit.text);
  if (anchor.start < 0 || anchor.end > text.length || anchor.end <= anchor.start) return null;
  const exact = text.slice(anchor.start, anchor.end).join("");
  const prefix = text.slice(Math.max(0, anchor.start - CONTEXT), anchor.start).join("");
  const suffix = text.slice(anchor.end, anchor.end + CONTEXT).join("");
  if (excerptCanonicalProof(body).emitted !== text.slice(excerptStart, excerptEnd).join("")) return null;
  const extentIdentity = owner.captureId ? `capture:${owner.captureId}` : readingPublicationIdentity(doc);
  if (extentIdentity === null) return null;
  const excerpt = captureExcerpt({ ...body, source_extent: { reading_ref: owner.captureId ? `fragment:${owner.fragment}` : mediaRef(mediaId), document_identity: extentIdentity, fragment_id: owner.fragment, start_offset: unit.sourceStartOffset + excerptStart, end_offset: unit.sourceStartOffset + excerptEnd }, truncated_before: false, truncated_after: false });
  if (owner.captureId) {
    const sourceRef = `fragment:${owner.fragment}`;
    const locator: Locator = { type: "x_capture_offsets", capture_id: owner.captureId, fragment_id: owner.fragment, start_offset: anchor.start, end_offset: anchor.end, text_quote_selector: { exact, prefix, suffix } };
    const passage = passageOf(unit.text, anchor.start, anchor.end);
    return { sourceRef, passage: passage && { ...passage, source_ref: sourceRef }, selection: { publication: { kind: "x_capture", capture_id: owner.captureId }, locator, quote_exact: exact, prefix, suffix, passage_ref: null, excerpt } };
  }
  const offsets = { media_id: owner.mediaId, fragment_id: owner.fragment, start_offset: anchor.start + unit.sourceStartOffset,
    end_offset: anchor.end + unit.sourceStartOffset, media_kind: null, text_quote_selector: { exact, prefix, suffix } };
  const locator: Locator = doc.format === "epub" ? { type: "epub_fragment_offsets", section_id: null, ...offsets } : { type: "web_text_offsets", ...offsets };
  const passage = passageOf(unit.text, anchor.start, anchor.end);
  return { sourceRef: mediaRef(owner.mediaId), passage: passage && { ...passage, source_ref: doc.part ? mediaRef(mediaId) : mediaRef(owner.mediaId) },
    selection: { publication: owner.generation === null ? null : { kind: "reader", generation: owner.generation },
      locator, quote_exact: exact, prefix, suffix, passage_ref: null, excerpt } };
}

/** Units whose offsets this source owns, keyed by canonical fragment. */
export function sourceUnits(doc: TextDocument, mediaId: string, source: string): { unit: TextUnit; generation: number | null; fragment: string }[] {
  return doc.units.flatMap(unit => {
    const owner = ownerOf(doc, mediaId, unit);
    return owner && owner.captureId === null && owner.mediaId === source ? [{ unit, generation: owner.generation, fragment: owner.fragment }] : [];
  });
}

/** Where a saved selection paints on this publication; null when it belongs elsewhere. */
export function placeSelection(doc: ReaderDocument, mediaId: string, selection: SelectionLocation): Placement | null {
  const { locator, publication } = selection;
  if (locator.type === "pdf_page_geometry") {
    if (doc.kind !== "pdf" || locator.media_id !== mediaId) return null;
    return publication?.kind === "reader" && doc.generation !== null && publication.generation === doc.generation
      ? { kind: "placed", anchor: { kind: "pdf", page: locator.page_number, quads: locator.quads } } : { kind: "unlocated" };
  }
  if (doc.kind === "text" && locator.type === "x_capture_offsets") {
    const unit = doc.units.find(candidate => candidate.xPost?.owner?.capture_id === locator.capture_id && candidate.xPost.owner.fragment_id === locator.fragment_id);
    if (!unit) return null;
    const text = chars(unit.text);
    return locator.start_offset >= 0 && locator.end_offset <= text.length && locator.start_offset < locator.end_offset && text.slice(locator.start_offset, locator.end_offset).join("") === selection.quote_exact
      ? { kind: "placed", anchor: { kind: "text", unit: unit.id, start: locator.start_offset, end: locator.end_offset } } : { kind: "unlocated" };
  }
  if (doc.kind !== "text" || !("media_id" in locator)) return null;
  const units = sourceUnits(doc, mediaId, locator.media_id);
  if ("fragment_id" in locator) {
    const mounted = units.find(entry => entry.fragment === locator.fragment_id);
    if (mounted) {
      const text = chars(mounted.unit.text);
      const start = locator.start_offset - mounted.unit.sourceStartOffset;
      const end = locator.end_offset - mounted.unit.sourceStartOffset;
      const same = publication?.kind === "reader" && publication.generation === mounted.generation;
      // a part mounts a slice of its source fragment; offsets outside it belong to another part.
      if (doc.part && (start < 0 || end > text.length)) return null;
      if (start >= 0 && end <= text.length && start < end && (same || text.slice(start, end).join("") === selection.quote_exact))
        return { kind: "placed", anchor: { kind: "text", unit: mounted.unit.id, start, end } };
    } else if (doc.part || locator.media_id !== mediaId) return null;
  }
  // Relocation reads only the whole owning publication; parts and threads show their own slice.
  if (doc.part || locator.media_id !== mediaId || !selection.quote_exact) return { kind: "unlocated" };
  const found: MarkAnchor[] = [];
  const prefix = normalizeQuote(selection.prefix ?? ""), suffix = normalizeQuote(selection.suffix ?? "");
  for (const { unit } of units) {
    for (let at = unit.text.indexOf(selection.quote_exact); at >= 0; at = unit.text.indexOf(selection.quote_exact, at + 1)) {
      const start = chars(unit.text.slice(0, at)).length, end = start + chars(selection.quote_exact).length;
      found.push({ kind: "text", unit: unit.id, start, end });
    }
  }
  const fits = (anchor: Extract<MarkAnchor, { kind: "text" }>) => {
    const text = chars(doc.units.find(unit => unit.id === anchor.unit)!.text);
    const before = normalizeQuote(text.slice(Math.max(0, anchor.start - CONTEXT), anchor.start).join(""));
    const after = normalizeQuote(text.slice(anchor.end, anchor.end + CONTEXT).join(""));
    // saved context must overlap real text; an empty edge never vouches for a candidate.
    return (!prefix || before !== "" && (prefix.endsWith(before) || before.endsWith(prefix))) &&
      (!suffix || after !== "" && (suffix.startsWith(after) || after.startsWith(suffix)));
  };
  const unique = found.length === 1 ? found : found.filter(anchor => anchor.kind === "text" && fits(anchor));
  return unique.length === 1 ? { kind: "placed", anchor: unique[0]! } : { kind: "unlocated" };
}

/** A saved passage uses only this mounted source. Capture hints stay immutable;
 * missing or changed provenance needs one normalized quote in its owned units. */
function locatePassage(doc: ReaderDocument, mediaId: string, passage: PassageState, canonicalSourceRef: string | null): {
  target: ReaderTarget; inspection: Inspection;
} | null {
  const ownReading = passage.source_ref === mediaRef(mediaId);
  const { locator, publication, quote_exact } = passage.capture.value;
  if (locator?.type === "x_capture_offsets") {
    const placed = placeSelection(doc, mediaId, { locator, publication, quote_exact, prefix: passage.prefix, suffix: passage.suffix, passage_ref: `passage_anchor:${passage.anchor_id}` });
    if (placed?.kind !== "placed" || placed.anchor.kind !== "text") return null;
    const anchor = placed.anchor;
    return { target: { kind: "range", unit: anchor.unit, start: anchor.start, end: anchor.end }, inspection: { identity: doc.identity, anchors: [anchor], pages: [], precision: "exact" } };
  }
  const source = locator && "media_id" in locator ? mediaRef(locator.media_id) : canonicalSourceRef ?? passage.source_ref;
  if (!ownReading && !annotationSources(doc, mediaId).includes(source)) return null;
  const capturedGeneration = locator?.type === "pdf_page_geometry" && doc.kind === "pdf" ? doc.generation
    : locator && "media_id" in locator && "fragment_id" in locator && doc.kind === "text"
      ? sourceUnits(doc, mediaId, locator.media_id).find(entry => entry.fragment === locator.fragment_id)?.generation ?? null : null;
  if (publication?.kind === "reader" && capturedGeneration !== null && publication.generation === capturedGeneration &&
      locator && (locator.type === "web_text_offsets" || locator.type === "epub_fragment_offsets" || locator.type === "pdf_page_geometry")) {
    const placed = placeSelection(doc, mediaId, { locator, publication, quote_exact,
      prefix: passage.prefix, suffix: passage.suffix, passage_ref: `passage_anchor:${passage.anchor_id}` });
    if (placed?.kind === "placed") {
      const anchor = placed.anchor;
      return { target: anchor.kind === "text" ? { kind: "range", unit: anchor.unit, start: anchor.start, end: anchor.end }
        : { kind: "quads", page: anchor.page, quads: anchor.quads },
        inspection: { identity: doc.identity, anchors: [anchor], pages: [], precision: "exact" } };
    }
  }
  if (doc.kind !== "text") return null;
  const units = doc.units.filter(unit => {
    const owner = ownerOf(doc, mediaId, unit);
    return owner !== null && (ownReading && source === passage.source_ref || mediaRef(owner.mediaId) === source);
  });
  const scanner = new ScopeQuoteScanner(passage.normalized_exact, passage.prefix, passage.suffix);
  for (const unit of units) {
    const normalized = normalizeScopeText(unit.text);
    scanner.add({ fragment_id: unit.id, start_offset: 0, normalized_text: normalized.normalized_text,
      normalized_start_offset: 0, edits: normalized.edits, start_cut: unit.sourceStartOffset > 0, end_cut: doc.part !== null });
    if (scanner.ambiguous) return null;
  }
  const match = scanner.result;
  if (!match) return null;
  const unit = units.find(unit => unit.id === match.fragment_id)!;
  const range = sourcePassageRange(unit.text, match.start_offset, match.end_offset, passage.normalized_exact);
  if (!range) return null;
  const anchor = { kind: "text" as const, unit: unit.id, start: range.startOffset, end: range.endOffset };
  return { target: { kind: "range", unit: anchor.unit, start: anchor.start, end: anchor.end },
    inspection: { identity: doc.identity, anchors: [anchor], pages: [], precision: "exact" } };
}

export type ActiveInspection = Inspection & { readonly activationId: string };

/** Move and show one saved passage under the same source activation. */
export async function openSavedPassage(
  reader: Reader, doc: ReaderDocument | null, readingId: string,
  target: Extract<SourceArrivalApplyTarget, { kind: "passage" }>, context: SourceArrivalContext,
  setInspection: Dispatch<SetStateAction<ActiveInspection | null>>,
): Promise<SourceArrivalOutcome> {
  if (context.signal.aborted) return "Cancelled";
  if (!doc) return "Unavailable";
  const isCurrent = () => {
    const current = reader.getState().document;
    return current.status === "ready" && current.doc.identity === doc.identity;
  };
  if (!isCurrent()) return "Unavailable";
  let location = locatePassage(doc, readingId, target.passage, target.canonical_source_ref);
  if (!location && doc.kind === "pdf" && target.passage.source_ref === mediaRef(readingId)) {
    const page = await reader.locatePdfPassage(target.passage, context.signal);
    if (context.signal.aborted) return "Cancelled";
    if (!isCurrent()) return "Unavailable";
    if (page !== null) location = { target: { kind: "point", point: { kind: "pdf", page, y: 0 } },
      inspection: { identity: doc.identity, anchors: [], pages: [page], precision: "page" } };
  }
  if (!location) return "Unavailable";
  if (!context.restored) {
    const outcome = await reader.inspect({ target: location.target, signal: context.signal });
    switch (outcome.kind) {
      case "Unavailable": return "FailureHandled";
      case "Cancelled": return "Cancelled";
      case "Arrived": case "Unchanged": break;
      default: assertNever(outcome);
    }
  }
  if (context.signal.aborted) return "Cancelled";
  if (!isCurrent()) return "Unavailable";
  setInspection({ ...location.inspection, activationId: context.activationId });
  context.signal.addEventListener("abort", () => {
    setInspection(mark => mark?.activationId === context.activationId ? null : mark);
  }, { once: true });
  if (context.mayFocus()) reader.focusSource();
  return "Applied";
}

type Loaded = Omit<ReaderAnnotation, "id" | "placement">;

/** One account’s annotations for one reader; preparation shares its read and retry owner. */
export function createReaderAnnotations(store: AuthoredStore, mediaId: string) {
  let doc: ReaderDocument | null = null;
  let bound = false;
  let sources: string[] = [];
  let loaded: readonly Loaded[] = [];
  let state: AnnotationsState = { status: "loading", error: null, annotations: [], marks: [] };
  const listeners = new Set<() => void>();
  let triggers: (() => void)[] = [];
  let reading: Promise<void> | null = null;
  let again = false;
  let generation = 0;
  // full quotes for clipped rows; a capture revision is content addressed, so a hit never goes stale.
  const quotes = new Map<string, ExcerptView>();
  const emptyResources: PreparedResources = new Map();
  const known = (resource: ResourceProjection) => `${resource.ref}:${resource.capture_revision}`;

  function project() {
    const annotations: ReaderAnnotation[] = [];
    for (const entry of loaded) {
      const placement = doc === null ? { kind: "unavailable" as const } : placeSelection(doc, mediaId, entry.selection);
      if (placement) annotations.push({ id: entry.ref.slice("highlight:".length), ...entry, placement });
    }
    const order = (annotation: ReaderAnnotation): [number, number, number] => {
      if (annotation.placement.kind !== "placed") return [Infinity, 0, 0];
      const anchor = annotation.placement.anchor;
      if (anchor.kind === "pdf") return [anchor.page, Math.min(...anchor.quads.map(quad => quad.y1)), Math.min(...anchor.quads.map(quad => quad.x1))];
      const index = doc?.kind === "text" ? doc.units.findIndex(unit => unit.id === anchor.unit) : 0;
      return [index, anchor.start, anchor.end];
    };
    annotations.sort((a, b) => {
      const x = order(a), y = order(b);
      return x[0] - y[0] || x[1] - y[1] || x[2] - y[2] || (a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0);
    });
    const size = (anchor: MarkAnchor) => anchor.kind === "text" ? anchor.end - anchor.start
      : anchor.quads.reduce((sum, quad) => sum + Math.abs((quad.x2 - quad.x1) * (quad.y3 - quad.y1)), 0);
    const marks = annotations.flatMap(annotation => {
      if (annotation.placement.kind !== "placed") return [];
      const anchor = annotation.placement.anchor;
      const locator = annotation.selection.locator;
      if (doc?.kind === "text" && locator.type === "x_capture_offsets" && anchor.kind === "text") {
        return doc.units.filter(unit => unit.xPost?.owner?.capture_id === locator.capture_id && unit.xPost.owner.fragment_id === locator.fragment_id)
          .map(unit => ({ id: annotation.id, color: annotation.color, anchor: { ...anchor, unit: unit.id } }));
      }
      return [{ id: annotation.id, color: annotation.color, anchor }];
    })
      .sort((a, b) => size(a.anchor) - size(b.anchor) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    state = { ...state, annotations, marks };
    for (const listener of listeners) listener();
  }

  async function read(current: number) {
    const next: Loaded[] = [];
    let revision: string | null = null;
    const accept = (result: Pick<QueryResult, "store_revision">) => {
      revision ??= result.store_revision;
      if (result.store_revision === revision) return true;
      again = true;
      return false;
    };
    for (const source of sources) {
      const highlights: QueryResult["rows"] = [];
      for (let cursor: string | null = null; ;) {
        const page: QueryResult = await store.query({ kind: "annotations", source_ref: source, cursor, limit: PAGE });
        if (!accept(page)) return;
        highlights.push(...page.rows);
        if (page.next_cursor === null) break;
        cursor = page.next_cursor;
      }
      for (const { resource } of highlights) {
        if (resource.kind !== "highlight" || resource.selection === null || resource.color === null) continue;
        if (resource.excerpt === null) throw new Error("Highlight projection lacks excerpt");
        const excerpt = quotes.get(known(resource)) ?? resource.excerpt;
        const projection = { ...resource, excerpt };
        const display = resource.embedded_refs.length ? loaded.find(entry => entry.ref === resource.ref)?.display ?? null
          : { projection, resources: emptyResources };
        next.push({ ref: resource.ref, sourceRef: source, color: resource.color, selection: resource.selection, projection, display, readingRef: resource.selection.locator.type === "x_capture_offsets" ? source : mediaRef(mediaId), body: resource.body_pm_json === null ? null : { body_pm_json: resource.body_pm_json, body_text: resource.body_text! } });
      }
    }
    if (current !== generation) return;
    loaded = next;
    state = { ...state, status: "ready", error: null };
    // marks never wait: publish, then fill the clipped quotes once per capture.
    project();
    // Whole embeds expand one read-only resource. Its own annotation uses atomic
    // embeds; annotation-field links use a plain body preview. Linked children stay lazy.
    const wanted = new Map<string, "whole" | "label">();
    const collect = (body: BodyJson | null, atomic: boolean) => {
      for (const node of body?.content ?? []) {
        if (node.type !== "resource_embed") continue;
        const whole = body?.content?.length === 1 && node.attrs?.field !== "annotation";
        if (!whole && node.attrs?.field !== "annotation") continue;
        const ref = String(node.attrs!.resource_ref);
        if (wanted.get(ref) !== "whole") wanted.set(ref, whole && !atomic ? "whole" : "label");
      }
    };
    for (const entry of next) collect(entry.projection.body_pm_json, false);
    const resources = new Map<string, PreparedResource | null>();
    const resolve = async () => {
      const refs = [...wanted.keys()].filter(ref => !resources.has(ref));
      for (let index = 0; index < refs.length; index += PAGE) {
        const batch = refs.slice(index, index + PAGE);
        const result = await store.query({ kind: "resolve", refs: batch });
        if (!accept(result)) return false;
        for (const ref of batch) resources.set(ref, null);
        for (const { resource } of result.rows) resources.set(resource.ref, { resource, full: null });
      }
      return true;
    };
    if (!await resolve()) return;
    for (const [ref, mode] of wanted) {
      const resource = resources.get(ref)?.resource;
      if (mode !== "whole" || !resource?.authored_by_viewer) continue;
      if (resource.kind === "highlight") {
        if (resource.source_ref && !wanted.has(resource.source_ref)) wanted.set(resource.source_ref, "label");
        collect(resource.body_pm_json, true);
      }
    }
    if (!await resolve()) return;
    for (const [ref, mode] of wanted) {
      const prepared = resources.get(ref);
      if (mode !== "whole" || !prepared?.resource.authored_by_viewer || prepared.resource.excerpt === null) continue;
      const result = await store.query({ kind: "excerpt", ref, reading_ref: null });
      if (!accept(result)) return;
      const full = result.rows[0]?.resource;
      if (full && full.capture_revision !== prepared.resource.capture_revision) { again = true; return; }
      resources.set(ref, { resource: prepared.resource, full: { captureRevision: prepared.resource.capture_revision, excerpt: result.scope_available ? full?.excerpt ?? null : null } });
    }
    if (current !== generation) return;
    if (again) return;
    loaded = next.map(entry => ({ ...entry, display: { projection: entry.projection, resources } }));
    project();
    let filled = false;
    for (const entry of next) {
      if (!excerptClipped(entry.projection.excerpt!)) continue;
      const resource = (await store.query({ kind: "excerpt", ref: entry.ref, reading_ref: entry.readingRef })).rows[0]?.resource;
      if (resource && resource.capture_revision !== entry.projection.capture_revision) { again = true; return; }
      const full = resource?.excerpt;
      // kept before the abort, so a finished quote serves whichever read builds next. a refused scope stays
      // compact, and retries on the next read.
      if (full) { quotes.set(known(entry.projection), full); filled = true; }
      // a newer read owns the rest.
      if (current !== generation || again) return;
    }
    if (!filled) return;
    loaded = loaded.map(entry => {
      const full = quotes.get(known(entry.projection));
      if (!full) return entry;
      const projection = { ...entry.projection, excerpt: full };
      return { ...entry, projection, display: entry.display ? { ...entry.display, projection } : null };
    });
    project();
  }

  function refresh() {
    if (reading) { again = true; return; }
    const current = generation;
    reading = read(current).catch(error => {
      if (current !== generation) return;
      state = { ...state, status: "failed", error };
      for (const listener of listeners) listener();
    }).finally(() => {
      reading = null;
      if (again && listeners.size) { again = false; refresh(); }
    });
  }

  function connect() {
    for (const stop of triggers) stop();
    generation++;
    again = false;
    triggers = sources.map(source => store.subscribe({ kind: "annotations", source_ref: source, cursor: null, limit: 1 }, refresh, reportError));
    refresh();
  }

  return {
    /** null: the source text is unavailable on this device; annotations still list. */
    bind(next: ReaderDocument | null) {
      if (bound && next === doc) return;
      bound = true;
      doc = next;
      // losing the text keeps the sources it named (a part's source, a thread's owners).
      const wanted = next === null && sources.length ? sources : annotationSources(doc, mediaId);
      if (wanted.join() === sources.join()) { project(); return; }
      sources = wanted;
      if (listeners.size) connect();
    },
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      if (listeners.size === 1 && bound) connect();
      return () => {
        listeners.delete(listener);
        if (listeners.size) return;
        for (const stop of triggers) stop();
        triggers = [];
        generation++;
      };
    },
    retry: refresh,
    annotation: (id: string) => state.annotations.find(annotation => annotation.id === id) ?? null,
  };
}

/** The selection bound to its passage: a known semantic binding wins; an unseen key mints its one id. */
async function boundCapture(store: AuthoredStore, accountId: string, capture: Capture): Promise<{ selection: SelectionCapture; intents: Intent[] }> {
  if (!capture.passage) return { selection: capture.selection, intents: [] };
  const { normalized_exact, prefix, suffix, source_ref } = capture.passage;
  const bound = await store.query({ kind: "binding", key: { kind: "passage", source_ref, normalized_exact, prefix, suffix } });
  const anchor = bound.binding_id ?? passageId(accountId, source_ref, await passageKey(normalized_exact, prefix, suffix));
  const selection = { ...capture.selection, passage_ref: `passage_anchor:${anchor}` };
  return { selection, intents: [{ kind: "capture_passage", anchor_id: anchor, source_ref, normalized_exact, prefix, suffix,
    capture: { quote_exact: selection.quote_exact, publication: selection.publication, locator: selection.locator, excerpt: selection.excerpt } }] };
}

type NewHighlight = {
  /** Minted by the caller so a retried local commit keeps the same highlight. */
  readonly id: string;
  readonly capture: Capture;
  readonly color: HighlightColor;
  /** The literal label this host knows for the capture's source, if any. */
  readonly source: SourceLabel | null;
  readonly annotation: NoteBody | null;
};

async function prepareReaderCapture(store: AuthoredStore, accountId: string, capture: Capture, source: SourceLabel | null) {
  const passage = await boundCapture(store, accountId, capture);
  const sourceRef = capture.sourceRef;
  // A known label refreshes the stub. An unknown source keeps its retained label.
  if (source || !(await store.query({ kind: "resource", ref: sourceRef })).rows.length) {
    passage.intents.push({ kind: "capture_source", source_ref: sourceRef,
      capture: { kind: source?.kind ?? "media", label: source?.label ?? "source", publication: passage.selection.publication } });
  }
  return passage;
}

export async function citeReaderCapture(runtime: WritingRuntime, capture: Capture, source: SourceLabel | null): Promise<{ ref: string; intents: Intent[] }> {
  const { selection, intents } = await prepareReaderCapture(await runtime.store, runtime.accountId, capture, source);
  if (selection.passage_ref === null) throw new Error("a citation requires a bound reader capture");
  return { ref: selection.passage_ref, intents };
}

export async function highlightIntents(store: AuthoredStore, accountId: string, input: NewHighlight): Promise<Intent[]> {
  const {id, capture, color, source, annotation} = input;
  const { selection, intents } = await prepareReaderCapture(store, accountId, capture, source);
  intents.push(createHighlightIntent(highlightRef(id), capture.sourceRef, selection, color, annotation ?? emptyBody()));
  return intents;
}

/** Commits one new highlight, its passage, its source stub and its annotation atomically. */
export async function createHighlight(runtime: WritingRuntime, input: NewHighlight): Promise<LocalCommit> {
  const frozen = structuredClone(input);
  const store = await runtime.store;
  const intents = await highlightIntents(store, runtime.accountId, frozen);
  return runtime.run({ kind: "batch", intents });
}

export function recolorHighlight(runtime: WritingRuntime, annotation: ReaderAnnotation, color: HighlightColor): Promise<LocalCommit> {
  const {ref} = annotation;
  return runtime.run({kind: "batch", intents: [{kind: "require_highlight_capture", ref, revision: null},
    {kind: "update_highlight", ref, selection: null, color}]});
}

/** Publication, extent, quote, context and passage move together; identity, colour and annotation stay. */
export async function resizeHighlight(runtime: WritingRuntime, annotation: ReaderAnnotation, capture: Capture): Promise<LocalCommit> {
  if (capture.sourceRef !== annotation.sourceRef) throw new Error("a highlight keeps its source");
  const store = await runtime.store;
  const passage = await boundCapture(store, (await store.readReplica()).account_id, capture);
  return runtime.run({ kind: "batch", intents: [...passage.intents, { kind: "update_highlight", ref: annotation.ref, selection: passage.selection, color: null }] });
}
