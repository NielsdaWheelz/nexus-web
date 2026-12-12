import type { MouseEvent as ReactMouseEvent } from "react";

/** A gesture changes placement, never the destination or the underlying write. */
export type OpenIntent = "default" | "new_pane";

export type TargetLinkMouseEvent = Pick<
  ReactMouseEvent,
  | "altKey"
  | "button"
  | "ctrlKey"
  | "defaultPrevented"
  | "metaKey"
  | "preventDefault"
  | "shiftKey"
>;

/** React and native keyboard events share this boundary. */
export type TargetLinkKeyEvent = Pick<
  KeyboardEvent,
  | "altKey"
  | "ctrlKey"
  | "defaultPrevented"
  | "key"
  | "metaKey"
  | "preventDefault"
  | "repeat"
  | "shiftKey"
> & {
  readonly isComposing?: boolean;
  readonly keyCode?: number;
  readonly nativeEvent?: { readonly isComposing: boolean };
};

export type TargetActivationEvent = TargetLinkMouseEvent | TargetLinkKeyEvent;
export type TargetActivation =
  | { readonly kind: "Open"; readonly intent: OpenIntent }
  | { readonly kind: "Consume" }
  | { readonly kind: "Unowned" };

export function selectionIntersects(element: Element): boolean {
  const selection = element.ownerDocument.getSelection();
  return selection?.isCollapsed === false && selection.containsNode(element, true);
}

/** A pointer's plain click can end its link's selection. */
export function suppressSelectionActivation(event: TargetActivationEvent, anchor?: Element): boolean {
  const intent = workspaceTargetActivationIntent(event);
  const nativeEvent = "nativeEvent" in event ? event.nativeEvent : event;
  const target = "target" in event && event.target instanceof Element ? event.target : null;
  const link = anchor ?? target?.closest("a[href]");
  if (intent.kind !== "Open" || intent.intent !== "default" || !(nativeEvent instanceof PointerEvent) ||
    nativeEvent.pointerType === "" || !link || !selectionIntersects(link)) return false;
  event.preventDefault();
  return true;
}

/** Plain Enter keeps its native click; shifted Enter is handled before that click. */
export function workspaceTargetActivationIntent(
  event: TargetActivationEvent,
  enter: "native" | "activate" = "native",
): TargetActivation {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey)
    return { kind: "Unowned" };
  if ("key" in event) {
    if (event.key !== "Enter") return { kind: "Unowned" };
    if (event.repeat || event.isComposing || event.nativeEvent?.isComposing || event.keyCode === 229)
      return { kind: "Consume" };
    return event.shiftKey ? { kind: "Open", intent: "new_pane" }
      : enter === "activate" ? { kind: "Open", intent: "default" } : { kind: "Unowned" };
  }
  if (event.button !== 0) return { kind: "Unowned" };
  return { kind: "Open", intent: event.shiftKey ? "new_pane" : "default" };
}
