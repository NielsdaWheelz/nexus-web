"use client";

import { useCallback, useLayoutEffect, type CSSProperties } from "react";
import { flushSync } from "react-dom";
import type { Passage, PassageGeometry, Reader } from "@/lib/documentReader/DocumentReader";
import type { HighlightColor } from "@/lib/documentReader/model";
import styles from "./media.module.css";

const INK_MS = 160;
const REDUCED = "(prefers-reduced-motion: reduce)";

export type Ink = {
  readonly id: string;
  readonly passage: Passage;
  readonly color: HighlightColor;
  readonly geometry: PassageGeometry;
  readonly clip: DOMRectReadOnly;
  readonly lines: readonly DOMRectReadOnly[];
  readonly rtl: boolean;
};

/** Measure only the ink that can be seen, in the pane's own coordinates. */
export function measureInk(reader: Reader, pane: HTMLElement, id: string, passage: Passage, color: HighlightColor): Ink | null {
  if (window.matchMedia(REDUCED).matches) return null;
  const geometry = reader.measurePassage(passage);
  if (!geometry) return null;
  const { bounds } = geometry;
  const lines = geometry.lines.flatMap(line => {
    const left = Math.max(line.left, bounds.left);
    const top = Math.max(line.top, bounds.top);
    const width = Math.min(line.right, bounds.right) - left;
    const height = Math.min(line.bottom, bounds.bottom) - top;
    return width > 0 && height > 0 ? [new DOMRect(left - bounds.left, top - bounds.top, width, height)] : [];
  });
  const first = lines[0];
  if (!first) return null;
  const origin = pane.getBoundingClientRect();
  const source = document.elementFromPoint(bounds.left + first.x + first.width / 2, bounds.top + first.y + first.height / 2);
  const rtl = getComputedStyle(source ?? pane).direction === "rtl";
  return {
    id, passage, color, geometry, lines, rtl,
    clip: new DOMRect(bounds.left - origin.left, bounds.top - origin.top, bounds.width, bounds.height),
  };
}

function sameBox(a: DOMRectReadOnly, b: DOMRectReadOnly): boolean {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

export default function InkStroke({ ink, reader, theme, onComplete }: {
  ink: Ink;
  reader: Reader;
  theme: "light" | "dark";
  onComplete(id: string): void;
}) {
  const finish = useCallback(() => flushSync(() => onComplete(ink.id)), [ink.id, onComplete]);
  useLayoutEffect(() => {
    const reduced = window.matchMedia(REDUCED);
    if (reduced.matches) {
      onComplete(ink.id);
      return;
    }
    reduced.addEventListener("change", finish);
    const unsubscribe = reader.subscribeGeometry(() => {
      const now = reader.measurePassage(ink.passage);
      if (!now || !sameBox(now.bounds, ink.geometry.bounds) || now.lines.length !== ink.geometry.lines.length ||
          now.lines.some((line, index) => !sameBox(line, ink.geometry.lines[index]!))) finish();
    });
    return () => {
      reduced.removeEventListener("change", finish);
      unsubscribe();
    };
  }, [ink, reader, onComplete, finish]);

  const total = ink.lines.reduce((sum, line) => sum + line.width, 0);
  let painted = 0;
  return <div className={styles.inkStroke} aria-hidden="true" data-theme={theme}
    data-pdf={ink.passage.anchor.kind === "pdf" || undefined}
    style={{ left: ink.clip.x, top: ink.clip.y, width: ink.clip.width, height: ink.clip.height, color: `var(--highlight-${ink.color})` }}>
    {ink.lines.map((line, index) => {
      const start = painted;
      painted += line.width;
      return <span key={index} onAnimationEnd={index === ink.lines.length - 1 ? finish : undefined} style={{
        left: line.x, top: line.y, width: line.width, height: line.height,
        transformOrigin: ink.rtl ? "right center" : "left center",
        animationDelay: `${INK_MS * start / total}ms`,
        animationDuration: `${INK_MS * line.width / total}ms`,
        "--ink-start": index === 0 ? Math.min(1, 2 / line.width) : 0,
      } as CSSProperties} />;
    })}
  </div>;
}
