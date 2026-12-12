"use client";

import { useContext, useRef, type ButtonHTMLAttributes, type HTMLAttributes } from "react";
import { useActionRuntime } from "@/lib/actions/ResourceActionsProvider";
import { useIndexRowWindow } from "@/lib/collections/indexRowWindow";
import type { Point } from "@/lib/menus/machine";
import type { Subject, MenuOrigin } from "@/lib/menus/subject";
import type { Menu } from "@/lib/menus/verbs";
import { haptic } from "@/lib/native/client";
import { canRestoreFocus } from "@/lib/ui/overlay";
import { useIsMobileViewport } from "@/lib/ui/useIsMobileViewport";
import { isMenuKey } from "@/lib/ui/usePress";
import { MenuContext, type Source, type Start } from "./MenuHost";

type Options = Readonly<{
  touch?: "Hold" | "Select";
  dragContact?: (event: globalThis.PointerEvent) => boolean;
  retain?: () => () => void;
  returnFocus?: MenuOrigin["returnFocus"];
}>;
const pointAnchor = ({ x, y }: Point) => new DOMRect(x - 3, y - 12, 6, 24);
const keepsSelection = (target: EventTarget) => target instanceof Element && target.closest("[data-menu-select]") !== null;

export function useThingMenu(build: (opener: HTMLElement) => Subject | Menu | null, { touch = "Hold", dragContact, retain, returnFocus }: Options = {}) {
  const router = useContext(MenuContext);
  const { run } = useActionRuntime();
  const sheet = useIsMobileViewport();
  const rowWindow = useIndexRowWindow();
  const latest = useRef(build);
  if (!router) throw new Error("useThingMenu requires MenuHost");
  latest.current = build;
  const start = (opener: HTMLElement, event: Start, position: Source["position"], rect = opener.getBoundingClientRect()) => {
    if (position === "Control" && opener.getAttribute("aria-disabled") === "true") return;
    const active = document.activeElement;
    const focus = position === "Control" ? opener
      : active instanceof HTMLElement && opener.contains(active) ? active
      : opener.querySelector<HTMLElement>("[data-row-focusable]") ?? opener;
    router.begin({ opener, build: () => latest.current(opener), run, rect, position,
      retain: retain ?? (() => { rowWindow?.interact(); return rowWindow?.pin(); }),
      returnFocus: () => (focus === active || focus.tabIndex >= 0) && canRestoreFocus(focus)
        ? { element: focus, preventScroll: true } : returnFocus?.() ?? null }, event);
  };
  const openByKey = (opener: HTMLElement) => start(opener, { kind: "Open", by: "Key" }, "Thing");
  const thing: HTMLAttributes<HTMLElement> = {
    onContextMenu(event) {
      if (event.defaultPrevented) return;
      event.stopPropagation();
      const contact = router.contact(event.nativeEvent);
      if (contact?.pointerType === "touch") {
        if (touch !== "Select" && !keepsSelection(event.target)) event.preventDefault();
        return;
      }
      event.preventDefault();
      const point = { x: event.clientX, y: event.clientY };
      start(event.currentTarget, contact
        ? { kind: "Open", by: "Mouse", pointer: contact.pointerId, button: contact.button, point, now: event.timeStamp }
        : { kind: "Open", by: "Tap" }, "Point", pointAnchor(point));
    },
    onKeyDown(event) {
      if (event.defaultPrevented || event.nativeEvent.isComposing || event.repeat || !isMenuKey(event)) return;
      event.preventDefault();
      event.stopPropagation();
      openByKey(event.currentTarget);
    },
    onPointerDown(event) {
      if (event.pointerType !== "touch") return;
      event.stopPropagation();
      const target = event.target;
      if (event.defaultPrevented || touch === "Select" || keepsSelection(target)
          || target instanceof Element && target.closest("[data-row-actions-control]")) return;
      router.hold(gesture => {
        if (gesture.contact) start(gesture.contact.element, { kind: "Open", by: "Tap" }, "Point", pointAnchor(gesture.contact));
      }, {
        releaseInPlace: dragContact?.(event.nativeEvent),
        track(element, phase) {
          if (phase === "Held") haptic("Tick");
          else element.toggleAttribute("data-menu-pressing", phase === "Waiting");
        },
      }).onPointerDown(event);
    },
  };
  const tap = router.tap((opener, by) => start(opener, { kind: "Open", by }, "Control"));
  const more: ButtonHTMLAttributes<HTMLButtonElement> = {
    "aria-haspopup": sheet ? "dialog" : "menu",
    "aria-expanded": false,
    onKeyDown: tap.onKeyDown,
    onContextMenu: tap.onContextMenu,
    onPointerDown(event) {
      if (!event.isPrimary || event.button !== 0) return;
      event.stopPropagation();
      if (event.pointerType !== "mouse") {
        tap.onPointerDown(event);
        return;
      }
      event.preventDefault();
      start(event.currentTarget, { kind: "Open", by: "Mouse", pointer: event.pointerId, button: 0,
        point: { x: event.clientX, y: event.clientY }, now: event.timeStamp }, "Control");
    },
    onClick(event) {
      event.stopPropagation();
      tap.onClick(event);
    },
  };
  return { thing, more, openByKey, releaseHold(opener: HTMLElement, point: Point) {
    start(opener, { kind: "Open", by: "Tap" }, "Point", pointAnchor(point));
  } };
}
