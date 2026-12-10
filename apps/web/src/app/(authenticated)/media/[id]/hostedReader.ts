"use client";

// Source and cursor ports and what a failed cursor save says, source-locator geometry and
// per-visit reader state.
// The workspace delivers arrivals; this module never watches a hash or a bus.
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { apiFetch, isApiError } from "@/lib/api/client";
import { requestWithRetry } from "@/lib/api/retry";
import { useTransportVerbs } from "@/components/feedback/stage";
import { TRANSPORT_LINES, transportOf } from "@/lib/api/failure";
import type { Line, CommandVerb, Verbs } from "@/components/feedback/stage";
import { useHeldSaveFailure } from "@/lib/media/admissions";
import type { ApiJson, Schema } from "@/lib/api/wire";
import { publishChange } from "@/lib/api/changes";
import type { Inspection, Reader } from "@/lib/documentReader/DocumentReader";
import type { ReaderVisit } from "@/lib/documentReader/runtime";
import { readerDocument, transcriptUnitAtTime, localPoint, localRange, sourceUnit, readingPublicationIdentity, type CursorSnapshot, type ReaderDocument, type ReaderTarget } from "@/lib/documentReader/model";
import type { EditionLease } from "@/lib/offline/pins";
import type { ReaderProgressPort, ReaderSource } from "@/lib/documentReader/ports";
import type { SaveFailure } from "@/lib/documentReader/progress";
import { serializeReaderDestination, type ReaderDestination } from "@/lib/documentReader/location";
import { normalizeWorkspaceHref } from "@/lib/workspace/workspaceHref";
import { requirePaneRuntime, usePaneRuntime } from "@/lib/panes/paneRuntime";
import { editionMember, readEdition } from "@/lib/offline/readerEdition";
import type { SourceArrivalApplyTarget } from "@/lib/reader/sourceArrival";
import type { SourceArrivalTarget, SourceLocator } from "@/lib/resources/sourceTarget";
import { evidenceRootKey } from "./evidence/model";
import { definePaneVisitDataKey, usePaneVisitData, usePaneVisitDataWriter } from "@/lib/workspace/paneReturnMemento";
import { normalize } from "@nexus/authored/rules";
import { locatePassage } from "@/lib/documentReader/annotations";

export function readerDestinationHref(mediaId: string, destination: ReaderDestination): string | null {
  return normalizeWorkspaceHref(`/media/${mediaId}?${new URLSearchParams({ loc: serializeReaderDestination(destination) })}`);
}

/** Exact publication membership; surfaces validate their loaded anchor/geometry. */
export function destinationTarget(destination: ReaderDestination, doc: ReaderDocument, pages: number | null): ReaderTarget | null {
  if (destination.source_identity !== doc.identity) return null;
  const { target } = destination;
  if (target.kind === "evidence_item") return null;
  if (target.kind === "edge") return target;
  if (target.kind === "pdf" || target.kind === "quads" || target.kind === "pdf_find")
    return doc.kind === "pdf" && target.page <= (pages ?? doc.pages ?? Number.POSITIVE_INFINITY) ? target : null;
  if (doc.kind !== "text") return null;
  if (target.kind === "time") return doc.format === "transcript" && transcriptUnitAtTime(doc.units, target.ms) !== null ? target : null;
  const unit = doc.units.find((unit) => unit.id === (target.kind === "point" ? target.point.unit : target.unit));
  if (target.kind === "point") return localPoint(unit, target.point.offset);
  if (target.kind === "range") return localRange(unit, target.start, target.end);
  return unit ? target : null;
}

