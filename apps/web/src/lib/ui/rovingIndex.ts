import { clamp } from "@/lib/clamp";

export type RovingIndexOrientation = "horizontal" | "vertical";
const arrows = { horizontal: ["ArrowLeft", "ArrowRight"], vertical: ["ArrowUp", "ArrowDown"] } as const;

export function nextRovingIndexForKey({
  key,
  currentIndex,
  itemCount,
  orientation,
  wrap = false,
  homeEnd = true,
  pageSize = 0,
}: {
  key: string;
  currentIndex: number;
  itemCount: number;
  orientation: RovingIndexOrientation;
  wrap?: boolean;
  homeEnd?: boolean;
  pageSize?: number;
}): number | null {
  if (itemCount <= 0) return null;
  const [previous, next] = arrows[orientation];
  const last = itemCount - 1;
  if (key === previous || key === next) {
    const index = key === previous ? Math.max(0, currentIndex) - 1 : currentIndex + 1;
    return wrap ? (index + itemCount) % itemCount : clamp(index, 0, last);
  }
  if (homeEnd && key === "Home") return 0;
  if (homeEnd && key === "End") return last;
  if (pageSize > 0 && key === "PageUp") return clamp(currentIndex - pageSize, 0, last);
  if (pageSize > 0 && key === "PageDown") return clamp(currentIndex + pageSize, 0, last);
  return null;
}

/** Find a matching row from the supplied position, wrapping once. Some rows have no name. */
export function nextRovingMatch<T>(
  rows: readonly T[], from: number, prefix: string, name: (row: T) => string | null | undefined,
): number {
  const word = prefix.toLocaleLowerCase();
  for (let offset = 0; offset < rows.length; offset++) {
    const index = (from + offset) % rows.length;
    if (name(rows[index]!)?.toLocaleLowerCase().startsWith(word)) return index;
  }
  return -1;
}

export const isComposingKey = (event: Pick<KeyboardEvent, "isComposing" | "keyCode">) =>
  event.isComposing || event.keyCode === 229;

/** Shift can change the typed letter while leaving navigation available. */
export const hasMenuChord = (event: Pick<KeyboardEvent, "altKey" | "ctrlKey" | "metaKey">) =>
  event.altKey || event.ctrlKey || event.metaKey;

export const isActivationKey = (key: string) => key === "Enter" || key === " ";
