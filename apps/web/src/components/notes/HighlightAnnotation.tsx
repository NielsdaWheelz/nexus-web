"use client";

/** Outline annotations bind their permanent body from the first keystroke.
 * Explicit-save reader composers retain their submitted opening clone. */
import {useCallback, useEffect, useLayoutEffect, useRef, useState} from "react";
import * as Y from "yjs";
import {bodyHasContent, emptyBody, noteBodySchema, rawBodyText, type NoteBody} from "@nexus/authored/body";
import type {EditorHistory} from "@/lib/notes/structure";
import {admitDisplayedText, replayLocalText, TEXT_LIMIT} from "@/lib/notes/textAdmission";
import type {LocalCommit, WritingDocument} from "@/lib/notes/runtime";
import type {OutlineAnnotationCapability} from "@/lib/notes/outlineController";
import type {FocusSelection} from "@/lib/notes/editorTypes";
import {bodyInline, readBody} from "@nexus/authored/documents";
import {assertNever} from "@/lib/assertNever";
import Button from "@/components/ui/Button";
import Dialog from "@/components/ui/Dialog";
import {useCopyFeedback} from "@/components/ui/useCopyFeedback";
import {Announcement} from "@/components/feedback/Announcement";
import {useOutcome} from "@/components/feedback/Feedback";
import type {Line} from "@/components/feedback/stage";
import {Fact} from "@/components/feedback/Fact";
import AuthoredReadFailure from "./AuthoredReadFailure";
import {useWritingDocument, useWritingRuntime} from "@/lib/notes/hooks";
import {applyDraftBody} from "@/lib/notes/editorBinding";
import {useEditorDraft} from "@/lib/notes/editorHost";
import {annotationDraftName, annotationInputName} from "@/lib/notes/highlightAnnotationWork";
import {LocalCommitError, isAuthoredStorageFailure} from "@/lib/notes/runtime";
import {useWorkGuard} from "@/lib/unsavedWork";
import {getInteractionGeneration, interactionOwnedElsewhere, ownsOverlayFocus, useInteractionOwner} from "@/lib/ui/overlay";
import {usePointerGesture} from "@/lib/ui/pointerGesture";
import {createLink, prepareLink, prepareTarget, LinkInputRefusal, type LinkTarget} from "@/lib/resourceGraph/links";
import {ClipboardWriteUnavailableError} from "@/lib/ui/copyText";
import {CommandTooLargeError, HighlightCaptureRefusal, type ResourceProjection} from "@nexus/authored/types";
import BoundNoteEditor from "./BoundNoteEditor";
import NoteEditor, {type NoteEditorHandle, type NoteInspection} from "./NoteEditor";
import styles from "./HighlightAnnotation.module.css";

type NoteFailure = {occurrence: object; retry(): Promise<LocalCommit> | null};
type NoteCommit =
  | {state: "Saving"}
  | {state: "Retained"; failure: NoteFailure; busy: boolean};
type Draft = {commit: NoteCommit | null; doc: Y.Doc; vector: Uint8Array; body: NoteBody; revision: number; reference: boolean; hyperlink: boolean; attachment: boolean; links: {target: LinkTarget; label: string}[]};
export type FirstNote = {changed: boolean; abandon(): void; copy: (() => void) | null}
  & ({state: "Draft"; save(): Line | null} | NoteCommit);