/** Location and paint have the same publication and quotation contract. */
export function locatedPassage(
  doc: ReaderDocument,
  location: Extract<Schema<"SourceTargetOut">["location"], { kind: "located" }>,
): { readonly kind: "Evidence"; readonly id: string }
  | { readonly kind: "Passage"; readonly target: ReaderTarget; readonly paint: Inspection }
  | null {
  const { locator, precision, source_identity, apparatus_reference_id } = location;
  if (locator.type === "x_capture_offsets") {
    if (source_identity !== locator.capture_id || doc.kind !== "text") return null;
    const unit = doc.units.find(item => {
      const owner = item.xPost?.owner;
      return owner != null && owner.capture_id === locator.capture_id && owner.fragment_id === locator.fragment_id;
    });
    if (!unit || locator.end_offset > unit.length || locator.text_quote_selector &&
      Array.from(unit.text).slice(locator.start_offset, locator.end_offset).join("") !== locator.text_quote_selector.exact) return null;
  } else if (source_identity === null || source_identity !== readingPublicationIdentity(doc)) return null;
  if (apparatus_reference_id !== null) return { kind: "Evidence", id: `reader_apparatus_item:${apparatus_reference_id}` };
  if ((locator.type === "web_text_offsets" || locator.type === "epub_fragment_offsets") && doc.kind === "text") {
    const unit = sourceUnit(doc, locator.fragment_id);
    const range = localRange(unit, locator.start_offset, locator.end_offset);
    if (!unit || !range || locator.text_quote_selector &&
      normalize(Array.from(unit.text).slice(range.start, range.end).join("")).text !== normalize(locator.text_quote_selector.exact).text) return null;
  }
  if (locator.type === "transcript_time_range" && doc.kind === "text" && locator.text_quote_selector) {
    const actual = doc.units.filter(unit => unit.time && unit.time.endMs > locator.t_start_ms && unit.time.startMs < locator.t_end_ms).map(unit => unit.text).join("\n");
    if (actual !== locator.text_quote_selector.exact) return null;
  }
  const target = targetOfLocator(locator, doc);
  const paint = inspectionOfLocator(locator, doc, precision);
  return target && paint ? { kind: "Passage", target, paint } : null;
}

export function resolvedArrivalTarget(target: SourceArrivalApplyTarget, doc: ReaderDocument, source: { readonly kind: "media" | "capture"; readonly id: string }, pages: number | null): ReaderTarget | null {
  if (target.kind === "reader_destination") return destinationTarget(target.destination, doc, pages);
  if (target.kind === "passage") return locatePassage(doc, source.id, target.passage, target.canonical_source_ref)?.target ?? null;
  if (target.kind !== "source") return null;
  const location = target.source.location;
  switch (location.kind) {
    case "live": return targetOfLiveLocation(location, doc);
    case "point": return targetOfSourcePoint(location, doc);
    case "located": {
      if (source.kind === "capture" && location.locator.type !== "x_capture_offsets") return null;
      const located = locatedPassage(doc, location);
      return located?.kind === "Passage" ? located.target : null;
    }
    default: return null;
  }
}

/** Source points name their coordinate owner; the arrival separately fences the full view. */
export function targetOfSourcePoint(location: Schema<"PointSourceLocationOut">, doc: ReaderDocument): Extract<ReaderTarget, { kind: "point" }> | null {
  if (doc.kind !== "text") return null;
  const units = doc.units.filter(unit => unit.id === location.point.unit_id);
  if (units.length !== 1) return null;
  const unit = units[0];
  const identity = unit.xPost?.owner?.capture_id ?? readingPublicationIdentity(doc);
  if (identity === null || identity !== location.source_identity) return null;
  return localPoint(unit, location.point.offset);
}

/** Reads go through the read layer's retry, so one lost response is no failed read. */
export function hostedSource(mediaId: string): ReaderSource {
  return {
    async load(signal) {
      const { data, navigation_key } = await requestWithRetry(attempt => apiFetch<ApiJson<"/media/{media_id}/reader", "get">>(
        `/api/media/${mediaId}/reader`,
        { signal: attempt },
      ), signal);
      return readerDocument(data, navigation_key);
    },
    async refreshPdf(signal) {
      const { data } = await apiFetch<ApiJson<"/media/{media_id}/file", "get">>(
        `/api/media/${mediaId}/file`,
        { signal, cache: "no-store" },
      );
      return { url: data.url, expiresAtMs: Date.parse(data.expires_at) };
    },
  };
}

