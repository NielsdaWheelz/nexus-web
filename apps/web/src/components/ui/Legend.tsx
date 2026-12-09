import type { ComponentProps, FocusEventHandler, ReactNode, Ref, UIEventHandler } from "react";
import { cx } from "@/lib/ui/cx";
import styles from "./Legend.module.css";

export function Legend({ label, children, end, ref, stripRef, onStripScroll, onFocusCapture }: {
  label: string;
  children: ReactNode;
  end?: ReactNode;
  ref?: Ref<HTMLDivElement>;
  stripRef?: Ref<HTMLDivElement>;
  onStripScroll?: UIEventHandler<HTMLDivElement>;
  onFocusCapture?: FocusEventHandler<HTMLDivElement>;
}) {
  return <div ref={ref} role="group" aria-label={label} className={styles.legend} onFocusCapture={onFocusCapture}>
    <div ref={stripRef} className={styles.strip} onScroll={onStripScroll}>{children}</div>
    {end == null ? null : <div className={styles.legendEnd}>{end}</div>}
  </div>;
}

export function LegendSign({ glyph, caption, badge, lit, paired, busy, refused, className, children, type = "button", ...button }:
  ComponentProps<"button"> & {
    glyph: ReactNode;
    caption?: string;
    badge?: ReactNode;
    lit?: boolean;
    paired?: boolean;
    busy?: boolean;
    refused?: string | null;
  }) {
  return <button {...button} type={type}
    className={cx(styles.sign, paired && styles.paired, caption !== undefined && styles.action, className)}
    aria-pressed={lit ?? button["aria-pressed"]}
    aria-busy={busy ?? button["aria-busy"]}
    aria-description={refused || button["aria-description"]}
    aria-disabled={refused ? true : button["aria-disabled"]} data-refused={refused ? true : undefined}>
    {caption === undefined ? glyph : <>
      <span className={styles.actionGlyph} aria-hidden="true">
        {glyph}{badge == null ? null : <span className={styles.add}>{badge}</span>}
      </span>
      <span data-legend-caption>{caption}</span>
    </>}
    {children}
  </button>;
}
