"use client";
/** Saved notes reuse the existing contextual formatting, references and attachment
 * UI. Supplied history joins the containing outline; standalone surfaces own theirs. */
import { useEffect, useLayoutEffect, useState } from "react";
import { useIndexRowWindow } from "@/lib/collections/indexRowWindow";
import * as Y from "yjs";
import { bodyInline, readBody } from "@nexus/authored/documents";
import type { WritingDocument } from "@/lib/notes/runtime";
import { useWordsAtRisk } from "@/lib/notes/hooks";
import type { EditorHistory } from "@/lib/notes/structure";
import { admitDisplayedText, replayLocalText, TEXT_LIMIT } from "@/lib/notes/textAdmission";
import { useOutcome } from "@/components/feedback/Feedback";
import type { NoteInspection, StructuralKeys, NoteEditorHandle, NoteEditorProps } from "./NoteEditor";
import NoteEditor from "./NoteEditor";
export default function AuthoredNoteEditor({ document, label, editable = true, allowTaskPrefix = true, onSplit, onJoin, history, structuralKeys, inspection, reference, focus, onSelectionChange, onEditorReady, onAttachmentActiveChange, onLinkInputActiveChange, embedding }: {
  onAttachmentActiveChange?: NoteEditorProps["onAttachmentActiveChange"]; onLinkInputActiveChange?: NoteEditorProps["onLinkInputActiveChange"];
  embedding?: NoteEditorProps["embedding"];
  focus?: NoteEditorProps["focus"]; onSelectionChange?: NoteEditorProps["onSelectionChange"]; onEditorReady?: (editor: NoteEditorHandle | null) => void;
  reference?: import("@/lib/resourceGraph/useReferenceInput").ReferenceInputHost | null;
  document: WritingDocument; label: string; editable?: boolean; allowTaskPrefix?: boolean;
  onSplit?: (displayed: import("@/lib/notes/editorTypes").DisplayedSplit) => void; onJoin?: (direction:"backward"|"forward",displayed:Promise<import("@/lib/notes/runtime").WritingSnapshot>) => void;
  history?: EditorHistory; structuralKeys?: StructuralKeys; inspection?: NoteInspection | null;
}) {
  const row = useIndexRowWindow();
  useLayoutEffect(() => {
    if (!row) return;
    let release: (() => void) | null = null;
    const update = () => {
      if (document.hasPendingEdits()) release ??= row.pin();
      else {release?.(); release = null;}
    };
    const unsubscribe = document.subscribePendingEdits(update); update();
    return () => {unsubscribe(); release?.();};
  }, [document, row]);
  const [body, setBody] = useState(() => readBody(document.doc));
  const [own,setOwn]=useState<{document:WritingDocument;origin:symbol;manager:Y.UndoManager}|null>(null);
  useEffect(()=>{
    if(history)return;
    const origin=Symbol("note occurrence typing");
    const manager=new Y.UndoManager([document.doc.getXmlFragment("body"),bodyInline(document.doc)],{trackedOrigins:new Set([origin]),captureTimeout:500});
    setOwn({document,origin,manager});
    return()=>{manager.clear();manager.destroy();};
  },[document,history]);
  useEffect(() => history?.retain(), [history]);
  useEffect(() => {
    const update = () => setBody(readBody(document.doc));
    document.doc.on("update", update); update();
    return () => document.doc.off("update", update);
  }, [document]);
  const wordsAtRisk = useWordsAtRisk([document.ref]);
  const {say} = useOutcome();
  if(!history && own?.document!==document)return null;
  const step = (redo: boolean) => replayLocalText(document, own!.manager, redo, () => say({fact: TEXT_LIMIT}));
  return <NoteEditor wordsAtRisk={wordsAtRisk} embedding={embedding} focus={focus} onAttachmentActiveChange={onAttachmentActiveChange} onLinkInputActiveChange={onLinkInputActiveChange} onSelectionChange={onSelectionChange} onEditorReady={onEditorReady} reference={reference} writing={{document, admitText: history?.admitText ?? ((baseline, write) => admitDisplayedText(document, baseline, own!.origin, write, own!.manager))}} body={body} revision={0} editorKey={document.ref}
    containingNoteRef={document.ref} inspection={inspection} label={label} editable={editable}
    history={history ?? { undo: () => step(false), redo: () => step(true), boundary: () => own!.manager.stopCapturing() }}
    keys={{ ...structuralKeys, ...(allowTaskPrefix && document.ref.startsWith("note_block:") && history?.taskPrefix ? {taskPrefix:history.taskPrefix} : {}), ...(onSplit ? { split: (_left,_right,displayed) => {if(!displayed)throw new Error("bound note split requires its displayed baseline");onSplit(displayed);} } : {}), ...(onJoin ? { join: direction => onJoin(direction,document.capture()) } : {}) }}
    onEdit={edit => history?.record(edit)} />;
}