/** The server cursor: compare-and-set on the revision; a refused save names the newer one. Its
 * read retries as the source's does. */
export function hostedProgress(mediaId: string): ReaderProgressPort {
  const path = `/api/media/${mediaId}/reader-state` as const;
  return {
    async load(signal = new AbortController().signal) {
      const { data } = await requestWithRetry(attempt => apiFetch<
        ApiJson<"/media/{media_id}/reader-state", "get">
      >(path, { signal: attempt, cache: "no-store" }), signal);
      return { kind: "Canonical", snapshot: data };
    },
    async save(locator, base) {
      try {
        const { data } = await apiFetch<
          ApiJson<"/media/{media_id}/reader-state", "put">
        >(path, {
          method: "PUT",
          body: JSON.stringify({ locator, base_revision: base.revision, expected_reader_generation: base.expectedReaderGeneration, adopt_unresolved: base.adoptUnresolved }),
          keepalive: base.keepalive,
        });
        publishChange("Consumption");
        return { kind: "Canonical", snapshot: data };
      } catch (error) {
        if (isApiError(error) && error.code === "E_READER_CONTENT_CHANGED") return { kind: "ContentChanged" };
        if (!isApiError(error) || error.code !== "E_READER_STATE_CONFLICT")
          throw error;
        // justify-type-assertion: the 409's details.current is the route's own snapshot.
        const canonical = error.details?.current as CursorSnapshot;
        return { kind: "Stale", canonical };
      }
    },
    resolve() {
      throw new Error("the server cursor has no conflict view to resolve");
    },
  };
}

/** A failed save of the server cursor, said in the reader's lane by what it met. A same-system
 * defect throws to the boundary. */
export function usePositionFeedback() {
  const heldSaveFailure = useHeldSaveFailure();
  const transportVerbs = useTransportVerbs();
  return {
    saveFailure({ error }: SaveFailure, retry: CommandVerb): { readonly line: Line; readonly verbs: Verbs | null } {
      const fact = "your reading position isn’t saving.";
      const held = { fact, reason: "this tab still holds it." };
      if (!isApiError(error)) throw error;
      return heldSaveFailure(error, retry, { fact, unsure: { fact: "not sure your reading position saved.", reason: held.reason }, kept: held });
    },
    loadFailure(error: unknown, retry: CommandVerb): { readonly line: Line; readonly verbs: Verbs | null } {
      if (!isApiError(error)) throw error;
      const transport = transportOf(error);
      return { line: TRANSPORT_LINES[transport].command("couldn’t load your reading position."), verbs: transportVerbs(transport, { retry }) };
    },
  };
}

/** An exact resource root's own place in the document map. */
export type Resolution = NonNullable<Schema<"ReaderEvidenceRootOut">["resolution"]>;

export function targetOfLocator(
  locator: SourceLocator | Schema<"ReaderEvidenceAnchorOut">["locator"],
  doc?: ReaderDocument,
): ReaderTarget | null {
  switch (locator.type) {
    case "x_capture_offsets": {
      if (doc?.kind !== "text") return null;
      const unit = doc.units.find(candidate => candidate.id === locator.fragment_id ||
        candidate.xPost?.owner?.capture_id === locator.capture_id && candidate.xPost.owner.fragment_id === locator.fragment_id);
      return unit && locator.end_offset <= unit.length ? { kind: "range", unit: unit.id, start: locator.start_offset, end: locator.end_offset } : null;
    }
    case "web_text_offsets":
    case "epub_fragment_offsets":
      return doc ? localRange(sourceUnit(doc, locator.fragment_id), locator.start_offset, locator.end_offset)
        : { kind: "range", unit: locator.fragment_id, start: locator.start_offset, end: locator.end_offset };
    case "pdf_page_geometry":
      return { kind: "quads", page: locator.page_number, quads: locator.quads };
    case "pdf_page":
      return { kind: "point", point: { kind: "pdf", page: locator.page_number, y: 0 } };
    case "transcript_time_range":
    case "audio_time_range":
    case "video_time_range":
      return { kind: "time", ms: locator.t_start_ms };
    default:
      return null;
  }
}

