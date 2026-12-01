"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { CommandTooLargeError } from "@nexus/authored/types";
import { Fact } from "@/components/feedback/Fact";
import { useOutcome } from "@/components/feedback/Feedback";
import Button from "@/components/ui/Button";
import Dialog from "@/components/ui/Dialog";
import Input from "@/components/ui/Input";
import { isAuthoredStorageFailure, LocalCommitError } from "@/lib/notes/runtime";
import type { OutlineHistory } from "@/lib/notes/structure";
import { captureLinkedTodo, LinkInputRefusal, type LinkedTodoPassage } from "@/lib/resourceGraph/links";
import type { ReturnFocusTarget } from "@/lib/ui/overlay";
import { useLocalWorkHistory } from "@/lib/notes/work";
import { workHistoryKey } from "@/lib/notes/useWorkHistoryKeys";
import { useRenderEnvironment } from "@/lib/renderEnvironment/provider";
import styles from "./AuthoredPaneRoot.module.css";

/** Keep the reader's undo stack for this visit. A dialog belongs to the selection
 * that opened it, even if another passage opens before a local retry settles. */
export function useLinkedTodoCapture(scope: string | object | null, fallback: ReturnFocusTarget) {
  const { history, error } = useLocalWorkHistory();
  const { platform } = useRenderEnvironment();
  const [request, setRequest] = useState<{scope: string | object; passage: LinkedTodoPassage; anchor: ReturnFocusTarget} | null>(null);
  if (request && request.scope !== scope) setRequest(null);
  if (error && !(error instanceof CommandTooLargeError)) throw error;
  return {
    history,
    open(passage: LinkedTodoPassage, anchor: ReturnFocusTarget) {if (scope !== null) setRequest({scope, passage, anchor});},
    onKeyDown(event: KeyboardEvent) {
      if (history && (history.canUndo() || history.canRedo())) workHistoryKey(history, event.nativeEvent, platform);
    },
    dialog: request && request.scope === scope && history ? <LinkedTodoDialog passage={request.passage} history={history}
      returnFocusTo={request.anchor} returnFocusFallback={fallback}
      onClose={() => setRequest(current => current === request ? null : current)} /> : null,
  };
}

export default function LinkedTodoDialog({ passage, history, onClose, returnFocusTo, returnFocusFallback }: {
  passage: LinkedTodoPassage; history: OutlineHistory; onClose(): void;
  returnFocusTo: ReturnFocusTarget; returnFocusFallback: ReturnFocusTarget;
}) {
  const { say } = useOutcome();
  const field = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const frozen = error instanceof LocalCommitError ? error : null;
  useEffect(() => {
    if (!frozen) return;
    let current = true;
    void frozen.completion.then(() => {
      if (current) {say({fact: "linked todo added."}); onClose();}
    }, cause => {if (current) setError(cause);});
    return () => {current = false;};
  }, [frozen, onClose, say]);
  const failure = error instanceof CommandTooLargeError ? error.message
    : error instanceof LinkInputRefusal ? "the passage changed. select it again."
    : frozen || isAuthoredStorageFailure(error) ? "couldn’t save this todo on this device. try again." : null;
  if (error && !failure) throw error;
  return <Dialog open title="add linked todo" onClose={onClose}
    returnFocusTo={returnFocusTo} returnFocusFallback={returnFocusFallback} initialFocus={() => field.current}>
    <form className={styles.todoForm} onSubmit={async event => {
      event.preventDefault();
      if (busy || !title.trim()) return;
      setBusy(true);
      try {
        if (frozen) await frozen.retry();
        else {
          setError(null);
          await captureLinkedTodo(history, passage, title);
          say({fact: "linked todo added."});
          onClose();
        }
      } catch (cause) {setError(frozen ?? cause);}
      finally {setBusy(false);}
    }}>
      <label>todo title<Input ref={field} required value={title} readOnly={busy || frozen !== null}
        onChange={event => {setTitle(event.target.value); setError(null);}} /></label>
      {failure ? <Fact line={{fact: failure}} speak /> : null}
      <div><Button type="submit" emphasis="strong" disabled={busy || !title.trim()} aria-busy={busy}>{frozen ? "retry" : "add todo"}</Button>{" "}
        <Button onClick={onClose}>{busy || frozen ? "close" : "cancel"}</Button></div>
    </form>
  </Dialog>;
}
