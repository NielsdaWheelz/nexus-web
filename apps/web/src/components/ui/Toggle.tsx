"use client";

import { useId, type ReactNode } from "react";
import styles from "./Toggle.module.css";

/** A switch: a visually hidden checkbox drawn as a track and thumb. */
export default function Toggle({
  checked,
  onCheckedChange,
  label,
  disabled = false,
  id,
}: {
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
  label?: ReactNode;
  disabled?: boolean;
  id?: string;
}) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  return (
    <label
      className={styles.root}
      htmlFor={inputId}
    >
      <input
        id={inputId}
        type="checkbox"
        className={`${styles.input} sr-only`}
        checked={checked}
        disabled={disabled}
        onChange={(event) => onCheckedChange(event.target.checked)}
      />
      <span className={styles.track} aria-hidden="true">
        <span className={styles.thumb} />
      </span>
      {label}
    </label>
  );
}
