// The publication model: an immutable text body (or one pdf) under
// one identity, the points and targets that address it, and the one mapping
// between its points and the cursor's wire locator. Offsets are codepoints
// into a unit's canonical text, half-open.
import type { HighlightColor as AuthoredHighlightColor, Quad } from "@nexus/authored/types";
import type { Schema } from "@/lib/api/wire";
import type { ReaderDestination } from "./location";

export type ReaderDocumentOut =
  Schema<"ReaderTextDocumentOut"> | Schema<"ReaderCaptureDocumentOut"> | Schema<"ReaderPartDocumentOut"> | Schema<"ReaderTranscriptDocumentOut"> | Schema<"ReaderPdfDocumentOut">;
export type Locator = Schema<"CursorWrite">["locator"];
export type CursorSnapshot =
  Schema<"ReaderCursorEmpty"> | Schema<"ReaderCursorPositioned"> | Schema<"ReaderCursorUnresolved">;
export type HighlightColor = AuthoredHighlightColor;
export type PdfQuad = Quad;
export type SourceIssue =
  Schema<"ReaderTextDocumentOut">["source_issues"][number];
export type DocumentEmbed = Schema<"DocumentEmbedOut">;

export interface TextUnit {
  readonly id: string;
  readonly sourceStartOffset: number;
  readonly html: string;
  readonly text: string;
  readonly length: number;
  readonly xPost: Schema<"ReaderXPostOut"> | null;
  readonly hrefPath: string | null;
  readonly time: { readonly startMs: number; readonly endMs: number } | null;
  readonly speaker: string | null;
}
/** A displayed source interval. Insertion never changes the owner's offsets. */
export interface SourceRange {
  readonly unit: string;
  readonly start: number;
  readonly end: number;
  readonly position: number;
}
/** A media time with an unpadded hour, when present. */
export function clock(ms: number): string {
  const minutesSeconds = new Date(ms).toISOString().slice(14, 19);
  const hours = Math.floor(ms / 3_600_000);
  return hours > 0 ? `${hours}:${minutesSeconds}` : minutesSeconds;
}

export interface TextPoint {
  readonly unit: string;
  readonly offset: number;
}
export interface Section {
  readonly id: string;
  readonly label: string;
  readonly depth: number;
  readonly at: TextPoint | null;
  readonly anchorId: string | null;
}
export interface TranscriptChapter extends Section {
  readonly startMs: number;
  readonly endMs: number | null;
  readonly searchExtent: { readonly start: TextPoint; readonly end: TextPoint } | null;
}
export interface TocNode {
  readonly id: string;
  readonly label: string;
  readonly at: TextPoint | null;
  readonly sectionId: string | null;
  readonly children: readonly TocNode[];
}
/**
 * Where a pdf's bytes come from: a url pdf.js fetches itself (with same-origin
 * cookies), or the host's own range reads (`bytes=0-` streams the whole file,
 * `bytes=a-b` one chunk), each answered 206 with its Content-Range (the public
 * share's carry no credentials).
 */
export type PdfFile =
  | { readonly url: string; readonly expiresAtMs: number | null }
  | {
      readonly ranges: (
        range: string,
        signal: AbortSignal,
      ) => Promise<Response>;
    };

export type TextDocument = {
  readonly kind: "text";
  readonly format: "web" | "epub" | "transcript";
  readonly identity: string;
  readonly navigationKey: string | null;
  /** The canonical publication whose fragment offsets the units carry; null when units
   * belong to other owners (X threads), to a part's source, or to no canonical text. */
  readonly generation: number | null;
  /** A part's units address its source media's fragments at this publication. */
  readonly part: { readonly mediaId: string; readonly generation: number } | null;
  readonly title: string;
  readonly transcriptNavigation: { readonly key: string; readonly chapters: readonly TranscriptChapter[] } | null;
  readonly transcriptCoverage: "full" | "partial" | null;
  readonly units: readonly TextUnit[];
  readonly ranges: readonly SourceRange[];
  positionOf(point: TextPoint): number;
  readonly xCapture: Schema<"ReaderXCaptureOut"> | null;
  readonly xArticleContent: Schema<"XArticleContent"> | null;
  readonly length: number;
  readonly sections: readonly Section[];
  readonly toc: readonly TocNode[];
  readonly sourceIssues: readonly SourceIssue[];
  readonly embeds: readonly DocumentEmbed[];
  readonly citationOccurrences: readonly { readonly citation: Schema<"CitationOut">; readonly at: TextPoint | null }[];
};
export type PdfDocument = {
  readonly kind: "pdf";
  readonly identity: string;
  /** The mounted file's proven publication; null grants no annotation authority. */
  readonly generation: number | null;
  readonly title: string;
  readonly pages: number | null;
  readonly file: PdfFile;
};
/** Identity versions the mounted body and capture manifest; mutable metadata may change. */
export type ReaderDocument = TextDocument | PdfDocument;

