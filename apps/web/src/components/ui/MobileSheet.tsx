"use client";
import * as Icon from "@/lib/ui/icons";

import { useRef, type ReactNode } from "react";
import { useKeyboardReport } from "@/lib/mobileShell/viewport";
import { useDismissDrag } from "@/lib/ui/dragGesture";
import { MODAL_GEOMETRY_CHANGE } from "@/lib/ui/overlay";
import { useCollectionLayout } from "@/lib/ui/collection";
import { useKeyboardInset } from "@/lib/ui/useKeyboardInset";
import ModalFrame, { type ModalProps } from "./ModalFrame";
import styles from "./MobileSheet.module.css";

const HEADER_CONTROLS = "a, button, input, select, textarea, summary, [role=button], [role=link], [role=tab], [contenteditable], [tabindex]";

/**
 * a mobile sheet with an independently scrolling body. every exit asks the
 * frame's dismissal guard. a native tap/drag handle and custom header compose
 * above the body; either replaces the generated title and x. custom headers
 * receive requestDismiss for their own exits. only the handle and noninteractive
 * header space can drag; portals keep their own gestures. moved or cancelled
 * gestures cannot click; reduced motion removes travel, not dismissal. content
 * determines height unless fillHeight asks for the sheet's available extent.
 */
export default function MobileSheet({
  active,
  ariaLabel,
  scrim = "default",
  panelId,
  heightLimit,
  fillHeight = false,
  flushBottom = false,
  className,
  children,
  handleLabel,
  renderHeader,
  stationaryEntrance = false,
  ...modal
}: Omit<ModalProps, "open"> & {
  readonly active: boolean;
  readonly ariaLabel: string;
  readonly className?: string;
  readonly handleLabel?: string;
  readonly renderHeader?: (input: { readonly requestDismiss: () => void }) => ReactNode;
  readonly stationaryEntrance?: boolean;
  /** "soft" for in-context companion sheets. */
  readonly scrim?: "default" | "soft";
  /** The panel's id; also its interaction scope. */
  readonly panelId?: string;
  /** Fit natural content within the unobscured viewport, without a preferred cap. */
  readonly heightLimit?: "available";
  /** Fill the sheet's allowed height; its existing viewport and height limits still apply. */
  readonly fillHeight?: boolean;
  /** A bottom field supplies its own touch padding and sits against the safe-area edge. */
  readonly flushBottom?: boolean;
  readonly children: ReactNode;
}) {
  const content = useRef<HTMLDivElement>(null);
  const wholeBodyScrolls = useCollectionLayout(content, active);
  const { keyboardBottomInsetPx, visualViewportTopPx } = useKeyboardInset();
  useKeyboardReport(active);

  return (
    <ModalFrame
      {...modal}
      slipContent={wholeBodyScrolls ? content : modal.slipContent ?? content}
      open={active}
      label={ariaLabel}
      id={panelId}
      scope={panelId}
      backdropClassName={[scrim === "soft" ? styles.softBackdrop : styles.backdrop, heightLimit === "available" && styles.available].filter(Boolean).join(" ")}
      backdropStyle={{ top: visualViewportTopPx, bottom: keyboardBottomInsetPx }}
      className={[styles.panel, stationaryEntrance && styles.stationary, heightLimit === "available" && styles.available, fillHeight && styles.fillHeight, flushBottom && styles.flushBottom, className].filter(Boolean).join(" ")}
    >
      {(requestDismiss) => (
        <>
          <SheetHeader ariaLabel={ariaLabel} handleLabel={handleLabel} renderHeader={renderHeader} requestDismiss={requestDismiss} />
          <div ref={content} data-sheet-content className={styles.content}>{children}</div>
        </>
      )}
    </ModalFrame>
  );
}

function SheetHeader({ ariaLabel, handleLabel, renderHeader, requestDismiss }: {
  ariaLabel: string;
  handleLabel?: string;
  renderHeader?: (input: { readonly requestDismiss: () => void }) => ReactNode;
  requestDismiss: () => void;
}) {
  const handle = useRef<HTMLButtonElement>(null);
  const drag = useDismissDrag({
    dismissPx: 96,
    admit: event => {
      const control = event.target instanceof Element ? event.target.closest(HEADER_CONTROLS) : null;
      if (!control || !event.currentTarget.contains(control)) return event.currentTarget;
      return control === handle.current ? handle.current : null;
    },
    travel: (header, offset) => {
      const panel = header.parentElement;
      if (panel) {
        panel.style.transform = offset === null ? "" : `translateY(${offset}px)`;
        panel.dispatchEvent(new Event(MODAL_GEOMETRY_CHANGE));
      }
    },
    onDismiss: release => { release(); requestDismiss(); },
  });
  return <div className={handleLabel === undefined ? styles.header : `${styles.header} ${styles.handleHeader}`} {...drag}>
    {handleLabel === undefined ? <div className={styles.grabber} aria-hidden="true" /> : (
      <button ref={handle} type="button" className={styles.handle} aria-label={handleLabel} onClick={requestDismiss}>
        <span className={styles.grabber} aria-hidden="true" />
      </button>
    )}
    {renderHeader ? renderHeader({ requestDismiss }) : handleLabel === undefined ? (
      <div className={styles.titleRow}>
        <h2 className={styles.title}>{ariaLabel}</h2>
        <button type="button" className={styles.close} aria-label={`close ${ariaLabel}`} onClick={requestDismiss}>
          <Icon.Dismiss size={16} aria-hidden="true" />
        </button>
      </div>
    ) : null}
  </div>;
}
