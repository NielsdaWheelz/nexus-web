"use client";
/** Titles retain their displayed Y.Text baseline through IME and reading holds. An outline supplies
 * the same history owner as its body and structural commands; standalone title
 * fields keep an occurrence-local manager. Neither path creates note-body state. */
import { useCallback, useId, useLayoutEffect, useRef, useState } from "react";
import * as Y from "yjs";
import { textReplacement } from "@nexus/authored/documents";
import { useWordsAtRisk, useWritingDocument } from "@/lib/notes/hooks";
import type {WritingDocument} from "@/lib/notes/runtime";
import type { EditorHistory } from "@/lib/notes/structure";
import {Field} from "@/components/feedback/Fact";
import {useOutcome} from "@/components/feedback/Feedback";
import {CommandTooLargeError} from "@nexus/authored/types";
import {admitDisplayedText, replayLocalText, TEXT_LIMIT} from "@/lib/notes/textAdmission";
import {isAuthoredStorageFailure} from "@/lib/notes/runtime";
import Textarea from "@/components/ui/Textarea";
import {isCompletedMarkEnter, type CompositionMark} from "./compositionMark";
import styles from "./BoundPageTitleEditor.module.css";
import type { TextEditorHandle, NoteEditorProps, StructuralKeys } from "./NoteEditor";
import { outlineHistoryCommand, outlineStructuralCommand } from "@/lib/shortcuts";
import { useRenderEnvironment } from "@/lib/renderEnvironment/provider";

function setTitleSelection(input: HTMLTextAreaElement, anchor: number, head: number): void {
  if (anchor > head) input.setSelectionRange(head, anchor, "backward");
  else input.setSelectionRange(anchor, head, anchor === head ? "none" : "forward");
}

