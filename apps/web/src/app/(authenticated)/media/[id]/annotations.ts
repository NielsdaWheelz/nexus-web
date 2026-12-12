"use client";
import { excerptTextParts } from "@nexus/authored/excerpt";

// The media pane's annotations. Highlights, their annotations and the media's
// whole-document links are local authored state: the account database owns them online
// too, and they never wait on the network. The server's document map remains a separate,
// separately failable section of derived evidence: source references, embeds and
// quoted messages and assistant links. Mounted X owners are read separately and their offsets enter only
// occurrences at that publication generation. Authored echoes never replace local rows.
// Restored admission retries mounted remote evidence under its original account binding.
// A failed re-read over a shown section says nothing: the section stands until a read lands.
import { editionMember, readEdition } from "@/lib/offline/readerEdition";
import type { EditionLease } from "@/lib/offline/pins";
import { apiFetch, captureApiAccount, isApiError, isCurrentApiAccount, type ApiError } from "@/lib/api/client";
import { changeStamp } from "@/lib/api/changes";
import { requestWithRetry } from "@/lib/api/retry";
import { remoteReady, subscribeAdmission } from "@/lib/native/admission";
import { handleUnauthenticatedApiError } from "@/lib/auth/UnauthenticatedApiBoundary";
import type { ApiJson, Schema } from "@/lib/api/wire";
import type { AuthoredQuery, AuthoredStore, LinkState, QueryResult, ResourceProjection } from "@nexus/authored/types";
import type { RailMarker } from "@/lib/documentReader/chrome/MapRail";
import { createReaderAnnotations, type AnnotationsState, type ReaderAnnotation } from "@/lib/documentReader/annotations";
import type { Decorations, Mark, MarkAnchor, NoteRef } from "@/lib/documentReader/DocumentReader";
import { localPoint, structureOf, type ReaderDocument } from "@/lib/documentReader/model";
import { parseResourceRef } from "@/lib/resourceGraph/resourceRef";
import { localResourceLabel } from "@/lib/resources/localResource";
import { anchorKey } from "@/lib/documentReader/anchors";
import { evidenceRootKey, factFacet, facets, markerFacet, passageAnchor, rootExtent, type EvidenceRoot, type Filter } from "./evidence/model";

type WireDocumentMap = Schema<"ReaderDocumentMapOut">;
type WireCaptureMap = Schema<"ReaderCaptureDocumentMapOut">;
type NoteTargets = Schema<"ReaderApparatusDetailOut">["targets"];
type NoteRepair = { status:
  | { kind: "armed"; stale: ApiError | null }
  | { kind: "reading" | "done"; stale: ApiError }
};
type NoteBinding = {
  identity: string;
  controller: AbortController;
  repair: NoteRepair;
  wanted: Map<string, { id: string; lease: EditionLease | null; pressed: boolean }>;
};
/** The derived server sections, already stripped of authored facts. */
export type RemoteMap = Omit<WireDocumentMap, "evidence"> & {
  readonly evidence: Omit<WireDocumentMap["evidence"], "roots"> & { readonly roots: EvidenceRoot[] };
};
/** A whole-document link: an ordinary authored link, or a note body referencing the media. */
export interface LocalLink {
  readonly resource: ResourceProjection;
  /** null: a note body references the media; no link exists to unlink. */
  readonly link: LinkState | null;
}
export type Section<T> =
  | { readonly status: "loading" }
  | { readonly status: "failed"; readonly error: unknown; readonly retrying: boolean }
  | { readonly status: "ready"; readonly data: T };
interface Pencil {
  readonly anchor: MarkAnchor;
  readonly entries: { readonly id: string; readonly facets: ReadonlySet<Filter> }[];
}
export interface MediaAnnotationsState {
  readonly pencils: readonly Pencil[];
  readonly local: AnnotationsState;
  readonly links: Section<readonly LocalLink[]>;
  readonly remote: Section<RemoteMap>;
  readonly notes: ReadonlyMap<string, Section<NoteTargets>>;
  readonly remoteRead: { readonly failed: boolean; readonly running: boolean };
  readonly decorations: Pick<Decorations, "identity" | "marks" | "noteRefs">;
  readonly markers: readonly RailMarker[];
}

