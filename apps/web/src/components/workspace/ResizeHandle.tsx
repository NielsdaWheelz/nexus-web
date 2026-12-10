"use client";

import { useRef } from "react";
import styles from "./ResizeHandle.module.css";

/**
 * A column's edge separator: drag, or ←/→ (16px), Home, End. It reports
 * clamped widths; the owner stores them.
 */
export default function ResizeHandle(props: {
  readonly edge: "leading" | "trailing";
  readonly label: string;
  /** The ids of the regions it resizes. */
  readonly controls: string;
  readonly widthPx: number;
  readonly minWidthPx: number;
  readonly maxWidthPx: number;
  readonly onResize: (widthPx: number) => void;
}) {
  const { widthPx, minWidthPx, maxWidthPx, onResize } = props;
  const direction = props.edge === "leading" ? -1 : 1;
  const clamp = (value: number) =>
    Math.min(maxWidthPx, Math.max(minWidthPx, value));
  const drag = useRef<{ pointerId: number; startX: number; widthPx: number } | null>(null);
  return (
    <div
      className={styles.handle}
      data-edge={props.edge === "leading" ? "leading" : undefined}
      role="separator"
      aria-label={props.label}
      aria-controls={props.controls}
      aria-orientation="vertical"
      aria-valuemin={minWidthPx}
      aria-valuemax={maxWidthPx}
      aria-valuenow={widthPx}
      tabIndex={0}
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        event.currentTarget.dataset.dragging = "";
        drag.current = { pointerId: event.pointerId, startX: event.clientX, widthPx };
      }}
      onPointerMove={(event) => {
        const start = drag.current;
        if (start?.pointerId === event.pointerId)
          onResize(clamp(start.widthPx + direction * (event.clientX - start.startX)));
      }}
      onLostPointerCapture={(event) => {
        if (drag.current?.pointerId !== event.pointerId) return;
        delete event.currentTarget.dataset.dragging;
        drag.current = null;
      }}
      onKeyDown={(event) => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.nativeEvent.isComposing) return;
        const byKey: Partial<Record<string, number>> = {
          ArrowLeft: clamp(widthPx - direction * 16),
          ArrowRight: clamp(widthPx + direction * 16),
          Home: minWidthPx,
          End: maxWidthPx,
        };
        const next = byKey[event.key];
        if (next === undefined) return;
        event.preventDefault();
        onResize(next);
      }}
    />
  );
}
