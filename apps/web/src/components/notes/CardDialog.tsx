"use client";

import { useState } from "react";
import { CommandTooLargeError, HighlightCaptureRefusal } from "@nexus/authored/types";
import { Fact } from "@/components/feedback/Fact";
import Button from "@/components/ui/Button";
import Dialog from "@/components/ui/Dialog";
import Textarea from "@/components/ui/Textarea";
import { plainClipboardBody } from "@/lib/notes/clipboard";
import { isAuthoredStorageFailure, LocalCommitError } from "@/lib/notes/runtime";
import type { OutlineHistory } from "@/lib/notes/structure";
import { captureCard, type CardAnswer } from "@/lib/resourceGraph/links";
import type { ReturnFocusTarget } from "@/lib/ui/overlay";
import styles from "./AuthoredPaneRoot.module.css";

/** A question belongs to the passage that opened its editor. */
export function useCardDialog(scope: string | object | null, history: OutlineHistory | null,
  added: (undo: () => boolean) => void, fallback: ReturnFocusTarget) {
  const [request, setRequest] = useState<{scope: string | object; answer: CardAnswer; anchor: ReturnFocusTarget} | null>(null);
  if (request && request.scope !== scope) setRequest(null);
  return {
    open(answer: CardAnswer, anchor: ReturnFocusTarget) {if (scope !== null) setRequest({scope, answer, anchor});},
    dialog: request && request.scope === scope && history ? <CardDialog answer={request.answer} history={history}
      returnFocusTo={request.anchor} returnFocusFallback={fallback} onAdded={added}
      onClose={() => setRequest(current => current === request ? null : current)} /> : null,
  };
}

function CardDialog({answer, history, onAdded, onClose, returnFocusTo, returnFocusFallback}: {
  answer: CardAnswer; history: OutlineHistory; onAdded(undo: () => boolean): void; onClose(): void;
  returnFocusTo: ReturnFocusTarget; returnFocusFallback: ReturnFocusTarget;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const frozen = error instanceof LocalCommitError ? error : null;
  const failure = error instanceof CommandTooLargeError || error instanceof HighlightCaptureRefusal ? error.message
    : frozen || isAuthoredStorageFailure(error) ? "couldn’t save this card on this device. try again." : null;
  if (error && !failure) throw error;

  return <Dialog open title="make a card" onClose={onClose}
    returnFocusTo={returnFocusTo} returnFocusFallback={returnFocusFallback} initialFocus={panel => panel.querySelector("textarea")}>
    <form className={styles.cardForm} onSubmit={async event => {
      event.preventDefault();
      if (busy || !text.trim()) return;
      setBusy(true);
      try {
        if (frozen) {
          await frozen.retry();
        } else {
          setError(null);
          const admitted = await captureCard(history, answer, plainClipboardBody(text));
          const finish = () => {onAdded(admitted.undo); onClose();};
          await admitted.result.then(finish, (error: unknown) => {
            if (error instanceof LocalCommitError) void error.completion.then(finish, setError);
            throw error;
          });
        }
      } catch (cause) {setError(cause instanceof HighlightCaptureRefusal ? cause : frozen ?? cause);}
      finally {setBusy(false);}
    }}>
      <label>question<Textarea required value={text} rows={3} readOnly={busy || frozen !== null}
        onChange={event => {setText(event.currentTarget.value); setError(null);}} /></label>
      {failure ? <Fact line={{fact: failure}} speak /> : null}
      <div><Button type="submit" emphasis="strong" disabled={busy || !text.trim()} aria-busy={busy}>{frozen ? "retry" : "card"}</Button>{" "}
        <Button onClick={onClose}>{busy || frozen ? "close" : "cancel"}</Button></div>
    </form>
  </Dialog>;
}
