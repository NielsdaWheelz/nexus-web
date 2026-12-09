export type CompositionMark = {start: number; end: number | null};

/** Chromium can deliver a native mark's completion before its earlier-stamped Enter. */
export function isCompletedMarkEnter(mark: CompositionMark | null, event: KeyboardEvent): boolean {
  return mark?.end != null && event.key === "Enter" && event.isTrusted &&
    mark.start <= event.timeStamp && event.timeStamp <= mark.end;
}
