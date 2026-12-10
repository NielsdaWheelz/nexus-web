import { COMPANION_MIN_WIDTH_PX, companionWidthPx } from "@/lib/panes/paneSecondaryModel";
import type { WorkspacePane, WorkspaceState } from "@/lib/workspace/model";

export const FLOOR_PX = 320;

/** A measured desk. Null means a phone or a desk not yet measured. */
export interface Desk {
  readonly widthPx: number;
  readonly spinePx: number;
  readonly shortPx: number;
}

export interface Drawn {
  readonly primaryPx: number;
  readonly companionPx: number | null;
}

export type Resize =
  | { readonly kind: "Rule"; readonly leftId: string; readonly rightId: string; readonly leftPx: number }
  | { readonly kind: "Companion"; readonly paneId: string; readonly companionPx: number };

function companionOut(pane: WorkspacePane) {
  return pane.secondary?.visibility === "visible" ? pane.secondary : null;
}

export function need(pane: WorkspacePane, desk: Desk): number {
  return desk.shortPx + (companionOut(pane) ? COMPANION_MIN_WIDTH_PX : 0);
}

export function used(state: WorkspaceState, lastUsed: readonly string[]): readonly string[] {
  const ids = state.panes.map(pane => pane.id);
  const current = state.active_primary_pane_id;
  if (lastUsed.length === 0) {
    const center = ids.indexOf(current);
    return ids.map((id, index) => ({ id, index }))
      .sort((a, b) => Math.abs(a.index - center) - Math.abs(b.index - center) || b.index - a.index)
      .map(({ id }) => id);
  }
  const live = new Set(ids);
  return [...new Set([current, ...lastUsed.filter(id => live.has(id)), ...ids])];
}

/** ShownAt keeps the longest prefix that fits, with a waiver for the current pane. */
export function shown(state: WorkspaceState, lastUsed: readonly string[], desk: Desk | null): readonly string[] {
  const panes = new Map(state.panes.map(pane => [pane.id, pane]));
  const order = used(state, lastUsed);
  if (!desk) return order.filter(id => panes.get(id)?.visibility === "visible");

  let required = panes.size * desk.spinePx;
  let count = 1;
  const candidates: string[] = [];
  for (const id of order) {
    const pane = panes.get(id);
    if (!pane || (id !== state.active_primary_pane_id && pane.visibility !== "visible")) continue;
    candidates.push(id);
    required += need(pane, desk) - desk.spinePx;
    if (required <= desk.widthPx) count = candidates.length;
  }
  return candidates.slice(0, count);
}

export function settle(
  before: WorkspaceState,
  proposal: WorkspaceState,
  lastUsedBefore: readonly string[],
  desk: Desk | null,
): WorkspaceState {
  if (!desk || proposal === before) return proposal;
  const current = proposal.active_primary_pane_id;
  const beforeShown = new Set(shown(before, lastUsedBefore, desk));
  const beforePanes = new Map(before.panes.map(pane => [pane.id, pane]));
  if (beforeShown.has(current) && beforePanes.size === proposal.panes.length && proposal.panes.every(pane => {
    const previous = beforePanes.get(pane.id);
    return previous && previous.visibility === pane.visibility && Boolean(companionOut(previous)) === Boolean(companionOut(pane));
  })) return proposal;

  const eligible = { ...proposal, panes: proposal.panes.map(pane =>
    pane.id !== current && beforePanes.get(pane.id)?.visibility === "visible" && !beforeShown.has(pane.id)
      ? { ...pane, visibility: "minimized" as const }
      : pane,
  ) };
  const keep = new Set(shown(eligible, lastUsedBefore, desk));
  const panes = proposal.panes.map((pane): WorkspacePane => {
    const visibility = keep.has(pane.id) ? "visible" : "minimized";
    return pane.visibility === visibility ? pane : { ...pane, visibility };
  });
  return panes.every((pane, index) => pane === proposal.panes[index]) ? proposal : { ...proposal, panes };
}

