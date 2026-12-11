"use client";

import { useContext, useRef, type ButtonHTMLAttributes, type HTMLAttributes } from "react";
import { useActionRuntime } from "@/lib/actions/ResourceActionsProvider";
import { useIndexRowWindow } from "@/lib/collections/indexRowWindow";
import type { Point } from "@/lib/menus/machine";
import type { Subject, MenuOrigin } from "@/lib/menus/subject";
import type { Menu } from "@/lib/menus/verbs";
import { haptic } from "@/lib/native/client";
import { isPointerClick } from "@/lib/ui/dragGesture";
import { useIsMobileViewport } from "@/lib/ui/useIsMobileViewport";
import { MenuContext, type Source, type Start } from "./MenuHost";

type Options = Readonly<{
  touch?: "Hold" | "Drag" | "Select";
  dragContact?: (event: globalThis.PointerEvent) => boolean;
  returnFocus?: MenuOrigin["returnFocus"];
}>;

export function useThingMenu(build: () => Subject | Menu | null, { touch = "Hold", dragContact, returnFocus }: Options = {}) {
  const router = useContext(MenuContext);
  const { run } = useActionRuntime();
  const sheet = useIsMobileViewport();
  const rowWindow = useIndexRowWindow();
  const latest = useRef(build);
  if (!router) throw new Error("useThingMenu requires MenuHost");
  latest.current = build;
  const start = (opener: HTMLElement, event: Start, position: Source["position"], at?: Point) => {
    const focus = position === "Control" ? opener
      : opener.contains(document.activeElement) ? document.activeElement as HTMLElement
      : opener.querySelector<HTMLElement>("[data-row-focusable]") ?? opener;
    const rect = at
      ? new DOMRect(at.x - 3, at.y - 12, 6, 24)
      : opener.getBoundingClientRect();
    router.begin({ opener, build: () => latest.current(), run, rect, position,
      retain() { rowWindow?.interact(); return rowWindow?.pin(); },
      returnFocus: () => focus.isConnected && focus.tabIndex >= 0
        ? { element: focus, preventScroll: true } : returnFocus?.() ?? null }, event);
  };
  const thing: HTMLAttributes<HTMLElement> = {
    onContextMenu(event) {
      if (event.defaultPrevented) return;
      event.stopPropagation();
      const native = event.nativeEvent;
      const contact = router.contact(native);
      if (contact?.pointerType === "touch") {
        if (touch !== "Select") event.preventDefault();
        return;
      }
      event.preventDefault();
      const point = { x: event.clientX, y: event.clientY };
      start(event.currentTarget, contact
        ? { kind: "Open", by: "Mouse", pointer: contact.pointerId, button: contact.button, point, now: event.timeStamp }
        : { kind: "Open", by: "Tap" }, "Point", point);
    },
    onKeyDown(event) {
      if (event.defaultPrevented || event.nativeEvent.isComposing || event.repeat
          || !(event.key === "ContextMenu" || event.shiftKey && event.key === "F10")) return;
      event.preventDefault();
      event.stopPropagation();
      start(event.currentTarget, { kind: "Open", by: "Key" }, "Thing");
    },
    onPointerDown(event) {
      if (event.pointerType !== "touch") return;
      event.stopPropagation();
      if (event.defaultPrevented) return;
      const target = event.target;
      if (touch === "Select" || target instanceof Element && target.closest("[data-row-actions-control]")) return;
      router.hold(gesture => {
        if (gesture.contact) start(gesture.contact.element, { kind: "Open", by: "Tap" }, "Point", gesture.contact);
      }, {
        releaseInPlace: touch === "Drag" || dragContact?.(event.nativeEvent),
        track(element, phase) {
          switch (phase) {
            case "Waiting": element.dataset.menuPressing = ""; break;
            case "Held": haptic("Tick"); break;
            case "Ended": delete element.dataset.menuPressing; break;
          }
        },
      }).onPointerDown(event);
    },
  };
  const tap = router.tap(opener => start(opener, { kind: "Open", by: "Tap" }, "Control"));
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
      if (!isPointerClick(event.nativeEvent)) start(event.currentTarget, { kind: "Open", by: "Key" }, "Control");
    },
  };
  return { thing, more };
}