/** Canonical passage coordinates belong to the viewed publication, not its capture manifest.
 * Parts supply their own body identity; part.generation names the canonical parent instead. */
export function readingPublicationIdentity(doc: ReaderDocument): string | null {
  if (doc.generation !== null) return `g${doc.generation}`;
  return doc.kind === "text" && (doc.part !== null || doc.format === "transcript") ? doc.identity : null;
}

export type ReaderPoint =
  | ({ readonly kind: "text" } & TextPoint)
  /** y: 0..1 down the page. */
  | { readonly kind: "pdf"; readonly page: number; readonly y: number };
export type ReaderTarget =
  | { readonly kind: "point"; readonly point: ReaderPoint }
  | {
      readonly kind: "range";
      readonly unit: string;
      readonly start: number;
      readonly end: number;
    }
  | { readonly kind: "anchor"; readonly unit: string; readonly id: string }
  | { readonly kind: "time"; readonly ms: number }
  | {
      readonly kind: "quads";
      readonly page: number;
      readonly quads: readonly PdfQuad[];
    }
  | { readonly kind: "pdf"; readonly page: number; readonly view: import("./location").PdfView }
  /** A transient match in the current PDF query; never a saved locator. */
  | { readonly kind: "pdfMatch"; readonly page: number; readonly index: number }
  | import("./location").PdfFindDestination
  | { readonly kind: "edge"; readonly edge: "start" | "end" };
/** Where the eye is: a point and its pixel offset from the visible reading line.
 * offsetPx is positive below the line and negative above it; never persisted. */
export interface Placement {
  readonly identity: string;
  readonly point: ReaderPoint;
  readonly offsetPx: number;
  readonly zoom: number | null;
}
export interface Viewport {
  readonly identity: string;
  /** At the reading line (the scrollport's scroll-padding-top). */
  readonly primary: ReaderPoint;
  /** The visible band, as document fractions. */
  readonly start: number;
  readonly end: number;
  readonly atEnd: boolean;
  readonly intent: "reader" | "programmatic";
}
export interface Structure {
  /** Codepoints, or pages for a pdf. */
  readonly length: number;
  fraction(point: ReaderPoint): number;
  sectionAt(point: ReaderPoint): LocatedSection<Section | TranscriptChapter> | null;
  unit(id: string): TextUnit | undefined;
}

export const PDF_ZOOM = { min: 0.5, max: 2, step: 0.25 } as const;
export const clampZoom = (zoom: number) =>
  Math.min(PDF_ZOOM.max, Math.max(PDF_ZOOM.min, zoom));

/** Published and projected units retain wire order within each parent and embed. */
export function groupUnits(units: readonly TextUnit[]): {
  readonly childrenOf: (parent: string | null) => readonly TextUnit[];
  readonly byEmbed: ReadonlyMap<string, readonly TextUnit[]>;
} {
  const byParent = new Map<string | null, TextUnit[]>();
  const byEmbed = new Map<string, TextUnit[]>();
  function include<K>(groups: Map<K, TextUnit[]>, key: K, unit: TextUnit) {
    const group = groups.get(key);
    if (group) group.push(unit);
    else groups.set(key, [unit]);
  }
  for (const unit of units) {
    include(byParent, unit.xPost?.parent_unit_id ?? null, unit);
    const key = unit.xPost?.embed_occurrence_key;
    if (key != null) include(byEmbed, key, unit);
  }
  return { childrenOf: parent => byParent.get(parent) ?? [], byEmbed };
}