/** Structural references resolve against the mounted source as it is now. No
 * copied quote, revision fallback or nearest-text repair participates. */
export function targetOfLiveLocation(location: Schema<"LiveSourceLocationOut">, doc: ReaderDocument): ReaderTarget | null {
  const locator = location.locator;
  if (location.source_identity !== null && location.source_identity !== readingPublicationIdentity(doc)) return null;
  switch (locator.kind) {
    case "WebTextOffsets": case "EpubTextOffsets": case "TranscriptTextOffsets":
      return localRange(sourceUnit(doc, locator.fragment_id), locator.start_offset, locator.end_offset);
    case "PdfPageGeometry": return doc.kind === "pdf" ? { kind: "quads", page: locator.page_number, quads: locator.quads } : null;
    case "PdfPage": return doc.kind === "pdf" ? { kind: "point", point: { kind: "pdf", page: locator.page_number, y: 0 } } : null;
    case "TimeRange": return doc.kind === "text" && doc.format === "transcript" && transcriptUnitAtTime(doc.units, locator.start_ms) !== null ? { kind: "time", ms: locator.start_ms } : null;
    case "TextOffsets": return null;
  }
}

export const targetOfResolution = (resolution: Resolution, doc?: ReaderDocument) =>
  resolution.kind === "Resolved" ? targetOfLocator(resolution.anchor.locator,doc) : null;

/** Paint the full extent, including every transcript unit in a timed interval. */
export function inspectionOfLocator(
  locator: SourceLocator,
  doc: ReaderDocument,
  precision: Inspection["precision"],
): Inspection | null {
  const target = targetOfLocator(locator, doc);
  if (!target) return null;
  const anchors: Inspection["anchors"] = target.kind === "range" && doc.kind === "text"
    ? [{ kind: "text", unit: target.unit, start: target.start, end: target.end }]
    : target.kind === "quads" && doc.kind === "pdf"
      ? [{ kind: "pdf", page: target.page, quads: target.quads }]
      : target.kind === "time" && doc.kind === "text" && "t_end_ms" in locator
        ? doc.units.filter((unit) => unit.time && unit.time.endMs > target.ms && unit.time.startMs < locator.t_end_ms)
            .map((unit) => ({ kind: "text" as const, unit: unit.id, start: 0, end: unit.length }))
        : [];
  const pages = locator.type === "pdf_page" && doc.kind === "pdf" ? [locator.page_number] : [];
  return anchors.length || pages.length ? { identity: doc.identity, anchors, pages, precision } : null;
}

const VIEW = definePaneVisitDataKey<ReaderVisit>("Reader.Visit");

/** Seed a remount, then retain the actual viewport and held origin as it moves. */
export function useReaderVisit(readerRef: { current: Reader | null }) {
  const runtime = requirePaneRuntime(usePaneRuntime(), "useReaderVisit");
  const saved = usePaneVisitData(VIEW, () => readerRef.current?.captureView() ?? null);
  const write = usePaneVisitDataWriter(VIEW);
  const reader = readerRef.current;
  const previous = useRef(runtime.visitId);
  const delivery = runtime.paneEntryDelivery?.entry;
  const opening = useRef({ visitId: runtime.visitId, purpose: delivery?.kind === "InspectSource" ? delivery.purpose : null });
  if (opening.current.visitId !== runtime.visitId)
    opening.current = { visitId: runtime.visitId, purpose: delivery?.kind === "InspectSource" ? delivery.purpose : null };
  const purpose = opening.current.purpose;
  const sourceIdentity = useSyncExternalStore(reader?.subscribe ?? (() => () => {}), () => {
    const document = reader?.getState().document;
    return document?.status === "ready" ? document.doc.identity : null;
  }, () => null);
  useEffect(() => {
    if (!reader) return;
    return reader.subscribe(() => {
      const visit = reader.captureView();
      if (visit) write(visit);
    });
  }, [reader, write]);
  useLayoutEffect(() => {
    if (previous.current === runtime.visitId) return;
    // A new arrival begins at the live departure; a history return restores its visit.
    if (!saved || !reader || purpose === "Open") { previous.current = runtime.visitId; return; }
    if (sourceIdentity === null) return;
    previous.current = runtime.visitId;
    if (saved.identity !== sourceIdentity) return;
    const controller = new AbortController();
    void reader.restoreView(saved, controller.signal);
    return () => controller.abort();
  }, [purpose, reader, runtime.visitId, saved, sourceIdentity]);
  return saved;
}

