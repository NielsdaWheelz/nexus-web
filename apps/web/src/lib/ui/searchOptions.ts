"use client";

// Controlled suggestion bindings. Admission and active identity belong to the
// feature; this module owns no query, request, selection or mutation lifetime.
import { useLayoutEffect, useMemo, useRef, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent, type PointerEvent, type RefObject } from "react";
import { discoveryViewport, nearDiscoveryTail } from "@/lib/search/discoveryBoundary";
import { paneVisibleBand } from "@/lib/panes/paneScroll";
import { revealCollectionItem } from "./collection";

export type SearchOption = {
  readonly key: string;
  readonly disabledReason: string | null;
};
export type SearchActive = { readonly context: string; readonly key: string | null } | null;

type SearchKeyEvent = Pick<KeyboardEvent,
  "key" | "altKey" | "ctrlKey" | "metaKey" | "shiftKey" | "repeat" |
  "isComposing" | "keyCode" | "defaultPrevented" | "preventDefault">;
type SearchActivationEvent = SearchKeyEvent | MouseEvent<HTMLElement>;

function searchOptionId(listId: string, key: string): string {
  return `${listId}-option-${encodeURIComponent(key)}`;
}

export function reconcileSearchActive({ context, admitted, options, initialKey, active }: {
  readonly context: string;
  readonly admitted: boolean;
  readonly options: readonly SearchOption[];
  readonly initialKey: string | null;
  readonly active: SearchActive;
}): SearchActive {
  const current = active?.context === context ? active : null;
  if (!admitted) return current;
  if (current) {
    return current.key === null || options.some(option => option.key === current.key)
      ? current : { context, key: null };
  }
  return initialKey !== null && options.some(option => option.key === initialKey && option.disabledReason === null)
    ? { context, key: initialKey } : null;
}

export function useSearchOptions<T extends HTMLElement = HTMLDivElement>({
  listId, label, open, options, activeKey, onActiveChange, onActivate, onForward, viewport, readerPort, onKeyboardInspect, allowShiftEnter = false,
}: {
  readonly listId: string;
  readonly label: string;
  readonly open: boolean;
  readonly options: readonly SearchOption[];
  readonly activeKey: string | null;
  readonly onActiveChange: (key: string | null) => void;
  readonly onActivate: (key: string, event: SearchActivationEvent) => void;
  readonly allowShiftEnter?: boolean;
  readonly onForward?: () => void;
  readonly viewport?: RefObject<T | null>;
  /** A docked reader keeps its own position until the user navigates the options. */
  readonly readerPort?: HTMLElement | null;
  readonly onKeyboardInspect?: () => void;
}) {
  const ownViewport = useRef<T | null>(null);
  const listRef = viewport ?? ownViewport;
  const latest = useRef({ open, options, onActiveChange, onActivate });
  latest.current = { open, options, onActiveChange, onActivate };
  const press = useRef<{
    readonly key: string; readonly pointerId: number;
    readonly x: number; readonly y: number; moved: boolean;
  } | null>(null);
  const byKey = useMemo(() => new Map(options.map(option => [option.key, option])), [options]);
  const active = open && activeKey !== null ? byKey.get(activeKey) ?? null : null;
  const activeItemKey = active?.key ?? null;
  const activeIndex = active === null ? null : options.findIndex(option => option.key === active.key);
  useLayoutEffect(() => {
    const list = listRef.current;
    const item = activeItemKey === null ? null : document.getElementById(searchOptionId(listId, activeItemKey));
    if (readerPort === undefined && list && item) revealCollectionItem(list, item);
  }, [listId, open, activeItemKey, listRef, readerPort]);
  const activate = (key: string, event: SearchActivationEvent) => {
    const current = latest.current;
    const option = current.open ? current.options.find(option => option.key === key) : null;
    if (!option) return;
    current.onActiveChange(key);
    if (option.disabledReason === null) current.onActivate(key, event);
  };
  const inputProps = useMemo(() => ({
    role: "combobox", "aria-autocomplete": "list", "aria-expanded": open,
    "aria-controls": open ? listId : undefined,
    "aria-activedescendant": activeItemKey === null ? undefined : searchOptionId(listId, activeItemKey),
  }) as const, [open, listId, activeItemKey]);
  return {
    listRef,
    listProps: { id: listId, role: "listbox", "aria-label": label, "data-collection-viewport": "" } as const,
    inputProps,
    handleKey(event: SearchKeyEvent, composing: boolean): boolean {
      if (!open || event.defaultPrevented || composing || event.isComposing || event.keyCode === 229 ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey && !(allowShiftEnter && event.key === "Enter")) return false;
      if (event.key === "Enter") {
        if (!event.repeat && active?.disabledReason === null) onActivate(active.key, event);
        return true;
      }
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return false;
      const next = activeIndex === null
        ? event.key === "ArrowDown" ? 0 : options.length - 1
        : Math.max(0, Math.min(options.length - 1, activeIndex + (event.key === "ArrowDown" ? 1 : -1)));
      const key = options[next]?.key ?? null;
      const list = listRef.current;
      const nearTail = () => readerPort ? nearDiscoveryTail(readerPort, list, paneVisibleBand(readerPort))
        : list && nearDiscoveryTail(discoveryViewport(list));
      if (onForward && event.key === "ArrowDown" && (next >= options.length - 1 || nearTail())) onForward();
      if (key !== null) onKeyboardInspect?.();
      onActiveChange(key);
      if (key !== null && (readerPort || key === activeItemKey)) {
        const item = document.getElementById(searchOptionId(listId, key));
        if (readerPort && item) revealCollectionItem(readerPort, item, paneVisibleBand(readerPort));
        else if (list && item) revealCollectionItem(list, item);
      }
      return true;
    },
    optionProps(key: string) {
      const option = byKey.get(key);
      if (!option) throw new Error("search option is not in the current collection");
      return {
        id: searchOptionId(listId, key), role: "option", "aria-selected": active?.key === key,
        "aria-disabled": option.disabledReason !== null || undefined,
        "data-active": active?.key === key || undefined,
        onKeyDown(event: ReactKeyboardEvent<HTMLElement>) {
          if (!allowShiftEnter || event.key !== "Enter" || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
              event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
          if (event.repeat) event.preventDefault();
          else if (event.shiftKey) activate(key, event.nativeEvent);
        },
        onPointerMove(event: PointerEvent<HTMLElement>) {
          const start = press.current;
          if (start?.pointerId === event.pointerId && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8) start.moved = true;
          if (event.pointerType === "touch" || event.buttons !== 0 ||
            (event.movementX === 0 && event.movementY === 0)) return;
          if (latest.current.open && latest.current.options.some(option => option.key === key)) latest.current.onActiveChange(key);
        },
        onPointerDown(event: PointerEvent<HTMLElement>) {
          if (!event.isPrimary || event.button !== 0) return;
          press.current = { key, pointerId: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
        },
        onMouseDown(event: MouseEvent<HTMLElement>) {
          // Preserve input focus on mousedown, including touch's compatibility
          // event. Firefox extension pages ignore pointerdown cancellation;
          // leaving pointerdown alone also preserves native touch scrolling.
          const start = press.current;
          if (event.button === 0 && start?.key === key) event.preventDefault();
        },
        onPointerCancel() { press.current = null; },
        onClick(event: MouseEvent<HTMLElement>) {
          const start = press.current;
          press.current = null;
          if (event.button !== 0) return;
          if (event.detail !== 0 && (!start || start.key !== key || start.moved)) {
            event.preventDefault();
            return;
          }
          activate(key, event);
        },
      } as const;
    },
  };
}
