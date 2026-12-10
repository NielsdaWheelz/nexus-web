// Remote reader roots: identity, facets and canonical source context. Local authored
// annotations and links never pass through these helpers.
import * as Icon from "@/lib/ui/icons";
import type { Schema } from "@/lib/api/wire";
import { assertNever } from "@/lib/assertNever";
import type { MarkAnchor, TextRange } from "@/lib/documentReader/DocumentReader";
import type { ReaderDocument, ReaderPoint, Structure, Viewport } from "@/lib/documentReader/model";
import { targetOfResolution } from "../hostedReader";

/** A server-derived root: source reference, assistant evidence or shared highlight. */
export type EvidenceRoot = Schema<"ReaderEvidenceRootOut"> & {
  readonly source: {
    readonly media_id: string;
    readonly identity: string;
  };
};

export const FILTERS = ["highlights", "footnotes", "citations", "links", "machine_links"] as const;
export type Filter = (typeof FILTERS)[number];
export const FILTER_LABELS: Record<Filter, string> = {
  highlights: "highlights", footnotes: "footnotes", citations: "citations", links: "links", machine_links: "librarian links",
};
export const FILTER_ICONS: Record<Filter, Icon.Glyph | null> = {
  highlights: Icon.Highlight, footnotes: Icon.SourceReference, citations: Icon.Citation, links: Icon.Link, machine_links: null,
};

export function factFacet(fact: Schema<"ReaderDirectFactOut">): Exclude<Filter, "highlights" | "footnotes"> {
  if (fact.origin === "citation" && fact.ordinal !== null) return "citations";
  return fact.origin === "assistant" || fact.origin === "discovery" ? "machine_links" : "links";
}

/** Placed passages and citation occurrences keep their own identity. */
export function evidenceRootKey(root: Pick<Schema<"ReaderEvidenceRootOut">, "ref" | "near" | "direct_facts">): string {
  if (root.near) return `${root.direct_facts[0].edge_id}:${root.near}`;
  return root.direct_facts.find(fact => factFacet(fact) === "citations")?.edge_id ?? root.ref;
}

export function facets(root: EvidenceRoot): ReadonlySet<Filter> {
  const result = new Set<Filter>(root.direct_facts.map(factFacet));
  const content = root.content;
  switch (content.kind) {
    case "Highlight": result.add("highlights"); break;
    case "SourceReference": result.add("footnotes"); break;
    case "Resource": break;
    default: assertNever(content);
  }
  return result;
}

export function markerFacet(root: EvidenceRoot): Filter {
  const content = root.content;
  switch (content.kind) {
    case "Highlight": return "highlights";
    case "SourceReference": return "footnotes";
    case "Resource": {
      const own = facets(root);
      return own.has("citations") ? "citations" : own.has("links") ? "links" : "machine_links";
    }
    default: return assertNever(content);
  }
}

export function matches(root: EvidenceRoot, id: string): boolean {
  if (root.near) return evidenceRootKey(root) === id;
  return root.ref === id || root.direct_facts.some((fact) => fact.edge_id === id)
    || root.content.kind === "Highlight" && root.content.highlight_id === id
    || root.content.kind === "SourceReference" && (root.content.stable_key === id || root.content.marker_anchor_id === id);
}

export function revealFacet(root: EvidenceRoot, id: string, hidden: ReadonlySet<Filter>): Filter {
  const fact = root.direct_facts.find((fact) => fact.edge_id === id);
  if (fact) return factFacet(fact);
  if (root.content.kind === "Highlight" && root.content.highlight_id === id) return "highlights";
  if (root.content.kind === "SourceReference" && (root.content.stable_key === id || root.content.marker_anchor_id === id)) return "footnotes";
  return FILTERS.find((facet) => facets(root).has(facet) && !hidden.has(facet)) ?? markerFacet(root);
}

/** Only exact text ranges and PDF quads name words on the page. */
export function passageAnchor(resolution: EvidenceRoot["resolution"], doc: ReaderDocument): MarkAnchor | null {
  if (!resolution) return null;
  const target = targetOfResolution(resolution, doc);
  if (target?.kind === "range") return { kind: "text", unit: target.unit, start: target.start, end: target.end };
  if (target?.kind === "quads" && doc.kind === "pdf") return { kind: "pdf", page: target.page, quads: target.quads };
  return null;
}

