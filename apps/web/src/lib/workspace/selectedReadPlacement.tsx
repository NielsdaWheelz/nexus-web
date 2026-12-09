"use client";
import {createContext, useCallback, useLayoutEffect, useRef, type ReactNode} from "react";
import {createPortal} from "react-dom";
import type {OpenReadLink} from "@/components/resources/ResourceReference";
import type {NoteView} from "@/lib/authored/noteView";

type Page = Exclude<NoteView, {kind:"changed"}>;

/** One admitted entry owns this node until retirement. The first eligible pane
 * claims its visit. Later visits to the same URL get their own read. */
export function createSelectedReadPlacement(entry: object) {
  const target = document.createElement("div");
  let owner: string | null = null;
  let page: Page | null = null;
  let frozen = false;
  let waiting: string | null = null;
  let follow: OpenReadLink | null = null;
  const listeners = new Set<() => void>();
  const matches = (candidate: object | null, visit: string) => entry === candidate && (owner === null || owner === visit);

  return {
    entry, target, matches,
    open(...args: Parameters<OpenReadLink>) {
      if (follow === null) return false;
      follow(...args);
      return true;
    },
    getSnapshot: () => page,
    getWaiting: () => waiting,
    setWaiting(next: string | null) {
      if (next === waiting) return;
      waiting = next;
      for (const listener of listeners) listener();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    show(next: Page | null) {
      if (frozen) return false;
      if (next !== page) {
        page = next;
        for (const listener of listeners) listener();
      }
      return true;
    },
    // The pane supplies the cursor read atomically with the candidate local
    // view. A continuation completing after this comparison cannot move the floor.
    freezeIfCovered(appliedCursor: string) {
      if (page && BigInt(appliedCursor) < BigInt(page.head_cursor)) return false;
      frozen = true;
      return true;
    },
    home(slot: HTMLDivElement | null) {
      if (!slot || owner !== null) return;
      slot.append(target);
      return () => { if (target.parentElement === slot) target.remove(); };
    },
    place(candidate: object | null, visit: string, slot: HTMLDivElement | null, activate: OpenReadLink) {
      if (!slot || !matches(candidate,visit)) return;
      owner = visit;
      follow = activate;
      moveRead(target,slot);
      return () => {
        if (target.parentElement === slot) { follow = null; target.remove(); }
      };
    },
  };
}

function moveRead(target: HTMLDivElement, slot: HTMLDivElement) {
  if (target.parentElement === slot) return;
  if (!target.isConnected) { slot.append(target); return; }
  const scroller = (node: Element) => node.closest("[data-pane-content]") ?? document.scrollingElement;
  const prior = scroller(target), top = prior?.scrollTop, left = prior?.scrollLeft;
  const active = document.activeElement;
  const focus = active instanceof HTMLElement && target.contains(active) ? active : null;
  const selection = window.getSelection();
  const anchor = selection?.anchorNode, end = selection?.focusNode;
  const offsets = anchor && end && target.contains(anchor) && target.contains(end)
    ? [selection.anchorOffset,selection.focusOffset] : null;
  if (slot.isConnected && typeof slot.moveBefore === "function") slot.moveBefore(target,null);
  else slot.append(target);
  if (focus && document.activeElement !== focus) focus.focus({preventScroll:true});
  if (offsets && anchor && end && selection && (selection.anchorNode !== anchor || selection.focusNode !== end
    || selection.anchorOffset !== offsets[0] || selection.focusOffset !== offsets[1])) {
    selection.setBaseAndExtent(anchor,offsets[0],end,offsets[1]);
  }
  const next = scroller(slot);
  if (next && top !== undefined && left !== undefined) {
    next.scrollTop = top;
    next.scrollLeft = left;
  }
}

export type SelectedReadPlacement = ReturnType<typeof createSelectedReadPlacement>;
export const SelectedReadPlacementContext = createContext<SelectedReadPlacement | null>(null);

export function SelectedReadHome({placement, children, className}: {placement: SelectedReadPlacement; children: ReactNode; className?: string}) {
  return <><div data-pane-content className={className} ref={placement.home}/>{createPortal(children,placement.target)}</>;
}

export function SelectedReadSlot({placement, entry, visit, open, waiting = null}: {
  placement: SelectedReadPlacement; entry: object | null; visit: string; open?: OpenReadLink; waiting?: string | null;
}) {
  const action = useRef(open);
  useLayoutEffect(() => { if (placement.matches(entry,visit)) placement.setWaiting(waiting); }, [placement,entry,visit,waiting]);
  useLayoutEffect(() => { action.current = open; }, [open]);
  const ref = useCallback((slot: HTMLDivElement | null) => placement.place(entry,visit,slot,(...args) => action.current?.(...args)),[placement,entry,visit]);
  return <div ref={ref}/>;
}
