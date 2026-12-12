"use client";

import type { HTMLAttributes, ReactNode } from "react";
import type { WorkIndexItem } from "@nexus/authored/types";
import { useThingMenu } from "@/components/menus/useThingMenu";
import { useAuthoredThing } from "@/lib/menus/useAuthoredThing";
import type { OutlineHistory } from "@/lib/notes/structure";
import { usePaneRuntime } from "@/lib/panes/paneRuntime";
import { directLinkSource } from "@/lib/resourceGraph/links";
import { isEditableTarget, isInteractiveTarget } from "@/lib/ui/eventTarget";

function rowTarget(target: EventTarget, row: HTMLElement) {
  if (isEditableTarget(target)) return false;
  const primary = target instanceof Element ? target.closest("[data-row-focusable]") : null;
  return !isInteractiveTarget(target, primary && row.contains(primary) ? primary : row);
}

/** One subject for the work row and its independently activated sign. */
export function WorkRowMenu({ resource, history, href, recover, children }: {
  resource: WorkIndexItem | null;
  history: OutlineHistory;
  href?: string;
  recover(): HTMLElement | null;
  children(row: HTMLAttributes<HTMLElement>, sign: HTMLAttributes<HTMLElement>): ReactNode;
}) {
  const pane = usePaneRuntime();
  const authored = useAuthoredThing(resource, history);
  const { thing, more } = useThingMenu(() => {
    if (resource === null) return null;
    const title = (resource.label ?? "note") || "empty note";
    return {
      head: { title }, thing: authored.thing(), here: [], revalidate: authored.revalidate,
      open: pane && href ? { originPaneId: pane.paneId, target: { href, labelHint: title } } : null,
      link: directLinkSource(resource.ref, title),
    };
  }, { returnFocus: recover });
  return children(resource === null ? {} : {
    onPointerDown(event) {
      if (rowTarget(event.target, event.currentTarget)) thing.onPointerDown?.(event);
    },
    onContextMenu(event) {
      if (rowTarget(event.target, event.currentTarget)) thing.onContextMenu?.(event);
    },
    onKeyDown(event) {
      if (rowTarget(event.target, event.currentTarget) || event.target instanceof HTMLElement && event.target.isContentEditable)
        thing.onKeyDown?.(event);
    },
  }, { ...thing, "aria-haspopup": more["aria-haspopup"] });
}
