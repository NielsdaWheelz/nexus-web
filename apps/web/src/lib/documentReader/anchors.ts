// Passage identity ignores quote text and PDF quad order. Geometry capture keeps
// source order for measuring native endpoints; keys never reorder that capture.
import type { MarkAnchor } from "./DocumentReader";
import type { PdfQuad } from "./model";

function compareQuads(left: PdfQuad, right: PdfQuad): number {
  return left.y1 - right.y1 || left.x1 - right.x1 || left.y3 - right.y3 || left.x2 - right.x2 ||
    left.y2 - right.y2 || left.x3 - right.x3 || left.x4 - right.x4 || left.y4 - right.y4;
}

function sameOrderedQuads(a: readonly PdfQuad[], b: readonly PdfQuad[]): boolean {
  for (let i = 0; i < a.length; i++)
    if (compareQuads(a[i], b[i]) !== 0) return false;
  return true;
}

/** A stable lexical key for grouping or ordering marks on the same publication. */
export function anchorKey(anchor: MarkAnchor): string {
  return anchor.kind === "text"
    ? JSON.stringify(["text", anchor.unit, anchor.start, anchor.end])
    : JSON.stringify(["pdf", anchor.page, anchor.quads.map(quad =>
      [quad.x1, quad.y1, quad.x2, quad.y2, quad.x3, quad.y3, quad.x4, quad.y4].join(",")).sort()]);
}

export function sameAnchor(a: MarkAnchor, b: MarkAnchor): boolean {
  if (a.kind === "text") return b.kind === "text" && a.unit === b.unit && a.start === b.start && a.end === b.end;
  if (b.kind !== "pdf" || a.page !== b.page || a.quads.length !== b.quads.length) return false;
  // The normal capture order compares without sorting or allocating.
  return sameOrderedQuads(a.quads, b.quads) || (a.quads.length > 1 &&
    sameOrderedQuads([...a.quads].sort(compareQuads), [...b.quads].sort(compareQuads)));
}