/** A run of entries names one extent, regardless of the source order of PDF quads. */
export function extentKey(anchor: MarkAnchor): string {
  return anchor.kind === "text"
    ? JSON.stringify(["text", anchor.unit, anchor.start, anchor.end])
    : JSON.stringify(["pdf", anchor.page, anchor.quads.map(quad =>
      [quad.x1, quad.y1, quad.x2, quad.y2, quad.x3, quad.y3, quad.x4, quad.y4].join(",")).sort()]);
}

/** Text extents carry reading points; PDF anchors retain page-space quads.
 * Time ranges use intersecting units only. */
export function inViewportSpan(at: number, viewport: Pick<Viewport, "start" | "end">): boolean {
  const span = viewport.end - viewport.start;
  return at >= viewport.start - span && at <= viewport.end + span;
}

export function near(roots: readonly EvidenceRoot[], doc: ReaderDocument, structure: Structure, viewport: Viewport): string[] {
  const refs: string[] = [];
  for (const root of roots) {
    if (root.content.kind !== "SourceReference") continue;
    const extent = rootExtent(root.resolution, doc);
    if (!extent) continue;
    const start = extent.kind === "text" ? extent.start : { kind: "pdf" as const, page: extent.anchor.page, y: 0 };
    if (inViewportSpan(structure.fraction(start), viewport)) refs.push(root.ref);
  }
  return refs;
}

export function rootExtent(resolution: EvidenceRoot["resolution"], doc: ReaderDocument):
  | {
    readonly kind: "text";
    readonly start: Extract<ReaderPoint, { kind: "text" }>;
    readonly end: Extract<ReaderPoint, { kind: "text" }>;
    readonly anchor: TextRange;
  }
  | {
    readonly kind: "pdf";
    readonly anchor: Extract<MarkAnchor, { kind: "pdf" }>;
  }
  | null {
  if (!resolution) return null;
  const target = targetOfResolution(resolution,doc);
  if (!target) return null;
  if (target.kind === "range") return {
    kind: "text",
    start: { kind: "text", unit: target.unit, offset: target.start },
    end: { kind: "text", unit: target.unit, offset: target.end },
    anchor: { kind: "text", unit: target.unit, start: target.start, end: target.end },
  };
  if (target.kind === "quads") return doc.kind === "pdf" ? {
    kind: "pdf", anchor: { kind: "pdf", page: target.page, quads: target.quads },
  } : null;
  if (target.kind === "point" && target.point.kind === "pdf") return doc.kind === "pdf" ? {
    kind: "pdf",
    anchor: { kind: "pdf", page: target.point.page, quads: [{ x1: 0, y1: 0, x2: 1, y2: 0, x3: 0, y3: 0.01, x4: 1, y4: 0.01 }] },
  } : null;
  const locator = resolution.kind === "Resolved" ? resolution.anchor.locator : null;
  if (target.kind !== "time" || doc.kind !== "text" || !locator || !("t_end_ms" in locator)) return null;
  const units = doc.units.filter((unit) => unit.time && unit.time.endMs > locator.t_start_ms && unit.time.startMs < locator.t_end_ms);
  const first = units[0], last = units.at(-1);
  if (!first?.time || !last?.time) return null;
  const offset = (unit: typeof first, ms: number) => unit.length * (ms - unit.time!.startMs) / (unit.time!.endMs - unit.time!.startMs);
  const start = offset(first, Math.max(locator.t_start_ms, first.time.startMs));
  const end = offset(last, Math.min(locator.t_end_ms, last.time.endMs));
  return {
    kind: "text",
    start: { kind: "text", unit: first.id, offset: start },
    end: { kind: "text", unit: last.id, offset: end },
    anchor: { kind: "text", unit: first.id, start: Math.floor(start), end: Math.ceil(offset(first, Math.min(locator.t_end_ms, first.time.endMs))) },
  };
}
