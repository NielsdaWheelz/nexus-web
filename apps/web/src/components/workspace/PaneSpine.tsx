"use client";

import type { KeyboardEvent, MouseEvent, ReactNode } from "react";
import Button from "@/components/ui/Button";
import Tooltip from "@/components/ui/Tooltip";
import { closePane } from "@/lib/actions/labels";
import * as Icon from "@/lib/ui/icons";
import styles from "./PaneSpine.module.css";

export interface PaneSpineProps {
  readonly paneId: string;
  readonly name: string;
  readonly spokenName: string;
  readonly glyph: ReactNode;
  readonly tabStop: boolean;
  readonly onOpen: (event: MouseEvent | KeyboardEvent) => void;
  readonly onClose: () => void;
}

/**
 * A shelved pane standing in the desk's row: its glyph in the header band, its name reading
 * downward, a close at the foot. Press or Enter opens (the host reads shift from the event);
 * Delete, Backspace or a middle press closes, once per press. Focus alone does nothing. Arrows, Home and
 * End belong to the host's roving run.
 */
export default function PaneSpine({ paneId, name, spokenName, glyph, tabStop, onOpen, onClose }: PaneSpineProps) {
  return <div
    className={styles.spine}
    data-spine=""
    data-pane-id={paneId}
    onMouseDown={event => { if (event.button === 1) event.preventDefault(); }}
    onAuxClick={event => {
      if (event.button !== 1) return;
      event.preventDefault();
      onClose();
    }}
  >
    <Tooltip text={name} placement="right" renderTrigger={help => <button
      {...help}
      type="button"
      className={styles.stand}
      data-spine-stand=""
      tabIndex={tabStop ? 0 : -1}
      aria-label={`${spokenName}, shelved`}
      aria-keyshortcuts="Delete Backspace"
      onClick={onOpen}
      onKeyDown={event => {
        if (event.repeat || event.nativeEvent.isComposing) return;
        if (event.key === "Enter") {
          event.preventDefault();
          onOpen(event);
        } else if (!event.shiftKey && (event.key === "Delete" || event.key === "Backspace")) {
          event.preventDefault();
          onClose();
        }
      }}
    >
      <span className={styles.glyph} aria-hidden="true">{glyph}</span>
      <span className={styles.name}>{name}</span>
    </button>} />
    <Button iconOnly icon={<Icon.Dismiss aria-hidden />} className={styles.close} tabIndex={-1}
      aria-label={`Close ${name}`} tooltip={{ text: closePane, placement: "right" }} onClick={onClose} />
  </div>;
}
