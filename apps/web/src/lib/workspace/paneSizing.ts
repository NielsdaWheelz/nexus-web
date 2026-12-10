/**
 * The stored width (null uses the reader measure at opening) clamped to
 * [min, max]. Responsive panes can shrink to 320px; a reader's intrinsic width
 * can raise that floor. The route's maximum never falls below it. Clamping is
 * render-only, so an intrinsic layout never overwrites the user's chosen width.
 */
export function primaryWidth(input: {
  readonly storedPx: number | null;
  readonly columnPx: number;
  readonly routeMaxPx: number;
  readonly intrinsicPx: number | null;
}): {
  readonly widthPx: number;
  readonly minWidthPx: number;
  readonly maxWidthPx: number;
} {
  const minWidthPx = Math.max(320, Math.ceil(input.intrinsicPx ?? 0));
  const maxWidthPx = Math.max(input.routeMaxPx, minWidthPx);
  const stored = Math.round(input.storedPx ?? Math.ceil(input.columnPx));
  return {
    widthPx: Math.min(maxWidthPx, Math.max(minWidthPx, stored)),
    minWidthPx,
    maxWidthPx,
  };
}
