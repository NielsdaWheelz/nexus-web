import { isCanonicalWhitespace } from "@nexus/authored/canonical";
import { captureNativeExcerpt, excerptSourceRoot, excerptSourceRange, UnsupportedExcerpt } from "./excerpt";
import { excerptTextParts, excerptCanonicalProof, type ExcerptBody } from "@nexus/authored/excerpt";
// Text geometry over the mounted units: canonical cursors per unit (built
// lazily, the eight most recent kept), viewport capture and positioning.
// Positioning realizes its destination unit before measuring: skipped content
// can retain descendant rectangles that no longer belong to its unit's layout.
// Capture measures boxes, never hit-tests, so a sheet or menu over the text
// cannot hide the reading position. A unit whose rendered text differs from its canonical text
// has no cursor: it is not selectable or paintable, so a range in it is no
// place to go, and points in it fall back to its start rather than a wrong
// offset.
import {
  buildDomTextCursor,
  isCanonicalTextSkipped,
  type DomTextCursor,
} from "@/lib/canonicalText/domTextCursor";
import {
  resolveDomRangeOffsets,
  resolveDomTextRanges,
} from "@/lib/canonicalText/domTextRanges";
import { transcriptUnitAtTime } from "../model";
import type { PassageGeometry, TextRange } from "../DocumentReader";
import { measureScrollport, readScrollport } from "../scrollport";
import type {
  Placement,
  ReaderTarget,
  TextDocument,
  TextPoint,
  SourceRange,
  Viewport,
} from "../model";

interface Entry {
  readonly cursor: DomTextCursor;
}
export interface TextCapture {
  readonly viewport: Omit<Viewport, "identity" | "intent">;
  readonly placement: Omit<Placement, "identity">;
}
export interface TextGeometry {
  pageLines(bounds: DOMRectReadOnly, linePitch: number): PageLines | null;
  capture(): TextCapture | null;
  /** Keep one destination laid out; a new position releases the previous one. */
  realize(to: ReaderTarget | Placement): () => void;
  /** One synchronous attempt; arrived() verifies it after layout. */
  scrollTo(to: ReaderTarget | Placement): boolean;
  arrived(to: ReaderTarget | Placement): boolean;
  ranges(unit: string, start: number, end: number): StaticRange[];
  measurePassage(anchor: TextRange): PassageGeometry | null;
  selection(selection: Selection): {
    readonly kind: "Captured";
    readonly anchor: { kind: "text"; unit: string; start: number; end: number };
    readonly quote: string;
    readonly excerpt: ExcerptBody;
    readonly excerpt_start: number;
    readonly excerpt_end: number;
  } | { readonly kind: "Rejected"; readonly reason: "CrossUnit" | "UnsupportedExcerpt" | "PartialTable" } | null;
  /** A unique canonical id/name alias, scoped to its published source unit. */
  anchor(unit: string, id: string): HTMLElement | null;
}

const CACHE = 8;
const TOLERANCE_PX = 2;

type Line = Pick<DOMRectReadOnly, "top" | "bottom">;
type PageLines = { readonly first: Line; readonly last: Line };

/** Whole visual lines, including inline fragments raised above their baseline. */
export function lineEdges(
  rects: readonly Pick<DOMRectReadOnly, "top" | "bottom" | "width">[],
  top: number,
  bottom: number,
): PageLines | null {
  const lines: Line[] = [];
  for (const rect of rects.filter(rect => rect.width > 0 && rect.bottom > rect.top).sort((a, b) => a.top - b.top)) {
    const tail = lines.at(-1);
    if (tail &&
      Math.min(tail.bottom, rect.bottom) - rect.top > Math.min(tail.bottom - tail.top, rect.bottom - rect.top) / 2) {
      lines[lines.length - 1] = { top: tail.top, bottom: Math.max(tail.bottom, rect.bottom) };
    } else {
      lines.push({ top: rect.top, bottom: rect.bottom });
    }
  }
  const whole = lines.filter(line => line.top >= top && line.bottom <= bottom);
  return whole.length < 2 ? null : { first: whole[0], last: whole[whole.length - 1] };
}

