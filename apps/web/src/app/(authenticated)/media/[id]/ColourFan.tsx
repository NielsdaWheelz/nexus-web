"use client";

import { useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { createPortal } from "react-dom";
import * as Icon from "@/lib/ui/icons";
import type { HighlightColor } from "@/lib/documentReader/model";
import { HIGHLIGHT_COLOURS } from "@/lib/documentReader/stickyColour";
import { useMobileViewport } from "@/lib/mobileShell/viewport";
import { useOverlay, useOverlayContainer } from "@/lib/ui/overlay";
import { useAnchoredPosition } from "@/lib/ui/useAnchoredPosition";
import styles from "./media.module.css";

export function Colours({ selected, onSelect, preview }: {
  selected: HighlightColor | null;
  onSelect(color: HighlightColor): void;
  preview?: HighlightColor | null;
}) {
  return <div className={styles.colours} role="group" aria-label="highlight colours">
    {HIGHLIGHT_COLOURS.map(color => <button key={color} type="button" className={styles.colour}
      aria-label={`${color} highlight`} aria-pressed={selected === color}
      data-colour={color} data-preview={preview === color || undefined} onClick={() => onSelect(color)}>
      <span className={styles.colourFill} style={{
        background: `var(--highlight-${color})`,
        boxShadow: `inset 0 0 0 2px var(--highlight-${color}-ink)`,
      }} aria-hidden="true">
        {selected === color ? <Icon.Check size={16} /> : null}
      </span>
    </button>)}
  </div>;
}

export type FanOpening = { by: "Hold"; pointer: number } | { by: "Tap" };

export default function ColourFan({ anchor, current, opened, onPick, onClose }: {
  anchor: RefObject<HTMLElement | null>;
  current: HighlightColor | null;
  opened: FanOpening | null;
  onPick(color: HighlightColor): void;
  onClose(): void;
}) {
  const container = useOverlayContainer();
  const viewport = useMobileViewport();
  const position = useAnchoredPosition<HTMLDivElement>(anchor, {
    enabled: opened !== null, placement: "above", align: "start",
    subscribeContentClearance: viewport.subscribeContentBottomClearance,
  });
  const [preview, setPreview] = useState<{ opening: FanOpening; color: HighlightColor | null } | null>(null);
  const handled = useRef<FanOpening | null>(null);
  useOverlay(opened !== null, {
    kind: "transient",
    inside: () => [position.ref.current, anchor.current],
    onDismiss: onClose,
    returnFocus: true,
    returnFocusTo: () => anchor.current ? { element: anchor.current, preventScroll: true } : null,
    tabContinuation: () => position.ref.current,
  });

  useLayoutEffect(() => {
    if (!opened || handled.current === opened) return;
    const panel = position.ref.current;
    if (opened.by === "Tap") {
      if (position.placed) {
        handled.current = opened;
        const target = panel?.querySelector<HTMLButtonElement>('[aria-pressed="true"]') ?? panel?.querySelector("button");
        target?.focus({ preventScroll: true });
      }
      return;
    }
    const tracking = new AbortController();
    const swatch = (target: Element | null) => {
      const button = target?.closest<HTMLButtonElement>("button[data-colour]");
      return button && panel?.contains(button) ? HIGHLIGHT_COLOURS.find(color => color === button.dataset.colour) ?? null : null;
    };
    const finish = (event: PointerEvent) => {
      if (event.pointerId !== opened.pointer) return;
      handled.current = opened;
      tracking.abort();
      setPreview(null);
      if (event.type === "pointercancel") return;
      const target = document.elementFromPoint(event.clientX, event.clientY);
      const color = swatch(target);
      if (color) onPick(color);
      else if (!anchor.current?.contains(target)) onClose();
    };
    const options = { capture: true, signal: tracking.signal };
    window.addEventListener("pointermove", event => {
      if (event.pointerId === opened.pointer) setPreview({ opening: opened, color: swatch(document.elementFromPoint(event.clientX, event.clientY)) });
    }, options);
    window.addEventListener("pointerup", finish, options);
    window.addEventListener("pointercancel", finish, options);
    return () => tracking.abort();
  }, [anchor, onClose, onPick, opened, position.placed, position.ref]);

  const moveFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1
      : event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : 0;
    if (!step) return;
    event.preventDefault();
    const buttons = [...event.currentTarget.querySelectorAll("button")];
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    buttons[(index + buttons.length + step) % buttons.length]?.focus({ preventScroll: true });
  };
  return opened && container ? createPortal(
    <div ref={position.ref} className={styles.colourFan}
      style={{ ...position.style, maxBlockSize: "var(--anchored-max-height)" }} onKeyDown={moveFocus}>
      <Colours selected={current} preview={preview?.opening === opened ? preview.color : null} onSelect={onPick} />
    </div>,
    container,
  ) : null;
}