export function useDevicePositionObservation(reader: Reader, lease: EditionLease | null) {
  useEffect(() => {
    if (!lease) return;
    const observe = (event: Event) => {
      if (event instanceof CustomEvent && event.detail === lease.manifest.ref)
        void reader.reconcileProgressFence().catch(reportError);
    };
    window.addEventListener("nexus:reader-position-synced", observe);
    return () => window.removeEventListener("nexus:reader-position-synced", observe);
  }, [lease, reader]);
}

export async function resolveEditionArrival(
  lease: EditionLease,
  doc: ReaderDocument,
  request: SourceArrivalTarget,
  signal: AbortSignal,
): Promise<SourceArrivalApplyTarget | null> {
  const destination = (target: ReaderDestination["target"]): SourceArrivalApplyTarget => ({
    kind: "reader_destination", destination: { source_identity: doc.identity, target },
  });
  if (request.kind === "resource" && request.resource_ref === lease.manifest.ref && request.field === null) return request;
  if (request.kind === "x_post") {
    if (doc.kind !== "text") return null;
    const primary = doc.units.filter(unit => unit.xPost?.source_revision_id === request.revision_id && unit.xPost.relation === "primary");
    return primary.length === 1 ? destination({ kind: "point", point: { kind: "text", unit: primary[0].id, offset: 0 } }) : null;
  }
  if (request.kind === "citation" && request.side === "target" && doc.kind === "text") {
    const matches = doc.citationOccurrences.filter(value => value.citation.edge_id === request.edge_id && value.at !== null);
    const at = matches.length === 1 ? matches[0].at : null;
    if (at) return destination({ kind: "point", point: { kind: "text", ...at } });
  }
  if (request.kind === "resource" && request.resource_ref.startsWith("fragment:") && doc.kind === "text") {
    const unit = sourceUnit(doc, request.resource_ref.slice("fragment:".length));
    if (unit && unit.sourceStartOffset === 0) return destination({ kind: "point", point: { kind: "text", unit: unit.id, offset: 0 } });
  }
  if (request.kind !== "resource" && (request.kind !== "citation" || request.side !== "target")) return null;
  const ref = lease.manifest.ref;
  const path = ref.startsWith("media:") ? `/api/media/${ref.slice(6)}/document-map` : `/api/x/captures/${ref.slice(10)}/document-map`;
  if (!editionMember(lease, "document_map", path)) return null;
  const { data } = await readEdition<{ data: Schema<"ReaderDocumentMapOut"> | Schema<"ReaderCaptureDocumentMapOut"> }>(lease, "document_map", signal, path);
  if (data.identity !== doc.identity) return null;
  const matches = data.evidence.roots.filter(root => request.kind === "resource"
    ? (root.near ? evidenceRootKey(root) : root.ref) === request.resource_ref
    : !root.near && root.direct_facts.some(fact => fact.edge_id === request.edge_id));
  if (matches.length !== 1) return null;
  const root = matches[0];
  if (ref.startsWith("media:") && root.content.kind === "SourceReference")
    return destination({ kind: "evidence_item", item_id: root.content.stable_key });
  const target = root.resolution === null ? null : targetOfResolution(root.resolution, doc);
  if (target?.kind === "point")
    return target.point.kind === "text" ? destination({ kind: "point", point: target.point }) : null;
  return target === null || target.kind === "pdfMatch" ? null : destination(target);
}
