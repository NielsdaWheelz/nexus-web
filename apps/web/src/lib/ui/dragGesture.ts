import { useLayoutEffect, useRef, type MouseEvent, type PointerEvent } from "react";

/**
 * Physical release ownership outlives the gesture and its mounted origin.
 * Consume only its matching trusted click or auxiliary click.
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
  // next's document root runs react capture handlers before later document listeners.
  window.addEventListener(button === 0 ? "click" : "auxclick", (event) => {
    if (!event.isTrusted || event.detail === 0 || event.button !== button) return;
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
  useLayoutEffect(() => {
    const held = press.current;
    if (held === null || held.phase === "Released" || held.capture.isConnected) return;
    // A removed control loses capture at the document, outside the surface's handlers.
    press.current = null;
    suppressPointerReleaseClick(held.pointerId);
    travel(held.surface, null);
  });
  const tracked = (event: PointerEvent<HTMLElement>) => {
    const current = press.current;
    return current !== null && current.phase !== "Released" && current.pointerId === event.pointerId ? current : null;
  };
  const moved = (event: PointerEvent<HTMLElement>, start: DismissPress) =>
    start.phase === "Moved" || Math.hypot(event.clientX - start.x, event.clientY - start.y) > TAP_SLOP_PX;
  const cancel = (event: PointerEvent<HTMLElement>) => {
    if (tracked(event) === null) return;
    press.current = { phase: "Released" };
    travel(event.currentTarget, null);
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
      const dismissed = event.clientY - start.y >= dismissPx;
      const consume = dismissed || moved(event, start);
      const released = { phase: "Released" } as const;
      press.current = consume ? released : null;
      if (consume) suppressPointerReleaseClick(event.pointerId);
      const surface = event.currentTarget;
      if (dismissed) {
        onDismiss(() => {
          // A later press can have acquired this surface before an animated exit settles.
          if (press.current === released) travel(surface, null);
        });
      } else travel(surface, null);
    },
    onPointerCancel: cancel,
    onLostPointerCapture: cancel,
    onClickCapture(event: MouseEvent<HTMLElement>) {
      if (!(event.target instanceof Node) || !event.currentTarget.contains(event.target) || press.current?.phase !== "Released" || event.detail === 0) return;
      press.current = null;
      event.preventDefault();
      event.stopPropagation();
    },
  };
}