export function createTextGeometry(
  scrollport: HTMLElement,
  column: HTMLElement,
  doc: Pick<TextDocument, "units" | "length" | "ranges">,
): TextGeometry {
  const units = new Map(doc.units.map((unit) => [unit.id, unit]));
  const cache = new Map<string, Entry | null>();
  let releaseRealized: (() => void) | null = null;
  // One live range, reused for measuring: each live range taxes every dom mutation.
  const probe = scrollport.ownerDocument.createRange();
  const section = (unit: string) =>
    column.querySelector<HTMLElement>(
      `[data-reader-unit="${CSS.escape(unit)}"]`,
    );
  const text = (unit: string) =>
    section(unit)?.querySelector("[data-reader-text]") ?? null;

  function entry(unit: string): Entry | null {
    if (cache.has(unit)) {
      const hit = cache.get(unit)!;
      cache.delete(unit);
      cache.set(unit, hit);
      return hit;
    }
    const root = text(unit);
    const expected = units.get(unit)?.text;
    if (!root || expected === undefined) return null;
    const cursor = buildDomTextCursor(root, (el) =>
      el.hasAttribute("data-document-embed-ui") || el.hasAttribute("data-reader-unit"),
    );
    const built = cursor.emitted === expected ? { cursor } : null;
    cache.set(unit, built);
    if (cache.size > CACHE) cache.delete(cache.keys().next().value!);
    return built;
  }

  /**
   * The rectangle of the authored character at a point, else the nearest
   * rendered one after it (before: before it), else on the other side.
   */
  function rectAt(point: TextPoint, before = false): DOMRect | null {
    const found = entry(point.unit);
    const rectOf = (i: number) => {
      const span = found!.cursor.provenance[i].spans[0];
      if (!span) return null;
      probe.setStart(span.node, span.startUtf16);
      probe.setEnd(span.node, span.endUtf16);
      return (
        [...probe.getClientRects()].find((r) => r.width > 0 || r.height > 0) ??
        null
      );
    };
    if (found) {
      const { length } = found.cursor;
      const after = (from: number) => {
        for (let i = from; i < length; i += 1) {
          const rect = rectOf(i);
          if (rect) return rect;
        }
        return null;
      };
      const behind = (from: number) => {
        for (let i = Math.min(from, length - 1); i >= 0; i -= 1) {
          const rect = rectOf(i);
          if (rect) return rect;
        }
        return null;
      };
      const rect = before
        ? (behind(point.offset) ?? after(point.offset))
        : (after(point.offset) ?? behind(point.offset - 1));
      if (rect) return rect;
    }
    return section(point.unit)?.getBoundingClientRect() ?? null;
  }

  /** Source boundaries, not enclosing parent boxes: a parent can surround another source. */
  function rangeBelow(y: number, view: DOMRectReadOnly): SourceRange | null {
    let [lo, hi] = [0, doc.ranges.length];
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      const range = doc.ranges[mid];
      const shell = range.start === 0 && range.end === units.get(range.unit)?.length
        ? section(range.unit)
        : null;
      // A whole top-level unit is paint-contained. Keep exact probes inside
      // the paint window, where retained text rectangles can disagree with
      // a unit's intrinsic placeholder.
      if (shell?.parentElement === column) {
        const bounds = shell.getBoundingClientRect();
        if (bounds.top >= view.bottom + view.height && bounds.top > y) {
          hi = mid;
          continue;
        }
        if (bounds.bottom <= view.top - view.height && bounds.bottom <= y) {
          lo = mid + 1;
          continue;
        }
      }
      const box = rectAt({ unit: range.unit, offset: Math.max(range.start, range.end - 1) }, true);
      if (box && box.bottom > y) hi = mid;
      else lo = mid + 1;
    }
    return doc.ranges[lo] ?? doc.ranges.at(-1) ?? null;
  }

  function offsetAt(range: SourceRange, y: number): number {
    let [lo, hi] = [range.start, range.end];
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      const box = rectAt({ unit: range.unit, offset: mid }, true);
      if (box && box.bottom > y) hi = mid;
      else lo = mid + 1;
    }
    return lo;
  }

  function fractionAt(y: number, view: DOMRect): number | null {
    const range = rangeBelow(y, view);
    return range && doc.length > 0
      ? (range.position + offsetAt(range, y) - range.start) / doc.length : null;
  }

  function targetPoint(to: ReaderTarget): TextPoint | null {
    if (to.kind === "point") return to.point.kind === "text" ? to.point : null;
    if (to.kind === "range") return { unit: to.unit, offset: to.start };
    if (to.kind === "time") {
      const unit = transcriptUnitAtTime(doc.units, to.ms);
      return unit ? { unit: unit.id, offset: 0 } : null;
    }
    return null;
  }

  /** The current top of a target, and where it belongs. */
  function aim(
    to: ReaderTarget | Placement,
  ): { top: number; want: number } | null {
    const snapshot = readScrollport(scrollport);
    if (!snapshot) return null;
    const line = snapshot.readingLine;
    if ("offsetPx" in to) {
      const rect = to.point.kind === "text" ? rectAt(to.point) : null;
      return rect && { top: rect.top, want: line + to.offsetPx };
    }
    if (to.kind === "anchor") {
      const element = anchor(to.unit, to.id);
      const shell = section(to.unit);
      if (!element || !shell) return null;
      const box = element.getBoundingClientRect();
      const bounds = shell.getBoundingClientRect();
      // A skipped unit can retain descendant rectangles outside its placeholder.
      if (box.bottom < bounds.top || box.top > bounds.bottom) return null;
      return { top: box.top, want: line };
    }
    if (to.kind === "range" && !entry(to.unit)) return null;
    const point = targetPoint(to);
    const rect = point && units.has(point.unit) ? rectAt(point) : null;
    return rect && { top: rect.top, want: line };
  }

  function anchor(unit: string, id: string): HTMLElement | null {
    const root = text(unit);
    if (!root || !id) return null;
    const escaped = CSS.escape(id);
    const matches = Array.from(
      root.querySelectorAll<HTMLElement>(`[id="${escaped}"], [name="${escaped}"]`),
    ).filter((element) => {
      for (
        let current: Element | null = element;
        current && current !== root.parentElement;
        current = current.parentElement
      ) {
        if (isCanonicalTextSkipped(current) || current.hasAttribute("data-document-embed-ui") || current !== root && current.hasAttribute("data-reader-unit")) return false;
      }
      return true;
    });
    return matches.length === 1 ? matches[0] : null;
  }

  return {
    realize(to) {
      releaseRealized?.();
      let unit: string | undefined;
      if ("offsetPx" in to) {
        if (to.point.kind === "text") unit = to.point.unit;
      } else if (to.kind === "anchor") unit = to.unit;
      else if (to.kind === "edge") {
        unit = (to.edge === "start" ? doc.units[0] : doc.units.at(-1))?.id;
      } else unit = targetPoint(to)?.unit;
      const element = unit ? section(unit) : null;
      if (!element) return () => {};
      const previous = element.style.contentVisibility;
      element.style.contentVisibility = "visible";
      const release = () => {
        if (releaseRealized !== release) return;
        releaseRealized = null;
        // Releasing a unit must keep its geometry before a rendering update remembers its size.
        // The border-box height equals the content-box height while .unit has no block padding or border.
        if (element.checkVisibility({ contentVisibilityAuto: true })) {
          const height = element.getBoundingClientRect().height;
          if (height > 0) element.style.containIntrinsicBlockSize = `auto ${height}px`;
        }
        element.style.contentVisibility = previous;
      };
      releaseRealized = release;
      return release;
    },
    pageLines(bounds, linePitch) {
      // Include the fragments of both boundary lines before testing which are whole.
      const top = bounds.top - linePitch;
      const bottom = bounds.bottom + linePitch;
      const first = rangeBelow(top, bounds);
      const last = rangeBelow(bottom, bounds);
      if (!first || !last) return null;
      const rects: DOMRect[] = [];
      const stop = doc.ranges.indexOf(last);
      for (let i = doc.ranges.indexOf(first); i <= stop; i++) {
        const range = doc.ranges[i];
        const start = range === first ? offsetAt(range, top) : range.start;
        const end = range === last ? Math.min(range.end, offsetAt(range, bottom) + 1) : range.end;
        const found = entry(range.unit);
        if (!found || start >= end) continue;
        for (const span of resolveDomTextRanges(found.cursor, start, end) ?? []) {
          probe.setStart(span.startContainer, span.startOffset);
          probe.setEnd(span.endContainer, span.endOffset);
          rects.push(...probe.getClientRects());
        }
      }
      return lineEdges(rects, bounds.top, bounds.bottom);
    },
    capture() {
      const snapshot = readScrollport(scrollport);
      if (!snapshot) return null;
      const { bounds: view, readingLine: line } = snapshot;
      const at = rangeBelow(line, view);
      if (!at) return null;
      // The first character whose line reaches below the reading line (the
      // unit's end past its text); a unit without a cursor reads from its start.
      // An unrendered offset (a block separator) belongs to the line before it.
      const primary: TextPoint = { unit: at.unit, offset: offsetAt(at, line) };
      const rect = rectAt(primary);
      const atEnd =
        scrollport.scrollHeight -
          scrollport.clientHeight -
          scrollport.scrollTop <=
        TOLERANCE_PX;
      const here =
        doc.length > 0 ? (at.position + primary.offset - at.start) / doc.length : 0;
      const point = { kind: "text" as const, ...primary };
      return {
        viewport: {
          primary: point,
          start: fractionAt(view.top + 1, view) ?? here,
          end: atEnd ? 1 : (fractionAt(view.bottom - 1, view) ?? here),
          atEnd,
        },
        placement: {
          point,
          offsetPx: (rect ? rect.top : line) - line,
          zoom: null,
        },
      };
    },
    scrollTo(to) {
      if (!("offsetPx" in to) && to.kind === "edge") {
        scrollport.scrollTop =
          to.edge === "start" ? 0 : scrollport.scrollHeight;
        return true;
      }
      const target = aim(to);
      if (!target) return false;
      const delta = target.top - target.want;
      if (Math.abs(delta) > TOLERANCE_PX) scrollport.scrollTop += delta;
      return true;
    },
    arrived(to) {
      const max = scrollport.scrollHeight - scrollport.clientHeight;
      if (!("offsetPx" in to) && to.kind === "edge") {
        return to.edge === "start"
          ? scrollport.scrollTop <= 0
          : scrollport.scrollTop >= max - 1;
      }
      const target = aim(to);
      if (!target) return false;
      const clamped =
        (target.top > target.want && scrollport.scrollTop >= max - 1) ||
        (target.top < target.want && scrollport.scrollTop <= 0);
      return clamped || Math.abs(target.top - target.want) <= TOLERANCE_PX;
    },
    ranges(unit, start, end) {
      const found = entry(unit);
      return (found && resolveDomTextRanges(found.cursor, start, end)) ?? [];
    },
    measurePassage({ unit, start, end }) {
      const bounds = measureScrollport(scrollport);
      if (!bounds || !column.isConnected) return null;
      const found = entry(unit);
      if (!found) return null;
      const ranges = resolveDomTextRanges(found.cursor, start, end);
      if (!ranges) return null;
      // Preserve canonical range order: offscreen endpoints must not become
      // the first/last visible line when contextual controls are positioned.
      const lines = ranges.flatMap((range) => {
        probe.setStart(range.startContainer, range.startOffset);
        probe.setEnd(range.endContainer, range.endOffset);
        return [...probe.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 0);
      });
      if (!lines.length) return null;
      const left = Math.min(...lines.map((rect) => rect.left));
      const top = Math.min(...lines.map((rect) => rect.top));
      const right = Math.max(...lines.map((rect) => rect.right));
      const bottom = Math.max(...lines.map((rect) => rect.bottom));
      return {
        rect: new DOMRect(left, top, right - left, bottom - top),
        lines,
        bounds,
      };
    },
    selection(selection) {
      if (selection.isCollapsed || selection.rangeCount === 0) return null;
      const range = selection.getRangeAt(0);
      const owner = (node: Node) =>
        (node instanceof Element
          ? node
          : node.parentElement
        )?.closest<HTMLElement>("[data-reader-unit]");
      const unit = owner(range.startContainer);
      const id = unit?.dataset.readerUnit;
      const end = owner(range.endContainer);
      if (!unit || !id || !end || !column.contains(unit) || !column.contains(end)) return null;
      if (end !== unit || [...unit.querySelectorAll("[data-reader-unit]")].some((child) => range.intersectsNode(child)))
        return { kind: "Rejected", reason: "CrossUnit" };
      const found = entry(id);
      const offsets = found && resolveDomRangeOffsets(found.cursor, range);
      if (!offsets || offsets.endOffset <= offsets.startOffset) return null;
      const sourceRoot = excerptSourceRoot(text(id)!, range);
      const sourceRange = excerptSourceRange(sourceRoot, range);
      const extent = resolveDomRangeOffsets(found!.cursor, sourceRange);
      if (!extent) return { kind: "Rejected", reason: "UnsupportedExcerpt" };
      let excerpt: ExcerptBody;
      try { excerpt = captureNativeExcerpt(sourceRoot, range, sourceRoot !== text(id)); }
      catch (error) { if (error instanceof UnsupportedExcerpt) return { kind: "Rejected", reason: error.reason }; throw error; }
      const canonical = excerptCanonicalProof(excerpt);
      const sourceText = Array.from(units.get(id)!.text);
      while (extent.startOffset < extent.endOffset && isCanonicalWhitespace(sourceText[extent.startOffset]!)) extent.startOffset++;
      while (extent.endOffset > extent.startOffset && isCanonicalWhitespace(sourceText[extent.endOffset - 1]!)) extent.endOffset--;
      if (canonical.emitted !== sourceText.slice(extent.startOffset, extent.endOffset).join("")) return { kind: "Rejected", reason: "UnsupportedExcerpt" };
      if (canonical.selection===null ||
        extent.startOffset+canonical.selection.start_offset!==offsets.startOffset ||
        extent.startOffset+canonical.selection.end_offset!==offsets.endOffset) return {kind:"Rejected",reason:"UnsupportedExcerpt"};
      const quote = excerptTextParts(excerpt).exact;
      return {
        kind: "Captured",
        anchor: {
          kind: "text",
          unit: id,
          start: offsets.startOffset,
          end: offsets.endOffset,
        },
        quote, excerpt, excerpt_start: extent.startOffset, excerpt_end: extent.endOffset,
      };
    },
    anchor,
  };
}
