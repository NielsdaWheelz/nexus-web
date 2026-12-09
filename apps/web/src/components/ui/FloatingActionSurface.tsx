"use client";

import {
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { cx } from "@/lib/ui/cx";
import { useMobileViewport } from "@/lib/mobileShell/viewport";
import { focusableElements, useOverlay, useOverlayContainer } from "@/lib/ui/overlay";
import { useAnchoredPosition, type AnchorState, type MeasuredAnchor } from "@/lib/ui/useAnchoredPosition";
import styles from "./FloatingActionSurface.module.css";

/**
 * A non-modal reader group follows its anchor through scrolling and reflow.
 * Escape, Back inside a modal, and a press outside its anchor and surface dismiss it.
 */
export default function FloatingActionSurface({
  id,
  disclosure = false,
  placement,
  anchor,
  strategy = "anchor",
  subscribeAnchor,
  align = "center",
  flip = false,
  containsPoint,
  persistent,
  label,
  className,
  onDismiss,
  children,
}: {
  readonly id?: string;
  /** An explicitly opened details surface, in the anchor's logical tab order. */
  readonly disclosure?: boolean;
  readonly placement?: "above" | "below";
  readonly anchor: HTMLElement | MeasuredAnchor | null;
  /** "text-selection": above the first selected line, with a caret. */
  readonly strategy?: "anchor" | "text-selection";
  readonly subscribeAnchor?: (listener: () => void) => () => void;
  readonly align?: "start" | "center" | "end";
  /** Below the anchor, or above it when below does not fit. */
  readonly flip?: boolean;
  /** Treat a pointer press on a logical part of the surface as inside. */
  readonly containsPoint?: (event: PointerEvent) => boolean;
  /** Remains open through workspace navigation and owns keys while eligible. */
  readonly persistent?: () => boolean;
  readonly label: string;
  readonly className?: string;
  /** Back inside a modal reports "escape". */
  readonly onDismiss: (reason: "outside-click" | "escape") => void;
  /** Focusable children can wait for the first visible placement. */
  readonly children: ReactNode | ((placed: boolean, anchorState: AnchorState) => ReactNode);
}) {
  const shown = anchor !== null;
  const mobileViewport = useMobileViewport();
  const position = useAnchoredPosition<HTMLDivElement>(anchor, {
    enabled: shown,
    align,
    placement,
    keepAnchorVisible: disclosure,
    gap: 8,
    flip,
    textSelection: strategy === "text-selection",
    subscribeContentClearance: mobileViewport.subscribeContentBottomClearance,
    subscribeAnchor,
  });
  const container = useOverlayContainer();
  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;
  const focused = useRef(false);
  useOverlay(shown, {
    kind: "transient",
    containsPoint,
    ...(persistent ? { dismissOnOutside: false, workspaceNavigation: "allow", eligible: persistent } as const : {}),
    returnFocus: disclosure,
    returnFocusTo: () => anchor instanceof HTMLElement ? { element: anchor, preventScroll: true } : null,
    tabContinuation: disclosure ? () => position.ref.current : undefined,
    onDismiss: (reason) =>
      dismiss.current(reason === "outside" || reason === "tab" ? "outside-click" : "escape"),
    inside: () => [
      position.ref.current,
      anchor instanceof HTMLElement ? anchor : null,
    ],
  });

  useLayoutEffect(() => {
    if (!shown) {
      focused.current = false;
      return;
    }
    const surface = position.ref.current;
    if (!disclosure || !position.placed || !surface || focused.current) return;
    focused.current = true;
    (focusableElements(surface)[0] ?? surface).focus({ preventScroll: true });
  }, [shown, disclosure, position.placed, position.ref]);

  // Children shrink to the clamped box, net of the surface's padding and border.
  const { maxWidth } = position.style;
  const maxHeight = position.style["--anchored-max-height"];
  useLayoutEffect(() => {
    const surface = position.ref.current;
    if (!surface || typeof maxWidth !== "number") return;
    if (typeof maxHeight !== "string") return;
    const computed = getComputedStyle(surface);
    const px = (value: string) => Number.parseFloat(value) || 0;
    const inline =
      px(computed.paddingLeft) +
      px(computed.paddingRight) +
      px(computed.borderLeftWidth) +
      px(computed.borderRightWidth);
    const block =
      px(computed.paddingTop) +
      px(computed.paddingBottom) +
      px(computed.borderTopWidth) +
      px(computed.borderBottomWidth);
    surface.style.setProperty(
      "--floating-action-content-max-width",
      `${Math.max(0, maxWidth - inline)}px`,
    );
    surface.style.setProperty(
      "--floating-action-content-max-height",
      `${Math.max(0, Number.parseFloat(maxHeight) - block)}px`,
    );
  }, [position.ref, maxWidth, maxHeight]);

  if (!shown || !container) return null;
  const caret =
    position.caretX === null
      ? undefined
      : { "--floating-action-caret-inline-offset": `${position.caretX}px` };
  return createPortal(
    <div
      ref={position.ref}
      id={id}
      tabIndex={disclosure ? -1 : undefined}
      data-disclosure={disclosure || undefined}
      className={cx(styles.surface, className)}
      style={{ ...position.style, ...caret } as CSSProperties}
      role="group"
      aria-label={label}
      data-placement={position.side}
      data-anchor-state={position.anchorState}
      data-caret={position.caretX === null ? undefined : "true"}
      data-positioned={position.placed ? "true" : "false"}
      data-strategy={strategy}
    >
      {typeof children === "function" ? children(position.placed, position.anchorState) : children}
    </div>,
    container,
  );
}
