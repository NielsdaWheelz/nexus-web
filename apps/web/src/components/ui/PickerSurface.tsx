"use client";
import * as Icon from "@/lib/ui/icons";

// Where a picker shows: on desktop a panel anchored beside its trigger
// (a transient layer: Escape, an outside press and, inside a modal, Back close
// it), on phones the shared MobileSheet. Inline, it is a region in the caller's
// layout instead: Escape and Back close it, an outside press does not (collapsing
// would move the control the press meant to reach). Content owns its semantics
// and initial focus; the surface owns placement and the existing overlay layer.

import { useEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import Button from "@/components/ui/Button";
import MobileSheet from "@/components/ui/MobileSheet";
import {
  useOverlay,
  useOverlayContainer,
  wasOverlayInvokedByTouch,
  type ReturnFocusTarget,
} from "@/lib/ui/overlay";
import { useCollectionLayout } from "@/lib/ui/collection";
import collection from "./Collection.module.css";
import { useAnchoredPosition } from "@/lib/ui/useAnchoredPosition";
import { useIsMobileViewport } from "@/lib/ui/useIsMobileViewport";
import styles from "./PickerSurface.module.css";

export default function PickerSurface({
  active,
  inline = false,
  onClose,
  anchor,
  positionRect,
  returnFocusFallback,
  returnFocusOnOutside,
  skipReturnFocus,
  title,
  focusKey,
  panelId,
  placement = "below",
  flip = true,
  align = "start",
  initialFocus,
  desktopRole = "dialog",
  heightLimit,
  slipContent,
  className,
  children,
}: {
  readonly active: boolean;
  /** The scrolling body, excluding a picker's fixed fields and footer. */
  readonly slipContent?: RefObject<HTMLElement | null>;
  /** A region in the caller's layout, not the anchored panel or the sheet. */
  readonly inline?: boolean;
  readonly onClose: () => void;
  /** Positions the panel and takes focus back on close. */
  readonly anchor: ReturnFocusTarget;
  /** A desktop picker replacing a menu starts at that menu's rectangle. */
  readonly positionRect?: DOMRectReadOnly | null;
  readonly returnFocusFallback?: ReturnFocusTarget;
  /** Outside dismissal returns focus to the anchor, even when the press lands elsewhere. */
  readonly returnFocusOnOutside?: boolean;
  /** Read at close: true when the caller already moved focus elsewhere. */
  readonly skipReturnFocus?: () => boolean;
  /** The surface's accessible name. */
  readonly title: string;
  /** A new key refocuses the sheet or region (a new session). */
  readonly focusKey?: unknown;
  readonly panelId?: string;
  readonly placement?: "above" | "below";
  /** Allow the desktop panel to open on the other side of its trigger. */
  readonly flip?: boolean;
  /** Which edge of the trigger the desktop panel lines up with. */
  readonly align?: "start" | "end";
  readonly initialFocus?: (panel: HTMLElement) => HTMLElement | null;
  /** A listbox supplies its own named root inside a neutral desktop shell. */
  readonly desktopRole?: "dialog" | null;
  /** Omit the preferred height ceiling; still fit beside the trigger. */
  readonly heightLimit?: "available";
  /** Desktop panel appearance; the mobile sheet keeps its own geometry. */
  readonly className?: string;
  readonly children: ReactNode;
}) {
  const isMobile = useIsMobileViewport();
  const region = active && inline;
  const desktop = active && !inline && !isMobile;
  const regionRef = useRef<HTMLDivElement>(null);
  const target = desktop ? anchor() : null;
  const anchorEl = target === null || target instanceof HTMLElement ? target : target.element;
  const menuRect = useMemo(() => positionRect ? DOMRect.fromRect(positionRect) : null, [positionRect]);
  const position = menuRect ?? anchorEl;
  const panel = useAnchoredPosition<HTMLDivElement>(position, {
    enabled: desktop,
    placement: menuRect ? "at" : placement,
    align,
    flip,
    keepAnchorVisible: menuRect === null,
  });
  useCollectionLayout(regionRef, region);
  useCollectionLayout(panel.ref, desktop);
  const select = useRef(initialFocus);
  select.current = initialFocus;
  const container = useOverlayContainer();
  useOverlay(desktop || region, {
    kind: "transient",
    onDismiss: onClose,
    inside: region ? undefined : () => [panel.ref.current, anchorEl],
    returnFocus: true,
    returnFocusTo: anchor,
    returnFocusFallback,
    returnFocusOnOutside,
    skipReturnFocus,
    tabContinuation: () => region ? regionRef.current : panel.ref.current,
  });
  useEffect(() => {
    if (!desktop || !panel.placed) return;
    const frame = requestAnimationFrame(() => {
      const target = panel.ref.current;
      if (target) (select.current?.(target) ?? target.querySelector<HTMLInputElement>("input") ?? target).focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [desktop, panel.placed, panel.ref]);
  useEffect(() => {
    if (!region) return;
    const focusSearch = !wasOverlayInvokedByTouch();
    const frame = requestAnimationFrame(() => {
      const target = regionRef.current;
      if (target) (select.current?.(target) ?? (focusSearch ? target.querySelector<HTMLInputElement>("input") ?? target : target)).focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [region, focusKey]);

  if (region) {
    return (
      <div
        id={panelId}
        ref={regionRef}
        role="region"
        aria-label={title}
        tabIndex={-1}
        className={`${collection.surface} ${styles.inline}`}
      >
        <div className={styles.header}>
          <h3 className={styles.title}>{title}</h3>
          <Button
            iconOnly
            icon={<Icon.Dismiss />}
            className={styles.close}
            aria-label={`close ${title}`}
            onClick={onClose}
          />
        </div>
        {children}
      </div>
    );
  }
  return (
    <>
      {desktop && position && container
        ? createPortal(
            <div
              id={panelId}
              ref={panel.ref}
              role={desktopRole ?? undefined}
              aria-label={desktopRole ? title : undefined}
              tabIndex={desktopRole ? -1 : undefined}
              className={[collection.surface, styles.surface, heightLimit === "available" && styles.available, className].filter(Boolean).join(" ")}
              style={panel.style}
            >
              {children}
            </div>,
            container,
          )
        : null}
      <MobileSheet
        active={active && !inline && isMobile}
        onDismiss={onClose}
        ariaLabel={title}
        focusKey={focusKey}
        panelId={panelId}
        initialFocus={(sheet) => select.current?.(sheet) ?? (wasOverlayInvokedByTouch() ? sheet : sheet.querySelector<HTMLInputElement>("input") ?? sheet)}
        returnFocusTo={anchor}
        returnFocusFallback={returnFocusFallback}
        skipReturnFocus={skipReturnFocus}
        heightLimit={heightLimit}
        slipContent={slipContent}
      >
        {children}
      </MobileSheet>
    </>
  );
}