const risk = (value: Draft | null) => ({changed: value !== null && (value.commit !== null || bodyHasContent(value.body) || value.reference || value.hyperlink || value.links.length > 0), unconfirmed: false, stopsBrowserWork: value?.attachment === true});
type Props = {
  onWorkOwners?: (owners: readonly string[]) => void;
  /** The host's read of the highlight; null is read and absent, so hosts mount this only once their read has data. */
  resource: ResourceProjection | null;
  /** The host has come to rest: a bodied annotation may open its document. */
  rest?: boolean;
  highlightRef: string; occurrenceKey: string; editable?: boolean; offerBlank?: boolean; focusRequest?: number | null; onFocused?: () => void;
  mayFocus?: () => boolean; inspection?: NoteInspection | null; onEditorReady?: (handle: NoteEditorHandle | null) => void;
  /** Omission selects the explicit-save reader composer; null is a preparing outline. */
  outline?: OutlineAnnotationCapability | null;
  onPrepareOutline?: () => void;
  hostCommits?: {
    draft(value: FirstNote | null): void;
    submit(): void;
    saved(): void;
    deleted(): void;
  };
};
export default function HighlightAnnotation(props: Props) {
  return props.outline === undefined ? <AnnotationComposer {...props}/> : <InlineAnnotation {...props} outline={props.outline}/>;
}
function AnnotationComposer({highlightRef, resource, rest = true, occurrenceKey, editable = true, offerBlank = true, focusRequest = null, onFocused, inspection = null, onEditorReady, mayFocus, onWorkOwners, hostCommits}: Props) {
  const writing = useWritingRuntime();
  const owned = useRef<string | null>(null);
  if (resource?.authored_by_viewer && resource.kind === "highlight") owned.current = highlightRef;
  const draft = useEditorDraft<Draft | null>(annotationDraftName(occurrenceKey), () => null, risk);
  const [editing, setEditing] = useState(false);
  // a click before the document opened; the effect below finishes it.
  const [asked, setAsked] = useState(false);
  const hasBody = resource?.body_pm_json !== null && resource?.body_pm_json !== undefined;
  // a blank row opens no document until asked; opening is one way, so emptying never closes it.
  const wanted = hostCommits !== undefined || asked || focusRequest !== null || draft.value !== null || (hasBody || editing) && rest;
  const opening = useRef(false); opening.current ||= wanted;
  const opened = useWritingDocument(editable && owned.current === highlightRef && opening.current ? highlightRef : null);
  const guard = useWorkGuard();
  const {say} = useOutcome();
  const [history, setHistory] = useState<{document: WritingDocument; value: EditorHistory} | null>(null);
  useEffect(() => {
    const document = opened.document;
    if (!document) return;
    const origin = Symbol("highlight annotation occurrence");
    const manager = new Y.UndoManager([document.doc.getXmlFragment("body"), bodyInline(document.doc)], {trackedOrigins: new Set([origin]), captureTimeout: 500});
    const step = (redo: boolean) => replayLocalText(document, manager, redo, () => say({fact: TEXT_LIMIT}));
    setHistory({document, value: {origin, admitText: (baseline, edit) => admitDisplayedText(document, baseline, origin, edit, manager),
      retain: document.retain, undo: () => step(false), redo: () => step(true), boundary: () => manager.stopCapturing(), record: () => {}}});
    return () => {manager.clear(); manager.destroy();};
  }, [opened.document, say]);
  const ownHistory = history?.document === opened.document ? history.value : null;
  const input = useEditorDraft(annotationInputName(occurrenceKey), () => ({reference: false, hyperlink: false, attachment: false}), value => ({changed: value.reference || value.hyperlink, unconfirmed: false, stopsBrowserWork: value.attachment}));
  useLayoutEffect(() => {
    onWorkOwners?.([draft.owner, input.owner]);
    return () => onWorkOwners?.([]);
  }, [onWorkOwners, draft.owner, input.owner]);
  const [defect, setDefect] = useState<{error: unknown} | null>(null);
  const [manualCopy, setManualCopy] = useState<string | null>(null);
  const copied = useCopyFeedback(occurrenceKey);
  const editor = useRef<NoteEditorHandle | null>(null);
  const pendingFocus = useRef<({kind: "Internal"; generation: number} | {kind: "External"; highlightRef: string; token: number; generation: number}) | null>(null);
  const consumed = useRef<{highlightRef: string; token: number} | null>(null);
  const value = draft.value;
  const readDraft = draft.read, setDraft = draft.set;
  const section = useRef<HTMLElement>(null);
  const within = (target: EventTarget | null) => target instanceof Node && section.current?.contains(target) === true;
  const settle = useRef<(next: EventTarget | null) => void>(() => {});
  // No `within`: the field's own press counts too, because one that light-dismisses a held
  // menu closes it at pointerdown, before focus is back in the field.
  const {active} = usePointerGesture({enabled: value === null && editing && !hasBody, onComplete: () => settle.current(null)});
  const interaction = useInteractionOwner();
  settle.current = next => {
    const doc = opened.document?.doc, current = input.read();
    if (hasBody || !doc || active() || interactionOwnedElsewhere(section.current) || current.reference || current.hyperlink || current.attachment) return;
    if (within(next) || within(document.activeElement)) return;
    if (editor.current?.settleNativeInput() === false) return;
    if (!bodyHasContent(readBody(doc))) setEditing(false);
  };
  const open = input.value.reference || input.value.hyperlink || input.value.attachment;
  useEffect(() => {
    if (hasBody) {setEditing(true); return;}
    const doc = opened.document?.doc, update = () => settle.current(null);
    update(); doc?.on("update", update);
    return () => doc?.off("update", update);
  }, [hasBody, open, interaction, opened.document]);
  const begin = useCallback(() => {
    if (!opened.document || readDraft() !== null) return;
    pendingFocus.current ??= {kind: "Internal", generation: getInteractionGeneration()};
    const doc = new Y.Doc();
    Y.applyUpdate(doc, Y.encodeStateAsUpdate(opened.document.doc));
    setDraft({commit: null, doc, vector: Y.encodeStateVector(doc), body: readBody(doc), revision: 0, reference: false, hyperlink: false, attachment: false, links: []});
  }, [opened.document, readDraft, setDraft]);
  // `begin` has no body guard, so this check keeps a stand-in click from becoming a composer.
  useEffect(() => {if (asked && opened.document) {setAsked(false); if (!hasBody && !editing) begin();}}, [asked, opened.document, hasBody, editing, begin]);
  const deliverFocus = useCallback((handle: NoteEditorHandle) => {
    const pending = pendingFocus.current;
    if (pending === null) return;
    pendingFocus.current = null;
    switch (pending.kind) {
      case "Internal": break;
      case "External":
        if (pending.highlightRef !== highlightRef || pending.token !== focusRequest) return;
        // focusing blurs the invoker, which may cancel this request at its host.
        consumed.current = {highlightRef: pending.highlightRef, token: pending.token};
        break;
      default: return assertNever(pending);
    }
    if (pending.generation === getInteractionGeneration() && (mayFocus?.() ?? true)) handle.focus("end");
    if (pending.kind === "External") onFocused?.();
  }, [highlightRef, focusRequest, mayFocus, onFocused]);
  useLayoutEffect(() => {
    const pending = pendingFocus.current;
    if (pending?.kind === "External" && (pending.highlightRef !== highlightRef || pending.token !== focusRequest)) pendingFocus.current = null;
    if (focusRequest === null || consumed.current?.highlightRef === highlightRef && consumed.current.token === focusRequest) return;
    if (pendingFocus.current?.kind !== "External" || pendingFocus.current.highlightRef !== highlightRef || pendingFocus.current.token !== focusRequest)
      pendingFocus.current = {kind: "External", highlightRef, token: focusRequest, generation: getInteractionGeneration()};
    if (hasBody || editing) setEditing(true); else begin();
    if (editor.current) deliverFocus(editor.current);
  }, [highlightRef, focusRequest, hasBody, editing, begin, deliverFocus]);
  const ready = useCallback((handle: NoteEditorHandle | null) => {
    editor.current = handle; onEditorReady?.(handle);
    if (handle) deliverFocus(handle);
  }, [onEditorReady, deliverFocus]);
  const copyText = () => {
    const body = draft.read()?.body ?? (opened.document ? readBody(opened.document.doc) : null);
    return body ? rawBodyText(noteBodySchema.nodeFromJSON(body.body_pm_json)) : "";
  };
  const copyWriting = () => {
    void copied.copy(copyText()).then(() => setManualCopy(null), (error: unknown) => {
      if (error instanceof ClipboardWriteUnavailableError) setManualCopy(copyText());
      else setDefect({error});
    });
  };
  const link = (target: LinkTarget, label: string) => {
    if (!writing) return;
    let pending = false;
    let retract = () => {};
    const attempt = () => {
      if (pending) return;
      pending = true;
      void prepareTarget(writing, target).then(prepared => createLink(writing, {source_ref: highlightRef, target_ref: prepared.ref,
        source_label: null, target_label: label, after: null, prelude: prepared.intents})).then(() => retract(), (error: unknown) => {
        // A failed local commit is words at risk: the account holds it.
        if (error instanceof LocalCommitError) retract();
        else if (error instanceof LinkInputRefusal) retract = say({fact: error.message});
        else if (isAuthoredStorageFailure(error)) retract = say({fact: "couldn’t link this annotation."}, [{label: "retry", commandKey: "RetryAnnotationLink", run: attempt}]);
        else setDefect({error});
      }).finally(() => {pending = false;});
    };
    attempt();
  };
  const abandon = () => {
    const current = readDraft();
    if (!current || current.commit !== null) return;
    current.doc.destroy();
    setDraft(null);
  };
  const cancel = () => {
    if (readDraft()?.commit === null && guard.confirmLoss({scopes: [], ownerIds: [draft.owner]})) abandon();
  };
  const save = (): Line | null => {
    const document = opened.document;
    if (!resource) return {fact: "this highlight is unavailable.", reason: "your writing is still here."};
    const commit = readDraft()?.commit;
    if (commit) return {fact: commit.state === "Retained" && !commit.busy ? "retry saving first." : "the last action is still running."};
    if (!document || !writing || !ownHistory || !editor.current) return {fact: "opening local writing."};
    if (!editor.current.settleNativeInput()) return {fact: "finish typing, then try again."};
    const submitted = readDraft();
    if (!submitted) return {fact: "open its note first."};
    if (submitted.attachment) return {fact: "finish the attachment first."};
    if (submitted.hyperlink) return {fact: "finish the link first."};
    if (submitted.reference) return {fact: "finish the reference first."};
    if (hostCommits && !bodyHasContent(submitted.body) && !submitted.links.length) return {fact: "write a note first."};
    const delta = Y.encodeStateAsUpdate(submitted.doc, submitted.vector), revision = submitted.revision;
    setDraft({...submitted, commit: {state: "Saving"}});
    const fail = (error: unknown) => {
      setDraft(current => current?.doc === submitted.doc ? {...current, commit: null} : current);
      if (hostCommits && error instanceof HighlightCaptureRefusal && error.reason === "Deleted") hostCommits.deleted();
      else if (hostCommits && error instanceof CommandTooLargeError) say({fact: "this passage is too long to save."});
      else setDefect({error});
    };
    const prepare = async () => {
      const intents = [];
      for (const link of submitted.links) {const target = await prepareTarget(writing, link.target); const prepared = await prepareLink(writing, {source_ref: highlightRef, target_ref: target.ref, source_label: null, target_label: link.label, after: null}); intents.push(...target.intents, ...prepared.intents);}
      return intents;
    };
    let result: Promise<LocalCommit>;
    try {
      if (hostCommits) result = writing.writeHighlightBody(highlightRef, submitted.body, delta, submitted.links.length ? prepare : undefined);
      else {
        const {origin} = ownHistory;
        ownHistory.boundary();
        result = writing.admitWriting({credit: null, existing: [{document, origin}], notes: [], mutate: () => {Y.applyUpdate(document.doc, delta, origin);}, prepare}).result;
        ownHistory.boundary();
      }
    } catch (error) {fail(error); return null;}
    const finish = () => {
      setEditing(bodyHasContent(readBody(document.doc)));
      const latest = readDraft();
      if (latest?.doc !== submitted.doc) return;
      if (latest.revision === revision) {
        latest.doc.destroy();
        setDraft(null);
        hostCommits?.saved();
      }
      else setDraft({...latest, commit: null});
    };
    void result.then(finish, (error: unknown) => {
      if (!(error instanceof LocalCommitError)) {fail(error); return;}
      const failure: NoteFailure = {occurrence: error.occurrence, retry() {
        const current = readDraft();
        const held = current?.commit;
        if (!current || held?.state !== "Retained" || held.failure !== failure || held.busy) return null;
        const retrying = {...held, busy: true};
        setDraft({...current, commit: retrying});
        return error.retry().catch(error => {
          setDraft(current => current?.commit === retrying ? {...current, commit: held} : current);
          throw error;
        });
      }};
      setDraft(current => current?.doc === submitted.doc ? {...current, commit: {state: "Retained", failure, busy: false}} : current);
      void error.completion.then(finish, error => {if (error instanceof HighlightCaptureRefusal) fail(error);});
    });
    return null;
  };
  const controls = useRef({save, abandon, copy: copyWriting});
  controls.current = {save, abandon, copy: copyWriting};
  const reportDraft = hostCommits?.draft, hasDraft = value !== null;
  const commit = value?.commit ?? null;
  const busy = commit?.state === "Saving" || commit?.busy === true;
  const {changed, stopsBrowserWork} = risk(value);
  const words = value !== null && bodyHasContent(value.body);
  useLayoutEffect(() => {
    if (!reportDraft || !hasDraft) return;
    const actions = {changed: changed || stopsBrowserWork, abandon: () => controls.current.abandon(),
      copy: words ? () => controls.current.copy() : null};
    reportDraft(commit === null ? {...actions, state: "Draft", save: () => controls.current.save()} : {...actions, ...commit});
    return () => reportDraft(null);
  }, [reportDraft, hasDraft, commit, changed, stopsBrowserWork, words]);
  if (defect) throw defect.error;
  // The host owns the projection read; a failed document open stays beside its annotation.
  const coldFailure = opened.error !== null ? opened : null;
  const feedback = <>
    {coldFailure ? <AuthoredReadFailure error={coldFailure.error} pending={coldFailure.pending} retry={coldFailure.retry} noun="this annotation"/> : null}
    {hostCommits && copied.occurrence ? <Announcement text="copied" level="Polite" occurrence={copied.occurrence}/> : null}
    <Dialog open={manualCopy !== null} title="copy text" onClose={() => setManualCopy(null)}>
      <p>select the text and copy it.</p><textarea readOnly value={manualCopy ?? ""} aria-label="annotation text"/>
    </Dialog>
  </>;
  if ((!resource?.authored_by_viewer || resource.kind !== "highlight") && value === null && !editing) return feedback;
  if (!offerBlank && !hasBody && !editing && value === null) return feedback;
  if (!editable) return <>{feedback}{resource?.body_pm_json ? <NoteEditor editorKey={`annotation-preview:${occurrenceKey}`} containingNoteRef={highlightRef} body={{body_pm_json: resource.body_pm_json, body_text: resource.body_text!}} revision={0} label="annotation" editable={false} history={null} onEdit={() => {}} atomicEmbeds/> : null}</>;
  return <section ref={section} aria-label="annotation" data-highlight-annotation={highlightRef} onBlur={event => settle.current(event.relatedTarget)}>
    {feedback}
    {!resource && (value || editing) ? <Fact line={{fact: "this highlight is unavailable.", reason: "your writing is still here."}}
      verbs={[{label: "copy text", commandKey: "CopyAnnotation", copied: copied.occurrence ?? undefined, run: copyWriting}]}/> : null}
    {value ? <>
      <NoteEditor editorKey={`annotation-draft:${occurrenceKey}`} containingNoteRef={highlightRef} body={value.body} revision={value.revision} label={hostCommits ? "note" : "annotation"} placeholder={hostCommits ? "note…" : "write an annotation…"} editable={value.commit === null} history={null}
        reference={{source_ref: highlightRef, replacement: null, label: "annotation", onActiveChange: reference => draft.set(current => current && {...current, reference}), onSelected: (target, item) => draft.set(current => current && {...current, reference: false, links: [...current.links, {target, label: item.label}], revision: current.revision + 1})}}
        onEditorReady={ready} onSave={() => queueMicrotask(hostCommits?.submit ?? save)} onEdit={edit => {const current = draft.read(); if (!current || current.commit !== null) return; applyDraftBody(current.doc, edit.before, edit.after); draft.set({...current, body: edit.after, revision: current.revision + 1});}}
        onLinkInputActiveChange={hyperlink => draft.set(current => current && {...current, hyperlink})}
        onAttachmentActiveChange={attachment => draft.set(current => current && {...current, attachment})}/>
      {!hostCommits ? <>
        <Button emphasis="strong" aria-busy={busy} disabled={!resource || value.commit !== null || value.reference || value.hyperlink || value.attachment} onClick={save}>save annotation</Button>
        <Button disabled={value.commit !== null} onClick={cancel}>cancel</Button>
      </> : null}
    </> : (hasBody || editing) && ownHistory ? <BoundNoteEditor noteRef={highlightRef} history={ownHistory} label={hostCommits ? "edit note" : "edit annotation"} editable={resource !== null} onAttachmentActiveChange={attachment => input.set(value => ({...value, attachment}))} onLinkInputActiveChange={hyperlink => input.set(value => ({...value, hyperlink}))} document={opened.document ?? undefined} onEditorReady={ready} inspection={inspection} reference={writing ? {source_ref: highlightRef, replacement: null, label: "annotation", onActiveChange: reference => input.set(value => ({...value, reference})), onSelected: (target, item) => link(target, item.label)} : null}/>
    : resource?.body_pm_json ? (
      // the bound editor's height at first commit, until its document opens. a click on it asks for the document,
      // and `ready` then places the caret. only a completed press counts: a touch that becomes a scroll never
      // clicks, so a flick across moving rows opens nothing. the preview's own links keep their press.
      <div onClick={event => {
        if (event.target instanceof Element && event.target.closest("a[href], button")) return;
        setAsked(true); pendingFocus.current ??= {kind: "Internal", generation: getInteractionGeneration()};
      }}>
        <NoteEditor editorKey={`annotation-preview:${occurrenceKey}`} containingNoteRef={highlightRef} body={{body_pm_json: resource.body_pm_json, body_text: resource.body_text!}} revision={0} label="annotation" editable={false} history={null} onEdit={() => {}}/>
      </div>
    ) : editing || hostCommits ? null : <Button onClick={() => opened.document ? begin() : setAsked(true)}>annotate</Button>}
  </section>;
}

