"use client";

import { useEffect, useState, type ChangeEvent, type KeyboardEvent } from "react";
import { CommandTooLargeError } from "@nexus/authored/types";
import { Fact } from "@/components/feedback/Fact";
import { useOutcome } from "@/components/feedback/Feedback";
import Button from "@/components/ui/Button";
import Dialog from "@/components/ui/Dialog";
import Input from "@/components/ui/Input";
import Textarea from "@/components/ui/Textarea";
import { isAuthoredStorageFailure, LocalCommitError } from "@/lib/notes/runtime";
import type { OutlineHistory } from "@/lib/notes/structure";
import { captureLinkedWork, LinkInputRefusal, type LinkedTodoPassage, type LinkedWorkKind } from "@/lib/resourceGraph/links";
import type { ReturnFocusTarget } from "@/lib/ui/overlay";
import { useLocalWorkHistory } from "@/lib/notes/work";
import { workHistoryKey } from "@/lib/notes/useWorkHistoryKeys";
import { useRenderEnvironment } from "@/lib/renderEnvironment/provider";
import styles from "./AuthoredPaneRoot.module.css";

/** Keep the reader's undo stack for this visit. A dialog belongs to the selection
 * that opened it, even if another passage opens before a local retry settles. */
export function useLinkedWorkCapture(scope: string | object | null, fallback: ReturnFocusTarget) {
  const { history, error } = useLocalWorkHistory();
  const { platform } = useRenderEnvironment();
  const [request, setRequest] = useState<{scope: string | object; kind: LinkedWorkKind; passage: LinkedTodoPassage; anchor: ReturnFocusTarget} | null>(null);
  if (request && request.scope !== scope) setRequest(null);
  if (error && !(error instanceof CommandTooLargeError)) throw error;
  return {
    history,
    open(kind: LinkedWorkKind, passage: LinkedTodoPassage, anchor: ReturnFocusTarget) {if (scope !== null) setRequest({scope, kind, passage, anchor});},
    onKeyDown(event: KeyboardEvent) {
      if (history && (history.canUndo() || history.canRedo())) workHistoryKey(history, event.nativeEvent, platform);
    },
    dialog: request && request.scope === scope && history ? <LinkedWorkDialog kind={request.kind} passage={request.passage} history={history}
      returnFocusTo={request.anchor} returnFocusFallback={fallback}
      onClose={() => setRequest(current => current === request ? null : current)} /> : null,
  };
}

function LinkedWorkDialog({ kind, passage, history, onClose, returnFocusTo, returnFocusFallback }: {
  kind: LinkedWorkKind; passage: LinkedTodoPassage; history: OutlineHistory; onClose(): void;
  returnFocusTo: ReturnFocusTarget; returnFocusFallback: ReturnFocusTarget;
}) {
  const { say } = useOutcome();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const frozen = error instanceof LocalCommitError ? error : null;
  useEffect(() => {
    if (!frozen) return;
    let current = true;
    void frozen.completion.then(() => {
      if (current) {say({fact: `linked ${kind} added.`}); onClose();}
    }, cause => {if (current) setError(cause);});
    return () => {current = false;};
  }, [frozen, kind, onClose, say]);
  const failure = error instanceof CommandTooLargeError ? error.message
    : error instanceof LinkInputRefusal ? "the passage changed. select it again."
    : frozen || isAuthoredStorageFailure(error) ? `couldn’t save this ${kind} on this device. try again.` : null;
  if (error && !failure) throw error;
  const field = {required: true, value: text, readOnly: busy || frozen !== null,
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {setText(event.target.value); setError(null);}};
  return <Dialog open title={`add linked ${kind}`} onClose={onClose}
    returnFocusTo={returnFocusTo} returnFocusFallback={returnFocusFallback} initialFocus={panel => panel.querySelector("input, textarea")}>
    <form className={styles.todoForm} data-kind={kind} onSubmit={async event => {
      event.preventDefault();
      if (busy || !text.trim()) return;
      setBusy(true);
      try {
        if (frozen) await frozen.retry();
        else {
          setError(null);
          await captureLinkedWork(history, passage, kind, text);
          say({fact: `linked ${kind} added.`});
          onClose();
        }
      } catch (cause) {setError(frozen ?? cause);}
      finally {setBusy(false);}
    }}>
      {kind === "card" ? <label>question<Textarea {...field} rows={3}/></label> : <label>todo title<Input {...field}/></label>}
      {failure ? <Fact line={{fact: failure}} speak /> : null}
      <div><Button type="submit" emphasis="strong" disabled={busy || !text.trim()} aria-busy={busy}>{frozen ? "retry" : `add ${kind}`}</Button>{" "}
        <Button onClick={onClose}>{busy || frozen ? "close" : "cancel"}</Button></div>
    </form>
  </Dialog>;
}
