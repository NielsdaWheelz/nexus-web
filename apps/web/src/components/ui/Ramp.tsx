"use client";

import { useRef, useState, type CSSProperties, type HTMLAttributes, type PointerEvent } from "react";
import { cx } from "@/lib/ui/cx";
import styles from "./Ramp.module.css";

/** Draw an ordinal ladder. Only the caller's cells can carry semantics or actions. */
export function Rungs({ stops, chosen, preview, rest, labelled, cell }: {
  readonly stops: readonly string[];
  readonly chosen: number | null;
  readonly preview: number | null;
  readonly rest: number | null;
  readonly labelled: boolean;
  readonly cell?: (index: number) => HTMLAttributes<HTMLElement>;
}) {
  const end = preview ?? chosen ?? rest;
  const fill = preview !== null && preview !== chosen ? "preview" : chosen !== null ? "chosen" : "rest";
  return <span className={styles.rungs} aria-hidden={cell === undefined || undefined}>
    {stops.map((stop, index) => {
      const props = cell?.(index);
      return <span {...props} key={index} className={cx(styles.rung, props?.className)}
        data-tone={index === chosen ? "chosen" : end !== null && index <= end ? fill : undefined}
        data-chosen={index === chosen || undefined} data-preview={index === preview || undefined}
        style={{ ...props?.style, "--ramp-level": index / (stops.length - 1) } as CSSProperties}>
        <i className={styles.tick} aria-hidden="true" />
        {labelled ? <span>{stop}</span> : null}
      </span>;
    })}
  </span>;
}

type Press =
  | { kind: "Touch"; pointer: number; x: number; y: number }
  | { kind: "Drag"; pointer: number; stop: number };

const touchSlop = 6;

/** Keep keys and accessibility on the native range; map physical pointers over the visible rungs. */
export function Ramp({ label, stops, value, rest = 0, valueText, layout, onChange }: {
  readonly label: string;
  readonly stops: readonly string[];
  readonly value: number | null;
  readonly rest?: number;
  readonly valueText?: string;
  readonly layout: "inline" | "ladder";
  readonly onChange: (index: number) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const press = useRef<Press | null>(null);
  const [preview, setPreview] = useState<number | null>(null);
  const inline = layout === "inline";
  const position = value ?? rest;
  const pointerAvailable = (event: PointerEvent<HTMLElement>) =>
    input.current?.matches(":enabled") && event.isPrimary &&
    (event.pointerType === "mouse" || event.pointerType === "pen" || (!inline && event.pointerType === "touch"));
  const stopAt = ({ currentTarget, clientX }: PointerEvent<HTMLElement>) => {
    const { left, width } = currentTarget.getBoundingClientRect();
    return Math.max(0, Math.min(stops.length - 1, Math.floor((clientX - left) * stops.length / width)));
  };
  const commit = (pointer: number, stop: number) => {
    const previous = press.current?.kind === "Drag" ? press.current.stop : value;
    press.current = { kind: "Drag", pointer, stop };
    if (stop !== previous) onChange(stop);
  };

  return <span className={styles.ramp} data-layout={layout}>
    <span className={styles.track}
      onPointerDown={event => {
        if (!pointerAvailable(event) || event.button !== 0 || press.current !== null) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        if (event.pointerType === "touch") {
          press.current = { kind: "Touch", pointer: event.pointerId, x: event.clientX, y: event.clientY };
          return;
        }
        event.preventDefault();
        commit(event.pointerId, stopAt(event));
        input.current?.focus({ preventScroll: true });
      }}
      onPointerMove={event => {
        if (!pointerAvailable(event)) return;
        const held = press.current;
        const stop = stopAt(event);
        if (event.pointerType !== "touch") setPreview(stop);
        if (held?.pointer !== event.pointerId) return;
        if (held.kind === "Touch") {
          const dx = Math.abs(event.clientX - held.x), dy = Math.abs(event.clientY - held.y);
          if (dx <= touchSlop || dx <= dy) return;
        }
        commit(event.pointerId, stop);
      }}
      onPointerUp={event => {
        if (!pointerAvailable(event)) return;
        const held = press.current;
        if (held?.kind !== "Touch" || held.pointer !== event.pointerId) return;
        if (Math.max(Math.abs(event.clientX - held.x), Math.abs(event.clientY - held.y)) <= touchSlop)
          commit(event.pointerId, stopAt(event));
      }}
      onPointerLeave={() => { if (input.current?.matches(":enabled")) setPreview(null); }}
      onLostPointerCapture={event => {
        if (press.current?.pointer !== event.pointerId) return;
        press.current = null;
        setPreview(null);
      }}>
      <Rungs stops={stops} chosen={value} preview={preview} rest={value === null ? rest : null} labelled={!inline} />
      <input ref={input} className={styles.native} type="range" min={0} max={stops.length - 1} step={1}
        value={position} aria-label={label} aria-valuetext={valueText ?? stops[position]}
        onPointerDown={event => {
          // Accessibility activation targets the input. Physical pointers hit the track.
          event.preventDefault();
          event.stopPropagation();
        }}
        onChange={event => {
          const stop = event.currentTarget.valueAsNumber;
          if (stop !== value) onChange(stop);
        }} />
    </span>
    {inline ? <span aria-hidden="true">{preview === null ? valueText ?? stops[position] : stops[preview]}</span> : null}
  </span>;
}