/** The one wire→model mapping, shared by ordinary and public readers. */
export function readerDocument(out: ReaderDocumentOut, navigationKey: string | null = null): ReaderDocument {
  if (out.kind === "pdf") {
    const { url, expires_at } = out.file;
    return {
      kind: "pdf",
      identity: out.identity,
      generation: out.publication_generation,
      title: out.title,
      pages: out.page_count,
      file: {
        url,
        expiresAtMs: expires_at === null ? null : Date.parse(expires_at),
      },
    };
  }
  const mapUnit = (unit: Schema<"ReaderUnitOut">, sourceStartOffset: number): TextUnit => {
    const mapped = {
      id: unit.id,
      sourceStartOffset,
      html: unit.html_sanitized,
      text: unit.canonical_text,
      length: unit.char_count,
      xPost: unit.x_post,
      hrefPath: unit.href_path,
      time:
        unit.t_start_ms === null
          ? null
          : {
              startMs: unit.t_start_ms,
              endMs: unit.t_end_ms ?? unit.t_start_ms,
            },
      speaker: unit.speaker_label,
    };
    return mapped;
  };
  const units = out.kind === "text_part"
    ? out.units.map((unit) => mapUnit(unit, unit.source_start_offset))
    : out.units.map((unit) => mapUnit(unit, 0));
  const { childrenOf } = groupUnits(units);
  const ranges: SourceRange[] = [];
  let length = 0;
  const append = (unit: TextUnit, start: number, end: number) => {
    if (end > start || unit.length === 0) ranges.push({ unit: unit.id, start, end, position: length });
    length += end - start;
  };
  const appendUnit = (root: TextUnit) => {
    let offset = 0;
    for (const child of childrenOf(root.id)) {
      const slot = child.xPost!.insertion_offset ?? root.length;
      if (slot < offset || slot > root.length) throw new Error("source insertion is outside its ordered parent");
      append(root, offset, slot);
      appendUnit(child);
      offset = slot;
    }
    append(root, offset, root.length);
  };
  for (const root of childrenOf(null)) appendUnit(root);
  type PointOut = Schema<"ReaderPointOut">;
  type TocOut = Schema<"ReaderTocNodeOut">;
  const point = (at: PointOut): TextPoint => ({
    unit: at.unit_id,
    offset: at.offset,
  });
  const toc = (node: TocOut): TocNode => ({
    id: node.id,
    label: node.label,
    at: node.at === null ? null : point(node.at),
    sectionId: node.section_id,
    children: node.children.map(toc),
  });
  const transcriptNavigation = out.kind === "transcript" ? {
    key: out.transcript_navigation.key,
    chapters: out.transcript_navigation.chapters.map((chapter): TranscriptChapter => ({
      id: chapter.id, label: chapter.label, depth: 0, anchorId: null,
      startMs: chapter.start_ms, endMs: chapter.end_ms,
      at: chapter.at === null ? null : point(chapter.at),
      searchExtent: chapter.search_extent === null ? null : {
        start: point(chapter.search_extent.start), end: point(chapter.search_extent.end),
      },
    })),
  } : null;
  return {
    kind: "text",
    format: out.kind === "text_part" ? out.source_format === "web_article" ? "web" : "epub" : out.kind === "web_article" || out.kind === "x_capture" ? "web" : out.kind,
    identity: out.identity,
    navigationKey,
    generation: out.kind === "web_article" || out.kind === "epub" ? out.publication_generation : null,
    part: out.kind === "text_part" ? { mediaId: out.provenance.source_media_id, generation: out.provenance.source_generation } : null,
    title: out.title,
    units,
    ranges,
    positionOf: readingPositions(ranges),
    transcriptNavigation,
    transcriptCoverage: out.kind === "transcript" ? out.transcript_coverage : null,
    xCapture: out.x_capture,
    xArticleContent: out.x_article_content,
    length,
    sections: transcriptNavigation?.chapters ?? out.sections.map((section) => ({
      id: section.id,
      label: section.label,
      depth: section.depth,
      at: point(section.at),
      anchorId: section.anchor_id,
    })),
    toc: transcriptNavigation ? transcriptNavigation.chapters.map((chapter) => ({
      id: chapter.id, label: chapter.label, at: chapter.at, sectionId: chapter.id, children: [],
    })) : out.toc_nodes.map(toc),
    sourceIssues: out.source_issues,
    embeds: out.embeds,
    citationOccurrences: out.citation_occurrences.map(occurrence => ({ citation: occurrence.citation, at: occurrence.at === null ? null : point(occurrence.at) })),
  };
}

/** A unit can resume after an embedded child. Address its latest eligible interval. */
function readingPositions(ranges: readonly SourceRange[]): (point: TextPoint) => number {
  const last = new Map<string, SourceRange>();
  const previous = new Map<SourceRange, SourceRange>();
  for (const range of ranges) {
    const prior = last.get(range.unit);
    if (prior) previous.set(range, prior);
    last.set(range.unit, range);
  }
  return point => {
    let range = last.get(point.unit);
    while (range && range.start > point.offset) range = previous.get(range);
    return range ? range.position + Math.min(point.offset, range.end) - range.start : 0;
  };
}