export default function BoundPageTitleEditor({ pageRef, document: suppliedDocument, label = "page title", editable = true, placeholder = "untitled page", onEnter, inputRef, history: suppliedHistory, structuralKeys, onEditorReady, onSelectionChange, readingFrame = null }: {
  document?: WritingDocument;
  readingFrame?: object | null;
  history?: EditorHistory; structuralKeys?: StructuralKeys; onEditorReady?: (editor: TextEditorHandle | null) => void; onSelectionChange?: NoteEditorProps["onSelectionChange"];
  pageRef: string; label?: string; editable?: boolean; placeholder?: string;
  onEnter?: () => void; inputRef?: React.RefObject<HTMLTextAreaElement | null>;
}) {
  const { platform } = useRenderEnvironment();
  const { say } = useOutcome("immediate");
  const { document: opened, error, pending, retry } = useWritingDocument(suppliedDocument ? null : pageRef);
  const failureId = useId();
  // a failed commit of this title turns its caret, echoing the risk slip.
  const atRisk = useWordsAtRisk([pageRef]);
  const document = suppliedDocument ?? opened;
  const ownRef = useRef<HTMLTextAreaElement>(null);
  const ref = inputRef ?? ownRef;
  const baseline = useRef<Y.Doc | null>(null);
  const composing = useRef(false);
  const nativeMark = useRef<CompositionMark | null>(null);
  const confirmingReturn = useRef(false);
  const nativeFlight = useRef(false);
  const nativeRelease = useRef<() => void>(() => undefined);
  const applying = useRef(false);
  const [value, setValue] = useState(() => suppliedDocument?.doc.getText("title").toString() ?? "");
  const origin = useRef(Symbol("title occurrence"));
  const manager = useRef<Y.UndoManager | null>(null);
  const history = useRef<EditorHistory | null>(null);
  const beforeSelection = useRef({anchor: 1, head: 1});
  const inputIntent = useRef(0);
  const pendingSelection = useRef<{input: HTMLTextAreaElement; anchor: number; head: number; intent: number} | null>(null);
  const refresh = useRef<(() => void) | null>(null);
  const previousFrame = useRef(readingFrame);
  const latest = useRef({onEditorReady, onSelectionChange, onEnter, editable, suppliedHistory, structuralKeys, readingFrame, say});
  latest.current = {onEditorReady, onSelectionChange, onEnter, editable, suppliedHistory, structuralKeys, readingFrame, say};
  const enter = useCallback(() => {nativeRelease.current(); latest.current.onEnter?.();}, []);
  const selection = useCallback(() => {
    const input = ref.current, start = (input?.selectionStart ?? 0) + 1, end = (input?.selectionEnd ?? 0) + 1;
    return input?.selectionDirection === "backward" ? {anchor: end, head: start} : {anchor: start, head: end};
  }, [ref]);
  const step = useCallback((redo: boolean) => {
    if (latest.current.readingFrame !== null) return;
    if (history.current) {if (redo) history.current.redo(); else history.current.undo();}
    else if (document && manager.current) replayLocalText(document, manager.current, redo, () => say({fact: TEXT_LIMIT}));
    latest.current.onSelectionChange?.(selection());
  }, [document, say, selection]);
  const admitTitle = useCallback((next: string) => {
    const doc = baseline.current;
    if (!doc || !document) return;
    const previous = doc.getText("title").toString();
    if (previous === next) return;
    const change = {kind: "title" as const, edits: [textReplacement(previous, next)]};
    const editingOrigin = history.current?.origin ?? origin.current;
    applying.current = true;
    try {
      if (history.current) history.current.admitText(doc, change);
      else admitDisplayedText(document, doc, editingOrigin, change, manager.current);
    } catch (error) {
      if (!(error instanceof CommandTooLargeError)) throw error;
      setValue(previous);
      if (ref.current) {
        ref.current.value = previous;
        setTitleSelection(ref.current, beforeSelection.current.anchor - 1, beforeSelection.current.head - 1);
      }
      latest.current.say({fact: TEXT_LIMIT}); return;
    } finally {applying.current = false;}
    const at = selection();
    history.current?.record({selectionBefore: beforeSelection.current, selectionAfter: at});
    beforeSelection.current = at;
    setValue(next);
  }, [document, ref, selection]);
  useLayoutEffect(() => {
    if (!document) return;
    const doc = new Y.Doc();
    Y.applyUpdate(doc, Y.encodeStateAsUpdate(document.doc));
    baseline.current = doc;
    const shared = suppliedHistory ?? null;
    history.current = shared;
    const release = shared?.retain() ?? (() => undefined);
    manager.current = shared ? null : new Y.UndoManager(document.doc.getText("title"), {trackedOrigins: new Set([origin.current])});
    setValue(doc.getText("title").toString());
    const receive = () => {
      if (composing.current || applying.current) return;
      const text = doc.getText("title"), input = ref.current;
      const pending = pendingSelection.current;
      const waiting = pending && pending.input === input && pending.intent === inputIntent.current ? pending : null;
      const at = selection();
      const anchor = Y.createRelativePositionFromTypeIndex(text, Math.min(text.length, waiting?.anchor ?? at.anchor - 1));
      const head = Y.createRelativePositionFromTypeIndex(text, Math.min(text.length, waiting?.head ?? at.head - 1));
      Y.applyUpdate(doc, Y.encodeStateAsUpdate(document.doc, Y.encodeStateVector(doc)));
      const next = text.toString();
      pendingSelection.current = null;
      if (input && input.ownerDocument.activeElement === input) {
        const a = Y.createAbsolutePositionFromRelativePosition(anchor, doc)?.index ?? 0;
        const b = Y.createAbsolutePositionFromRelativePosition(head, doc)?.index ?? a;
        if (input.value === next) setTitleSelection(input, a, b);
        else pendingSelection.current = {input, anchor: a, head: b, intent: inputIntent.current};
      }
      setValue(next);
      if (input?.value === next) latest.current.onSelectionChange?.(selection());
    };
    const update = () => {if (latest.current.readingFrame === null) receive();};
    refresh.current = receive;
    const finish = (event: CompositionEvent) => {
      if (nativeMark.current?.end === null) nativeMark.current.end = event.timeStamp;
      queueMicrotask(() => {
        if (baseline.current !== doc || nativeMark.current?.end === null) return;
        const settled = composing.current ? input?.value : undefined;
        composing.current = false;
        if (settled !== undefined) admitTitle(settled);
        update(); shared?.boundary(); manager.current?.stopCapturing();
      });
    };
    document.doc.on("update", update);
    const input = ref.current;
    input?.addEventListener("compositionend", finish);
    return () => {
      input?.removeEventListener("compositionend", finish); document.doc.off("update", update);
      composing.current = false; nativeMark.current = null; confirmingReturn.current = false;
      refresh.current = null; history.current = null; release(); baseline.current = null; manager.current?.clear(); manager.current?.destroy(); manager.current = null; doc.destroy();
    };
  }, [document, ref, suppliedHistory, selection, admitTitle]);
  useLayoutEffect(() => {
    const previous = previousFrame.current; previousFrame.current = readingFrame;
    // Entry keeps what is displayed; an admitted continuation or departure
    // advances this same baseline without opening another reader or query.
    if (readingFrame === null || previous !== null && previous !== readingFrame) refresh.current?.();
  }, [readingFrame]);
  useLayoutEffect(() => {
    if (composing.current) return;
    const pending = pendingSelection.current; pendingSelection.current = null;
    if (pending && pending.intent === inputIntent.current && ref.current === pending.input && pending.input.ownerDocument.activeElement === pending.input)
      setTitleSelection(pending.input, pending.anchor, pending.head);
    latest.current.onSelectionChange?.(selection());
  }, [value, ref, selection, readingFrame]);
  useLayoutEffect(() => {
    const input = ref.current;
    if (!input) return;
    let retired = false;
    const release = () => {
      if (retired) return;
      nativeFlight.current = false;
      if (!composing.current) latest.current.onSelectionChange?.(selection());
    };
    nativeRelease.current = release;
    const begin = (event: Event) => {
      if (event instanceof KeyboardEvent) {
        if (["Shift", "Control", "Meta", "Alt", "AltGraph"].includes(event.key)) return;
        const markedEnter = isCompletedMarkEnter(nativeMark.current, event);
        confirmingReturn.current = markedEnter || event.key === "Enter" && (composing.current || event.isComposing || event.keyCode === 229);
        if (markedEnter) nativeMark.current = null;
      }
      nativeFlight.current = true;
      queueMicrotask(() => {if (event.defaultPrevented) release();});
    };
    const beforeInput = (event: Event) => {
      if (!(event instanceof InputEvent) || !latest.current.editable || latest.current.readingFrame !== null) return;
      const line = event.inputType === "insertParagraph" || event.inputType === "insertLineBreak";
      if (event.isComposing || composing.current || line && confirmingReturn.current) {
        if (line && event.cancelable) event.preventDefault();
        return;
      }
      inputIntent.current++;
      beforeSelection.current = selection();
      if (!event.cancelable) return;
      if (line) {event.preventDefault(); enter();}
      else if (event.inputType === "historyUndo" || event.inputType === "historyRedo") {event.preventDefault(); step(event.inputType === "historyRedo");}
      else if (input.value.length === 0 && latest.current.structuralKeys?.emptyDelete && (event.inputType === "deleteContentBackward" || event.inputType === "deleteContentForward")) {
        event.preventDefault(); latest.current.structuralKeys.emptyDelete(event.inputType === "deleteContentBackward" ? "backward" : "forward");
      }
    };
    const endKey = (event: KeyboardEvent) => {if (event.key === "Enter") confirmingReturn.current = false; release();};
    const blur = () => {nativeMark.current = null; confirmingReturn.current = false; release();};
    input.addEventListener("keydown", begin, true); input.addEventListener("beforeinput", begin, true);
    input.addEventListener("keyup", endKey); input.addEventListener("blur", blur);
    input.addEventListener("beforeinput", beforeInput);
    return () => {
      retired = true;
      nativeRelease.current = () => undefined;
      input.removeEventListener("keydown", begin, true); input.removeEventListener("beforeinput", begin, true);
      input.removeEventListener("keyup", endKey); input.removeEventListener("blur", blur);
      input.removeEventListener("beforeinput", beforeInput); nativeFlight.current = false;
    };
  }, [document, ref, selection, step, enter]);
  useLayoutEffect(() => {
    if (!document || !ref.current) return;
    const handle: TextEditorHandle = {
      encodedBytes: () => baseline.current ? Y.encodeStateAsUpdate(baseline.current).byteLength : 0,
      readText: () => ref.current?.value ?? "",
      readSelection: () => selection(),
      settleNativeInput: () => !composing.current && !nativeFlight.current && !applying.current && pendingSelection.current === null && ref.current?.value === baseline.current?.getText("title").toString(),
      captureSelection: () => {
        const at = selection(), text = (baseline.current ?? document.doc).getText("title");
        const anchor = Y.createRelativePositionFromTypeIndex(text, Math.min(text.length, at.anchor - 1));
        const head = Y.createRelativePositionFromTypeIndex(text, Math.min(text.length, at.head - 1));
        return target => ({anchor: (Y.createAbsolutePositionFromRelativePosition(anchor, target.doc)?.index ?? at.anchor - 1) + 1, head: (Y.createAbsolutePositionFromRelativePosition(head, target.doc)?.index ?? at.head - 1) + 1});
      },
      focus: (requested, preventScroll) => {
        const at = typeof requested === "function" ? requested(document) : requested, input = ref.current;
        if (!input) return;
        const text = (baseline.current ?? document.doc).getText("title").toString();
        const a = at === "end" ? text.length : Math.max(0, Math.min(text.length, at.anchor - 1)), b = at === "end" ? a : Math.max(0, Math.min(text.length, at.head - 1));
        input.focus({preventScroll}); setTitleSelection(input, a, b);
        if (input.value !== text) pendingSelection.current = {input, anchor: a, head: b, intent: inputIntent.current};
      },
      canArrange: () => latest.current.readingFrame === null && !composing.current && !nativeFlight.current && !applying.current && pendingSelection.current === null && ref.current?.value === baseline.current?.getText("title").toString(),
      localHistory: command => {
        if (!handle.canArrange()) return {enabled: false, execute: () => undefined};
        if (latest.current.suppliedHistory) return null;
        return {enabled: (command === "undo" ? manager.current?.undoStack.length ?? 0 : manager.current?.redoStack.length ?? 0) > 0, execute: () => step(command === "redo")};
      },
    };
    latest.current.onEditorReady?.(handle);
    return () => latest.current.onEditorReady?.(null);
  }, [document, ref, selection, step]);
  if (error !== null && !isAuthoredStorageFailure(error)) throw error;
  return <>
    <Textarea bare className={styles.title} autoGrow={{minRows: 1, maxRows: 6}} ref={ref} value={value} readOnly={readingFrame !== null} aria-label={label} aria-describedby={error === null ? undefined : failureId} placeholder={placeholder} disabled={!editable || !document}
    style={atRisk ? {caretColor: "var(--danger)"} : undefined}
    onPointerDown={() => {inputIntent.current++;}}
    onInput={() => {const release = nativeRelease.current; queueMicrotask(release);}}
    onSelect={() => {
      inputIntent.current++;
      if (composing.current) return;
      const at = selection(); beforeSelection.current = at; onSelectionChange?.(at);
    }}
    onFocus={() => onSelectionChange?.(selection())}
    onBlur={() => {history.current?.boundary(); manager.current?.stopCapturing();}}
    onCompositionStart={({nativeEvent}) => {
      if (nativeMark.current?.end === null && !nativeEvent.isTrusted) return;
      nativeMark.current = nativeEvent.isTrusted ? {start: nativeEvent.timeStamp, end: null} : null;
      confirmingReturn.current = false; composing.current = true; beforeSelection.current = selection();
      history.current?.boundary(); manager.current?.stopCapturing(); onSelectionChange?.(selection());
    }}
    onChange={event => {
      const next = event.target.value;
      if (composing.current) setValue(next);
      else {admitTitle(next); onSelectionChange?.(selection());}
    }} onKeyDown={event => {
      inputIntent.current++;
      if (confirmingReturn.current || event.nativeEvent.isComposing || composing.current || event.keyCode === 229) return;
      if (readingFrame !== null && event.key !== "Escape") return;
      const command = outlineStructuralCommand(event, platform);
      if (command && structuralKeys) {event.preventDefault(); if (command === "indent") structuralKeys.indent?.(); else if (command === "outdent") structuralKeys.outdent?.(); else structuralKeys.move?.(command === "move_up" ? "up" : "down"); return;}
      if (event.key === "Escape" && structuralKeys?.selectBlock) {event.preventDefault(); structuralKeys.selectBlock(); return;}
      if (event.key === "Escape" && !structuralKeys) {event.preventDefault(); event.currentTarget.blur(); return;}
      if (value.length === 0 && structuralKeys?.emptyDelete && (event.key === "Backspace" || event.key === "Delete")) {event.preventDefault(); structuralKeys.emptyDelete(event.key === "Backspace" ? "backward" : "forward"); return;}
      const historyCommand = outlineHistoryCommand(event, platform);
      if (historyCommand) {event.preventDefault(); step(historyCommand === "redo");}
      else if (event.key === "Enter") {event.preventDefault(); if (!event.repeat) enter();}
    }}/>
    {error === null ? null : <Field id={failureId} line={{fact: "couldn’t open this page’s title on this device."}} verbs={[{label: "retry", commandKey: "RetryPageTitle", run: retry, busy: pending}]}/>}
  </>;
}