/** Server facts whose authority is now the local authored graph. */
const AUTHORED_ORIGINS = new Set<Schema<"ReaderDirectFactOut">["origin"]>(["user", "note_body"]);
const PAGE = 100;
const NOTE_BATCH_LIMIT = 32;

/** Remote roots keep source identity; only proven mounted occurrences receive placement. */
function remoteRoots(
  map: WireDocumentMap | WireCaptureMap, doc: ReaderDocument | null, mediaId: string, identity = map.identity,
): EvidenceRoot[] {
  const source = { media_id: mediaId, identity };
  return map.evidence.roots.flatMap(root => {
    if (root.content.kind === "Highlight" && root.content.is_owner) return [];
    const facts = root.direct_facts.filter(fact => !AUTHORED_ORIGINS.has(fact.origin));
    if (root.content.kind === "Resource" && facts.length === 0) return [];
    const original = root.resolution;
    let resolutions: EvidenceRoot["resolution"][] = [original];
    if (original?.kind === "Resolved") {
      const locator = original.anchor.locator;
      if (locator.type === "x_capture_offsets") {
        const mounted = doc?.kind === "text" ? doc.units.filter(unit => unit.xPost?.owner?.capture_id === locator.capture_id && unit.xPost.owner.fragment_id === locator.fragment_id) : [];
        resolutions = mounted.length ? mounted.map(unit => ({ ...original, anchor: { ...original.anchor, locator: { ...locator, fragment_id: unit.id } } }))
          : [{ kind: "Unavailable", reason: "Unanchorable" }];
      } else {
        const unit = "fragment_id" in locator && doc?.kind === "text" ? doc.units.find(unit => unit.id === locator.fragment_id) : null;
        const mounted = doc !== null && doc.identity === identity && ("fragment_id" in locator
          ? unit && "end_offset" in locator && localPoint(unit, locator.end_offset) !== null : true);
        if (!mounted) resolutions = [{ kind: "Unavailable", reason: "Unanchorable" }];
      }
    }
    return resolutions.map(resolution => ({ ...root,
      resolution: resolution?.kind === "Resolved" && (doc === null || !rootExtent(resolution, doc))
        ? { kind: "Unavailable" as const, reason: "Unanchorable" as const } : resolution,
      direct_facts: facts, source,
    }));
  });
}

/** A canonical row keeps one coherent source/content/placement; facts dedupe by
 * edge identity. Decoration occurrences are projected before this row selection. */
function mergeRemoteRoots(occurrences: readonly EvidenceRoot[]): EvidenceRoot[] {
  const roots = new Map<string, EvidenceRoot>(), ranks = new Map<string, number>();
  for (const incoming of occurrences) {
    const key = evidenceRootKey(incoming);
    const rank = incoming.resolution?.kind === "Resolved" ? incoming.content.kind === "Resource" ? 2 : 3 : incoming.resolution ? 1 : 0;
    const previous = roots.get(key);
    if (!previous) { roots.set(key, incoming); ranks.set(key, rank); continue; }
    const preferred = previous.content.kind === "Resource" && incoming.content.kind !== "Resource" ? incoming
      : previous.content.kind !== "Resource" && incoming.content.kind === "Resource" ? previous
      : rank > ranks.get(key)! ? incoming : previous;
    const facts = new Map([...previous.direct_facts, ...incoming.direct_facts].map(fact => [fact.edge_id, fact]));
    roots.set(key, { ...preferred, direct_facts: [...facts.values()] });
    ranks.set(key, Math.max(rank, ranks.get(key)!));
  }
  return [...roots.values()];
}

async function readAll(store: AuthoredStore, query: (cursor: string | null) => Extract<AuthoredQuery, {kind: "adjacency" | "backlinks"}>): Promise<QueryResult["rows"]> {
  const rows: QueryResult["rows"] = [];
  for (let cursor: string | null = null; ;) {
    const page: QueryResult = await store.query(query(cursor));
    rows.push(...page.rows);
    if (page.next_cursor === null) return rows;
    cursor = page.next_cursor;
  }
}