/** Half-open source coverage; publication order breaks overlaps. */
export function transcriptUnitAtTime(units: readonly TextUnit[], ms: number): TextUnit | null {
  return units.findLast((unit) => unit.time !== null && unit.time.startMs <= ms && ms < unit.time.endMs) ?? null;
}

/** A reading chapter requires unique whole-cue membership, independently of playback. */
export function transcriptChapterAtPoint(doc: TextDocument, point: TextPoint): TranscriptChapter | null {
  const time = doc.units.find((unit) => unit.id === point.unit)?.time;
  if (!time || time.endMs <= time.startMs) return null;
  const chapters = doc.transcriptNavigation?.chapters.filter((chapter) =>
    chapter.endMs !== null && chapter.startMs <= time.startMs && time.endMs <= chapter.endMs,
  ) ?? [];
  return chapters.length === 1 ? chapters[0] : null;
}

interface LocatedSection<T> {
  readonly section: T;
  readonly extent: readonly [number, number] | null;
}

/** The last start at or before the point and the first strictly later boundary. */
export function textSectionLookup<T extends { readonly at: TextPoint | null }>(
  sections: readonly T[], offset: (point: TextPoint) => number, length: number,
): (point: TextPoint) => LocatedSection<T> | null {
  const ordered = sections.flatMap(section => section.at === null ? [] : [{ section, at: offset(section.at) }])
    .sort((a, b) => a.at - b.at);
  if (ordered.length === 0) return () => null;
  return point => {
    const at = offset(point);
    let low = 0, high = ordered.length;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (ordered[mid]!.at <= at) low = mid + 1;
      else high = mid;
    }
    const current = ordered[low - 1];
    return current ? { section: current.section, extent: [current.at, ordered[low]?.at ?? length] } : null;
  };
}

export function structureOf(
  doc: ReaderDocument,
  pages: number | null,
): Structure {
  if (doc.kind === "pdf") {
    const length = pages ?? doc.pages ?? 1;
    return {
      length,
      fraction: (p) =>
        p.kind === "pdf" ? Math.min(1, (p.page - 1 + p.y) / length) : 0,
      sectionAt: () => null,
      unit: () => undefined,
    };
  }
  const units = new Map(doc.units.map((unit) => [unit.id, unit]));
  const sectionAt = doc.transcriptNavigation === null
    ? textSectionLookup(doc.sections, doc.positionOf, doc.length)
    : (point: TextPoint): LocatedSection<TranscriptChapter> | null => {
        const section = transcriptChapterAtPoint(doc, point);
        if (!section) return null;
        const exact = section.searchExtent;
        return { section, extent: exact ? [doc.positionOf(exact.start), doc.positionOf(exact.end)] : null };
      };
  return {
    length: doc.length,
    fraction: (p) =>
      p.kind === "text" && doc.length > 0 ? doc.positionOf(p) / doc.length : 0,
    sectionAt: (p) => p.kind === "text" ? sectionAt(p) : null,
    unit: (id) => units.get(id),
  };
}

/** The cursor's locator at a point: exact offset and fraction; the legacy fields stay null. */
export function locatorAt(
  doc: ReaderDocument,
  structure: Structure,
  point: ReaderPoint,
  extra: { readonly terminal: boolean; readonly zoom: number | null },
): Locator {
  if (point.kind === "pdf") {
    // A pdf's progression is page-local; the end of the document needs no marker.
    return {
      kind: "pdf",
      page: point.page,
      page_progression: point.y,
      zoom: extra.zoom,
      position: null,
    };
  }
  const last = doc.kind === "text" ? doc.ranges.at(-1) : undefined;
  const at =
    extra.terminal && last ? { unit: last.unit, offset: last.end } : point;
  const unit = structure.unit(at.unit);
  const source = sourcePoint(doc, at);
  if (!unit || !source) throw new Error("reader point is outside its mounted source");
  const locations = {
    text_offset: source.offset,
    progression: null,
    total_progression: extra.terminal
      ? 1
      : Math.min(1, structure.fraction({ kind: "text", ...at })),
    position: null,
  };
  // Capture the exact passage in the same Unicode code-point coordinates as the reader.
  const chars = Array.from(unit.text);
  const start = at.offset;
  const nonblank = (value:string) => value.trim() ? value : null;
  const quote = nonblank(chars.slice(start,start+40).join(""));
  const text = {quote,quote_prefix:quote && nonblank(chars.slice(Math.max(0,start-24),start).join("")),
    quote_suffix:quote && nonblank(chars.slice(start+40,start+64).join(""))};
  if (unit?.xPost?.owner) {
    return { kind: "x", occurrence_id: at.unit, capture_id: unit.xPost.owner.capture_id, fragment_id: unit.xPost.owner.fragment_id,
      source_revision_id: unit.xPost.source_revision_id, locations, text };
  }
  if (doc.kind === "text" && doc.format === "epub") {
    return {
      kind: "epub",
      target: {
        fragment_id: at.unit,
        href_path: unit?.hrefPath ?? "",
        anchor_id: null,
      },
      locations,
      text,
    };
  }
  const kind =
    doc.kind === "text" && doc.format === "transcript" ? "transcript" : "web";
  return { kind, target: { fragment_id: at.unit }, locations, text };
}