export function slots(
  state: WorkspaceState,
  shown: readonly string[],
  desk: Desk,
  columnPx: number,
): ReadonlyMap<string, number> {
  const ids = new Set(shown);
  // Equal remainders break by id so turning or moving a pane leaves its width alone.
  let shares = state.panes.filter(pane => ids.has(pane.id)).map(pane => {
    const companion = companionOut(pane);
    return {
      id: pane.id,
      floor: FLOOR_PX + (companion ? COMPANION_MIN_WIDTH_PX : 0),
      weight: (pane.primary_width_px ?? columnPx) + (companion?.width_px ?? 0),
    };
  }).sort((a, b) => a.id < b.id ? -1 : a.id === b.id ? 0 : 1);
  const widths = new Map<string, number>();
  const width = Math.round(desk.widthPx);
  let left = width - (state.panes.length - shares.length) * Math.round(desk.spinePx);
  if (shares.length === 1) {
    const pane = shares[0]!;
    widths.set(pane.id, Math.min(width, Math.max(pane.floor, left)));
    return widths;
  }

  // Fix panes whose proportional share misses their floor, then divide the balance.
  while (shares.length > 0) {
    const scale = left / shares.reduce((sum, pane) => sum + pane.weight, 0);
    let fixed = 0;
    const free = shares.filter(pane => {
      if (pane.weight * scale >= pane.floor) return true;
      widths.set(pane.id, pane.floor);
      fixed += pane.floor;
      return false;
    });
    if (fixed > 0) {
      left -= fixed;
      shares = free;
      continue;
    }
    const rounded = shares.map(({ id, weight }) => {
      const exact = weight * scale;
      const px = Math.floor(exact);
      return { id, px, remainder: exact - px };
    }).sort((a, b) => b.remainder - a.remainder);
    const extra = left - rounded.reduce((sum, pane) => sum + pane.px, 0);
    rounded.forEach((pane, index) => widths.set(pane.id, pane.px + (index < extra ? 1 : 0)));
    break;
  }
  return widths;
}

export function resized(
  now: ReadonlyMap<string, number>,
  state: WorkspaceState,
  change: Resize,
): ReadonlyMap<string, Drawn> {
  const widths = new Map(now);
  if (change.kind === "Rule" && change.leftId !== change.rightId) {
    const left = state.panes.find(pane => pane.id === change.leftId);
    const right = state.panes.find(pane => pane.id === change.rightId);
    const leftPx = widths.get(change.leftId);
    const rightPx = widths.get(change.rightId);
    if (left && right && leftPx !== undefined && rightPx !== undefined) {
      const total = leftPx + rightPx;
      const leftFloor = FLOOR_PX + (companionOut(left) ? COMPANION_MIN_WIDTH_PX : 0);
      const rightFloor = FLOOR_PX + (companionOut(right) ? COMPANION_MIN_WIDTH_PX : 0);
      const next = Math.max(leftFloor, Math.min(total - rightFloor, Math.round(change.leftPx)));
      widths.set(left.id, next);
      widths.set(right.id, total - next);
    }
  }

  const drawn = new Map<string, Drawn>();
  for (const pane of state.panes) {
    const slot = widths.get(pane.id);
    if (slot === undefined) continue;
    const companion = companionOut(pane);
    const max = slot - FLOOR_PX;
    // A companion in a sheet takes no pixels from its slot.
    const companionPx = !companion || max < COMPANION_MIN_WIDTH_PX ? null
      : Math.min(max, change.kind === "Companion" && change.paneId === pane.id
        ? Math.max(COMPANION_MIN_WIDTH_PX, Math.round(change.companionPx))
        : companionWidthPx(companion.width_px));
    drawn.set(pane.id, { primaryPx: slot - (companionPx ?? 0), companionPx });
  }
  return drawn;
}