export function createMediaAnnotations(store: AuthoredStore, mediaId: string, overlay: () => EditionLease | null) {
  const account = captureApiAccount();
  const sourceRef = `media:${mediaId}`;
  const local = createReaderAnnotations(store, mediaId);
  const listeners = new Set<() => void>();
  let doc: ReaderDocument | null = null;
  let bound = false;
  let apparatusVersion: string | null = null;
  // Carried capture roots keep the host identity from the read that accepted them.
  let maps: { media: WireDocumentMap; captures: readonly WireCaptureMap[]; captureHostIdentity: string } | null = null;
  let links: MediaAnnotationsState["links"] = { status: "loading" };
  let remote: MediaAnnotationsState["remote"] = { status: "loading" };
  let remoteFailed = false;
  let remoteReading = false;
  let chatStamp = changeStamp("Chats");
  let state: MediaAnnotationsState = { remoteRead: { failed: false, running: true }, pencils: [], local: local.getState(), links, remote, notes: new Map(), decorations: { identity: "", marks: [], noteRefs: [] }, markers: [] };
  let controller = new AbortController();
  let stops: (() => void)[] = [];
  let linkReads = 0;
  let noteBinding: NoteBinding | null = null;

  function publish(next: MediaAnnotationsState) {
    state = next;
    for (const listener of listeners) listener();
  }

  function resetNotes() {
    noteBinding?.controller.abort();
    noteBinding = null;
    state = { ...state, notes: new Map() };
  }

  function landNotes(signal: AbortSignal, sections: Iterable<readonly [string, Section<NoteTargets>]>) {
    if (signal.aborted || !isCurrentApiAccount(account)) return;
    const notes = new Map(state.notes);
    for (const [ref, section] of sections) notes.set(ref, section);
    publish({ ...state, notes });
  }

  function failNotes(signal: AbortSignal, refs: readonly string[], error: unknown) {
    if (signal.aborted || !isCurrentApiAccount(account)) return;
    handleUnauthenticatedApiError(error);
    landNotes(signal, refs.map(ref => [ref, { status: "failed", error, retrying: false }]));
  }

  async function readNotes(signal: AbortSignal, identity: string, repair: NoteRepair, owners: readonly { ref: string; id: string }[]) {
    const params = new URLSearchParams({ expected_identity: identity, ids: owners.map(owner => owner.id).join(",") });
    const path = `/api/media/${mediaId}/reader-notes?${params}` as const;
    try {
      const { data } = await apiFetch<ApiJson<"/media/{media_id}/reader-notes", "get">>(path, { signal });
      const targets = new Map(data.map(note => [note.reference_ref, note.targets]));
      landNotes(signal, owners.map(({ ref }) => [ref, { status: "ready", data: targets.get(ref) ?? [] }]));
    } catch (error) {
      const repairMap = !signal.aborted && isCurrentApiAccount(account) && repair.status.kind === "armed"
        && isApiError(error) && error.code === "E_READER_CONTENT_CHANGED";
      if (repairMap) repair.status = { kind: "reading", stale: error };
      failNotes(signal, owners.map(owner => owner.ref), error);
      if (repairMap && !signal.aborted) void readRemote().finally(() => { repair.status = { kind: "done", stale: error }; });
    }
  }

  async function readSavedNote(signal: AbortSignal, identity: string, ref: string, id: string, lease: EditionLease) {
    // The original route path is the edition member's opaque name.
    const path = `/api/media/${mediaId}/reader-apparatus/${id}?expected_identity=${encodeURIComponent(identity)}`;
    try {
      const targets = editionMember(lease, "apparatus", path)
        ? (await readEdition<{ data: Schema<"ReaderApparatusDetailOut"> }>(lease, "apparatus", signal, path)).data.targets
          .map(target => ({ ...target, mark: target.mark ?? null }))
        : [];
      landNotes(signal, [[ref, { status: "ready", data: targets }]]);
    } catch (error) {
      failNotes(signal, [ref], error);
    }
  }

  function flushNotes({ controller, identity, repair, wanted }: NoteBinding) {
    const { signal } = controller;
    if (signal.aborted || !isCurrentApiAccount(account)) return;
    const pending = [...wanted];
    wanted.clear();
    const { stale } = repair.status;
    const live: { ref: string; id: string }[] = [];
    const blocked: string[] = [];
    for (const [ref, { id, lease, pressed }] of pending) {
      if (lease) void readSavedNote(signal, identity, ref, id, lease);
      else if (stale !== null && !pressed) blocked.push(ref);
      else live.push({ ref, id });
    }
    if (stale !== null && blocked.length) failNotes(signal, blocked, stale);
    for (let first = 0; first < live.length; first += NOTE_BATCH_LIMIT) {
      void readNotes(signal, identity, repair, live.slice(first, first + NOTE_BATCH_LIMIT));
    }
  }

  function askNotes(refs: readonly string[], pressed: boolean) {
    const binding = noteBinding;
    if (binding === null || !isCurrentApiAccount(account)) return;
    const { wanted, repair } = binding;
    const waiting = wanted.size;
    const lease = overlay();
    let notes: Map<string, Section<NoteTargets>> | null = null;
    let promoted = false;
    for (const ref of refs) {
      const queued = pressed && wanted.get(ref);
      if (queued) {
        queued.pressed = true;
        promoted = true;
        continue;
      }
      const previous = (notes ?? state.notes).get(ref);
      if (previous && !(pressed && previous.status === "failed")) continue;
      const item = parseResourceRef(ref);
      if (item?.scheme !== "reader_apparatus_item") continue;
      wanted.set(ref, { id: item.id, lease, pressed });
      notes ??= new Map(state.notes);
      notes.set(ref, { status: "loading" });
    }
    if (pressed && (notes || promoted) && repair.status.kind === "done") {
      binding.repair = { status: { kind: "armed", stale: repair.status.stale } };
    }
    if (!notes) return;
    if (waiting === 0) queueMicrotask(() => flushNotes(binding));
    publish({ ...state, notes });
  }

  function project(remoteReadSucceeded = false) {
    const accepted = maps;
    const wire = accepted?.media;
    const occurrences = accepted ? [
      ...remoteRoots(accepted.media, doc, mediaId),
      ...accepted.captures.flatMap(capture => remoteRoots(capture, doc, mediaId, accepted.captureHostIdentity)),
    ] : [];
    const roots = mergeRemoteRoots(occurrences);
    if (wire && (remoteReadSucceeded || remote.status !== "failed")) remote = { status: "ready", data: { ...wire,
      status: wire.status === "partial" || accepted?.captures.some(capture => capture.status === "partial") ? "partial" : roots.length || wire.embeds.length ? "ready" : wire.status,
      evidence: { ...wire.evidence, roots } } };
    const localState = local.getState();
    const noteRefs: NoteRef[] = [];
    const markers: RailMarker[] = [];
    const shared: Mark[] = [];
    const pencils = new Map<string, Pencil>();
    if (doc) {
      const structure = structureOf(doc, null);
      const at = (anchor: MarkAnchor, end: boolean) => anchor.kind === "text"
        ? structure.fraction({ kind: "text", unit: anchor.unit, offset: end ? anchor.end : anchor.start })
        : structure.fraction({ kind: "pdf", page: anchor.page, y: 0 });
      for (const annotation of localState.annotations) if (annotation.placement.kind === "placed")
        markers.push({ id: annotation.id, position: at(annotation.placement.anchor, false), end: at(annotation.placement.anchor, true),
          kind: "Highlight", tone: "Highlight", color: annotation.color, label: "highlight", preview: localResourceLabel(annotation.projection) });
      for (const root of occurrences) {
        const extent = root.resolution?.kind === "Resolved" ? rootExtent(root.resolution, doc) : null;
        if (!extent) continue;
        if (root.content.kind === "Highlight") shared.push({ id: root.content.highlight_id, ink: { kind: "fill", color: root.content.color }, anchor: extent.anchor });
        if (root.content.kind === "SourceReference" && extent.anchor.kind === "text") {
          const { unit, start, end } = extent.anchor;
          noteRefs.push({ key: root.content.stable_key, unit, start, end });
        }
      }
      for (const root of roots) {
        const { content } = root;
        const key = evidenceRootKey(root);
        if (content.kind === "Resource" && root.resolution?.kind === "Resolved"
          && root.resolution.anchor.locator.type !== "x_capture_offsets"
          && root.direct_facts.some(fact => fact.origin === "assistant" || factFacet(fact) === "citations")) {
          const anchor = passageAnchor(root.resolution, doc);
          if (anchor) {
            const extent = anchorKey(anchor);
            const pencil = pencils.get(extent) ?? { anchor, entries: [] };
            pencil.entries.push({ id: key, facets: facets(root) });
            pencils.set(extent, pencil);
          }
        }
        const color = content.kind === "Highlight" ? content.color : null;
        const extent = root.resolution?.kind === "Resolved" ? rootExtent(root.resolution, doc) : null;
        if (!extent || extent.kind === "pdf") {
          const marker = wire?.identity === doc.identity ? wire.markers.find(item => item.item_id === key && (extent !== null || item.kind === "GeneratedCitation")) : null;
          if (marker) markers.push({ id: marker.item_id, position: marker.position, end: marker.end_position,
            kind: marker.kind, tone: marker.tone, color, label: marker.label, preview: marker.kind === "SourceReference" ? null : marker.preview });
          continue;
        }
        const facet = markerFacet(root);
        const label = content.kind === "SourceReference" ? content.label : content.item.label;
        const body = content.kind === "SourceReference" ? null : content.item.preview.body;
        markers.push({ id: key, position: structure.fraction(extent.start), end: structure.fraction(extent.end),
          kind: content.kind === "Highlight" || content.kind === "SourceReference" ? content.kind
            : facet === "citations" ? "GeneratedCitation" : facet === "links" ? "Link" : "MachineLink",
          tone: facet === "highlights" ? "Highlight" : facet === "footnotes" || facet === "citations" ? "Citation"
            : facet === "links" ? "Link" : "MachineLink",
          color, label,
          preview: body?.kind === "passage" ? (body.excerpt.kind === "content" ? excerptTextParts(body.excerpt.body).exact : "table excerpt") : body?.kind === "prose" ? body.excerpt.text : null });
      }
      if (wire && wire.identity === doc.identity) markers.push(...wire.markers.filter(marker => marker.item_id.startsWith("embed:")).map(marker => ({
        id: marker.item_id, position: marker.position, end: marker.end_position, kind: marker.kind, tone: marker.tone, color: null, label: marker.label, preview: marker.preview })));
      markers.sort((a, b) => a.position - b.position);
    }
    for (const pencil of pencils.values()) pencil.entries.sort((a, b) => a.id.localeCompare(b.id));
    publish({ remoteRead: { failed: remoteFailed, running: remoteReading }, pencils: [...pencils.values()],
      local: localState, links, remote, notes: state.notes,
      decorations: { identity: doc?.identity ?? "", marks: [...localState.marks, ...shared], noteRefs }, markers });
  }

  async function readRemote() {
    if (!isCurrentApiAccount(account)) return;
    controller.abort();
    controller = new AbortController();
    const signal = controller.signal, mounted = doc;
    if (mounted === null) return;
    remoteReading = true;
    if (remote.status === "failed") remote = { ...remote, retrying: true };
    project();
    try {
      const primaryCaptures = new Set(mounted.kind === "text" ? mounted.units.flatMap(unit => unit.xPost?.owner && unit.xPost.relation === "primary" ? [unit.xPost.owner.capture_id] : []) : []);
      const captureIds = mounted.kind === "text" ? [...new Set(mounted.units.flatMap(unit => unit.xPost?.owner && (unit.xPost.relation === "primary" || unit.xPost.relation === "embedded") ? [unit.xPost.owner.capture_id] : []))] : [];
      const saved = overlay();
      const mapPath = `/api/media/${mediaId}/document-map` as const;
      const [{ data: media }, captures] = await Promise.all([
        saved ? readEdition<ApiJson<"/media/{media_id}/document-map", "get">>(saved, "document_map", signal, mapPath)
          : requestWithRetry(attempt => apiFetch<ApiJson<"/media/{media_id}/document-map", "get">>(mapPath, { signal: attempt }), signal),
        Promise.all(captureIds.map(async id => {
          const path = `/api/x/captures/${id}/document-map` as const;
          const { data } = saved
            ? await readEdition<ApiJson<"/x/captures/{capture_id}/document-map", "get">>(saved, "document_map", signal, path)
            : await requestWithRetry(attempt => apiFetch<ApiJson<"/x/captures/{capture_id}/document-map", "get">>(path, { signal: attempt }), signal);
          // An embedded post's annotations belong here; its own citations do not.
          const roots = primaryCaptures.has(id) ? data.evidence.roots : data.evidence.roots.flatMap(root => {
            const direct_facts = root.direct_facts.filter(fact => fact.origin !== "citation" || fact.ordinal === null);
            return root.content.kind === "Resource" && direct_facts.length === 0 ? [] : [{ ...root, direct_facts }];
          });
          return { ...data, evidence: { ...data.evidence, roots } };
        })),
      ]);
      if (signal.aborted || doc !== mounted || !isCurrentApiAccount(account)) return;
      if (saved) {
        for (const { content } of media.evidence.roots) {
          if (content.kind === "SourceReference") content.mark ??= null;
        }
      }
      if (noteBinding !== null && noteBinding.identity !== media.identity) resetNotes();
      if (noteBinding === null && media.identity === mounted.identity) noteBinding = {
        identity: media.identity,
        controller: new AbortController(),
        repair: { status: { kind: "armed", stale: null } },
        wanted: new Map(),
      };
      maps = { media, captures, captureHostIdentity: mounted.identity };
      remoteFailed = false;
      project(true);
    } catch (error) {
      if (signal.aborted || doc !== mounted || !isCurrentApiAccount(account)) return;
      handleUnauthenticatedApiError(error);
      controller.abort();
      remoteFailed = true;
      if (remote.status !== "ready") remote = { status: "failed", error, retrying: false };
    } finally {
      if (controller.signal === signal && doc === mounted && isCurrentApiAccount(account)) {
        remoteReading = false;
        project();
      }
    }
  }

  async function readLinks() {
    const read = ++linkReads;
    try {
      const [adjacent, referencing] = await Promise.all([
        readAll(store, cursor => ({ kind: "adjacency", ref: sourceRef, cursor, limit: PAGE })),
        readAll(store, cursor => ({ kind: "backlinks", ref: sourceRef, cursor, limit: PAGE })),
      ]);
      if (read !== linkReads) return;
      const linked = adjacent.flatMap(({ resource, link }) => link && resource.source_ref !== sourceRef ? [{ resource, link }] : []);
      const seen = new Set(linked.map(entry => entry.resource.ref));
      links = { status: "ready", data: [...linked, ...referencing.flatMap(({ resource }) => seen.has(resource.ref) ? [] : [{ resource, link: null }])] };
    } catch (error) {
      if (read !== linkReads || links.status === "ready") return;
      links = { status: "failed", error, retrying: false };
    }
    project();
  }

  return {
    /** null: this device cannot show the source; local annotations still list. */
    bind(next: ReaderDocument | null, nextApparatusVersion: string | null) {
      if (bound && next === doc && nextApparatusVersion === apparatusVersion) return;
      controller.abort();
      // Metadata may reload the document without changing its note publication.
      if (next?.identity !== doc?.identity || nextApparatusVersion !== apparatusVersion) resetNotes();
      const documentChanged = !bound || next !== doc;
      bound = true;
      doc = next;
      apparatusVersion = nextApparatusVersion;
      const reading = next !== null && listeners.size > 0 && isCurrentApiAccount(account);
      // Binding local marks can publish before the new map read starts.
      remoteReading = reading;
      if (documentChanged) local.bind(next);
      if (reading) void readRemote();
      project();
    },
    getState: () => state,
    /** A retained map can keep listing while this publication's read is pending. */
    isMapPending(mounted: ReaderDocument) {
      return doc !== mounted || remoteReading || remote.status === "loading";
    },
    wantNotes: (refs: readonly string[]) => askNotes(refs, false),
    pressNote: (ref: string) => askNotes([ref], true),
    invalidateChats(stamp: string) {
      const changed = chatStamp !== stamp;
      chatStamp = stamp;
      if (changed && doc !== null && listeners.size) void readRemote();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      if (listeners.size === 1) {
        stops = [
          local.subscribe(project),
          subscribeAdmission(() => { if (remoteReady() && doc !== null && isCurrentApiAccount(account)) void readRemote(); }),
          store.evidence_changed(() => { if (doc !== null) void readRemote(); }),
          store.subscribe({ kind: "adjacency", ref: sourceRef, cursor: null, limit: 1 }, () => void readLinks(), reportError),
          store.subscribe({ kind: "backlinks", ref: sourceRef, cursor: null, limit: 1 }, () => void readLinks(), reportError),
        ];
        if (doc !== null) void readRemote();
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size) return;
        for (const stop of stops) stop();
        stops = [];
        controller.abort();
        linkReads++;
      };
    },
    revalidateEvidence() {
      if (remote.status === "ready") void readRemote();
    },
    refresh() {
      local.retry();
      void readLinks();
      if (doc !== null) void readRemote();
    },
    annotation: (id: string): ReaderAnnotation | null => local.annotation(id),
  };
}
export type MediaAnnotations = ReturnType<typeof createMediaAnnotations>;
