import { useLayoutEffect, useRef, type PointerEvent } from "react";

/** A WebView can report a real touch click with detail zero. */
export function isPointerClick(event: MouseEvent): boolean {
  return event.detail !== 0 || (event instanceof globalThis.PointerEvent && event.pointerType !== "");
}

/**
 * Physical release ownership outlives the gesture and its mounted origin.
 * A compatibility mousedown from this release must also leave focus where
 * the choice put it. A fresh physical contact clears the claim first.
 */
export function suppressPointerReleaseClick(pointerId: number, button = 0): void {
  const controller = new AbortController();
  const options = { capture: true, signal: controller.signal };
  const clear = () => controller.abort();
  document.addEventListener("pointercancel", (event) => {
    if (event.pointerId === pointerId) clear();
  }, options);
  document.addEventListener("pointerdown", (event) => {
    if (event.isPrimary && (event.button === 0 || event.button === button)) clear();
  }, options);
  window.addEventListener("mousedown", (event) => {
    if (event.isTrusted && event.button === button) event.preventDefault();
  }, options);
  // next's document root runs react capture handlers before later document listeners.
  window.addEventListener(button === 0 ? "click" : "auxclick", (event) => {
    if (!event.isTrusted || !isPointerClick(event) || event.button !== button) return;
    if (event instanceof PointerEvent && event.pointerId !== pointerId) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    clear();
  }, options);
  window.addEventListener("blur", clear, { signal: controller.signal });
}

/** Synchronously cancels the owning scrollport's pending pull gesture. */
export const TOUCH_DRAG_CLAIMED = "nexus:touch-drag-claimed";

const TAP_SLOP_PX = 8;
type DismissPress = { pointerId: number; x: number; y: number; capture: HTMLElement; surface: HTMLElement; phase: "Tracking" | "Moved" };

export function useDismissDrag({ dismissPx, admit, travel, onDismiss }: {
  dismissPx: number;
  admit(event: PointerEvent<HTMLElement>): HTMLElement | null;
  travel(surface: HTMLElement, offset: number | null): void;
  onDismiss(release: () => void): void;
}) {
  const press = useRef<DismissPress | { phase: "Released" } | null>(null);
  const retire = (held: DismissPress) => {
    press.current = null;
    suppressPointerReleaseClick(held.pointerId);
    travel(held.surface, null);
  };
  useLayoutEffect(() => {
    const held = press.current;
    if (held === null || held.phase === "Released" || held.capture.isConnected) return;
    // A removed control loses capture at the document, outside the surface's handlers.
    retire(held);
  });
  const tracked = (event: PointerEvent<HTMLElement>) => {
    const current = press.current;
    return current !== null && current.phase !== "Released" && current.pointerId === event.pointerId ? current : null;
  };
  const moved = (event: PointerEvent<HTMLElement>, start: DismissPress) =>
    start.phase === "Moved" || Math.hypot(event.clientX - start.x, event.clientY - start.y) > TAP_SLOP_PX;
  const cancel = (event: PointerEvent<HTMLElement>) => {
    const held = tracked(event);
    if (held !== null) retire(held);
  };
  return {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      if (!event.isPrimary || event.button !== 0) return;
      if (!(event.target instanceof Node) || !event.currentTarget.contains(event.target)) return;
      const previous = press.current;
      if (previous !== null && previous.phase !== "Released" && previous.capture.hasPointerCapture(previous.pointerId)) return;
      if (previous !== null) travel(event.currentTarget, null);
      press.current = null;
      const capture = admit(event);
      if (capture === null) return;
      capture.setPointerCapture(event.pointerId);
      press.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, capture, surface: event.currentTarget, phase: "Tracking" };
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      const start = tracked(event);
      if (start === null || !moved(event, start)) return;
      start.phase = "Moved";
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) travel(event.currentTarget, Math.max(0, event.clientY - start.y));
    },
    onPointerUp(event: PointerEvent<HTMLElement>) {
      const start = tracked(event);
      if (start === null) return;
      if (event.clientY - start.y < dismissPx) {
        if (moved(event, start)) retire(start);
        else press.current = null;
        return;
      }
      const released = { phase: "Released" } as const;
      press.current = released;
      suppressPointerReleaseClick(start.pointerId);
      onDismiss(() => {
        if (press.current === released) {
          press.current = null;
          travel(start.surface, null);
        }
      });
    },
    onPointerCancel: cancel,
    onLostPointerCapture: cancel,
  };
}