function InlineAnnotation(props: Props & {outline: OutlineAnnotationCapability | null}) {
  const {highlightRef, resource, occurrenceKey, editable = true, focusRequest = null, outline, inspection, onWorkOwners} = props;
  const latest = useRef(props); latest.current = props;
  const [activation, setActivation] = useState(0);
  const owned = useRef<string | null>(null);
  if (resource?.authored_by_viewer && resource.kind === "highlight") owned.current = highlightRef;
  const opened = useWritingDocument(editable && owned.current === highlightRef && activation > 0 ? highlightRef : null);
  const section = useRef<HTMLElement>(null), preview = useRef<NoteEditorHandle | null>(null), editor = useRef<NoteEditorHandle | null>(null);
  const pendingFocus = useRef<{generation: number; token: number | null; selection: FocusSelection} | null>(null);
  const consumed = useRef<{ref: string; token: number} | null>(null);
  const input = useEditorDraft(`Highlight.Input:${occurrenceKey}`, () => ({reference: false, hyperlink: false, attachment: false}), value => ({changed: value.reference || value.hyperlink, unconfirmed: false, stopsBrowserWork: value.attachment}));
  useEffect(() => {onWorkOwners?.([input.owner]);}, [onWorkOwners, input.owner]);
  const [binding, setBinding] = useState<{document: WritingDocument; outline: OutlineAnnotationCapability; history: EditorHistory} | null>(null);
  useLayoutEffect(() => {
    if (!opened.document || !outline) return;
    const history = outline.editor(opened.document);
    if (!history) return;
    setBinding({document: opened.document, outline, history});
    return history.retain();
  }, [opened.document, outline, activation]);
  const history = binding?.document === opened.document && binding.outline === outline ? binding.history : null;
  const activate = useCallback((token: number | null = null) => {
    if (latest.current.editable === false) return;
    pendingFocus.current = {generation: getInteractionGeneration(), token, selection: token === null ? preview.current?.readSelection() ?? "end" : "end"};
    setActivation(value => value + 1);
    latest.current.onPrepareOutline?.();
  }, []);
  const deliver = useCallback((handle: NoteEditorHandle) => {
    const pending = pendingFocus.current;
    if (!pending) return;
    pendingFocus.current = null;
    const current = latest.current;
    if (pending.token !== null) {
      if (pending.token !== (current.focusRequest ?? null)) return;
      consumed.current = {ref: current.highlightRef, token: pending.token};
    }
    if (pending.generation === getInteractionGeneration() && (current.mayFocus?.() ?? true)) handle.focus(pending.selection);
    if (pending.token !== null) current.onFocused?.();
  }, []);
  const ready = useCallback((handle: NoteEditorHandle | null) => {
    editor.current = handle;
    latest.current.outline?.attach(handle ? {handle, visible: true,
      ownsFocus: () => section.current !== null && (section.current.contains(document.activeElement) || ownsOverlayFocus(section.current, document.activeElement)),
      reveal: () => activate()} : null);
    latest.current.onEditorReady?.(handle);
    if (handle) deliver(handle);
  }, [activate, deliver]);
  const previewReady = useCallback((handle: NoteEditorHandle | null) => {preview.current = handle;}, []);
  useEffect(() => {
    if (focusRequest === null || consumed.current?.ref === highlightRef && consumed.current.token === focusRequest) return;
    activate(focusRequest);
    if (editor.current) deliver(editor.current);
  }, [focusRequest, highlightRef, activate, deliver]);
  const body = resource?.body_pm_json ? {body_pm_json: resource.body_pm_json, body_text: resource.body_text!} : emptyBody();
  if ((!resource?.authored_by_viewer || resource.kind !== "highlight") && owned.current !== highlightRef) return null;
  if (!editable && !bodyHasContent(body)) return null;
  return <section ref={section} className={styles.inline} aria-label="annotation" data-highlight-annotation={highlightRef} onBlur={() => outline?.blur()}>
    <AuthoredReadFailure error={opened.error} pending={opened.pending} retry={opened.retry} noun="this annotation"/>
    {opened.document && history ? <BoundNoteEditor noteRef={highlightRef} document={opened.document} history={history} label="annotation" editable={editable && resource !== null}
      inspection={inspection} onEditorReady={ready} onSelectionChange={outline?.selection}
      onSplit={displayed => {void outline?.split(opened.document!, displayed);}}
      onAttachmentActiveChange={attachment => input.set(value => ({...value, attachment}))}
      onLinkInputActiveChange={hyperlink => input.set(value => ({...value, hyperlink}))}
      reference={outline ? {source_ref: highlightRef, replacement: null, label: "annotation",
        onActiveChange: reference => input.set(value => ({...value, reference})), onSelected: (target, item) => outline.link(target, item.label)} : null}/>
      : <div className={styles.target} tabIndex={editable ? 0 : undefined} onFocus={event => {
        if (editable && event.target === event.currentTarget && event.currentTarget.matches(":focus-visible")) activate();
      }} onClick={event => {
        if (!editable || event.target instanceof Element && event.target.closest("a[href], button") || window.getSelection()?.isCollapsed === false) return;
        activate();
      }}><NoteEditor editorKey={`annotation-preview:${occurrenceKey}`} containingNoteRef={highlightRef} body={body} revision={0}
        label="annotation" editable={false} history={null} onEdit={() => {}} onEditorReady={previewReady}/></div>}
  </section>;
}