/** null: the locator names a unit (or format) this publication does not have. */
export function targetOfLocator(
  doc: ReaderDocument,
  locator: Locator,
): ReaderTarget | null {
  if (locator.kind === "pdf" || doc.kind === "pdf") {
    return locator.kind === "pdf" && doc.kind === "pdf"
      ? {
          kind: "point",
          point: {
            kind: "pdf",
            page: locator.page,
            y: locator.page_progression ?? 0,
          },
        }
      : null;
  }
  const unit = doc.units.find(
    (candidate) => locator.kind === "x"
      ? candidate.id === locator.occurrence_id && candidate.xPost?.owner?.capture_id === locator.capture_id && candidate.xPost.owner.fragment_id === locator.fragment_id &&
        candidate.xPost.source_revision_id === locator.source_revision_id
      : candidate.id === locator.target.fragment_id,
  );
  if (!unit) return null;
  const offset = locator.locations.text_offset;
  if (
    offset === null &&
    locator.kind === "epub" &&
    locator.target.anchor_id !== null
  ) {
    return {
      kind: "anchor",
      unit: unit.id,
      id: locator.target.anchor_id,
    };
  }
  return localPoint(unit, offset ?? unit.sourceStartOffset);
}

/** A source fragment may be mounted under an X occurrence id. Document order decides its first occurrence. */
export function sourceUnit(doc: ReaderDocument, id: string) {
  return doc.kind === "text" ? doc.units.find(unit => unit.id === id || unit.xPost?.owner?.fragment_id === id) : undefined;
}

function localOffset(unit: TextUnit, sourceOffset: number): number | null {
  const offset = sourceOffset - unit.sourceStartOffset;
  return offset >= 0 && offset <= unit.length ? offset : null;
}

/** Only the caller's admitted unit determines the coordinate origin. */
export function localPoint(unit: TextUnit | undefined, sourceOffset: number) {
  if (!unit) return null;
  const offset = localOffset(unit, sourceOffset);
  return offset === null ? null : { kind: "point", point: { kind: "text", unit: unit.id, offset } } as const;
}

export function localRange(unit: TextUnit | undefined, sourceStart: number, sourceEnd: number) {
  if (!unit) return null;
  const start = localOffset(unit, sourceStart), end = localOffset(unit, sourceEnd);
  return start === null || end === null ? null : { kind: "range", unit: unit.id, start, end } as const;
}

/** Mounted points leave the reader in canonical source coordinates. */
export function sourcePoint(doc: ReaderDocument, point: TextPoint): TextPoint | null {
  if (doc.kind !== "text") return null;
  const unit = doc.units.find((unit) => unit.id === point.unit);
  return unit && point.offset >= 0 && point.offset <= unit.length
    ? { unit: unit.id, offset: point.offset + unit.sourceStartOffset }
    : null;
}


/** Portable destinations use source offsets; mounted targets use local offsets. */
export function sourceTarget(doc: ReaderDocument, target: ReaderDestination["target"]): ReaderDestination["target"] | null {
  if (target.kind === "point") {
    const point = sourcePoint(doc,target.point);
    return point ? {kind:"point",point:{kind:"text",...point}} : null;
  }
  if (target.kind === "range") {
    const start=sourcePoint(doc,{unit:target.unit,offset:target.start});
    const end=sourcePoint(doc,{unit:target.unit,offset:target.end});
    return start && end ? {kind:"range",unit:start.unit,start:start.offset,end:end.offset} : null;
  }
  return target;
}

export function localTarget(doc: ReaderDocument, target: ReaderDestination["target"]): ReaderDestination["target"] | null {
  if (target.kind === "point") return localPoint(sourceUnit(doc, target.point.unit), target.point.offset);
  if (target.kind === "range") return localRange(sourceUnit(doc, target.unit), target.start, target.end);
  return target;
}
