"use client";
import { CommandTooLargeError, HighlightCaptureRefusal } from "@nexus/authored/types";
import { ExcerptCaptureError, excerptTextParts } from "@nexus/authored/excerpt";

// A visit retains one annotation-or-question draft. An owned interaction freezes
// its initial native range; leaving before that revokes capture, not writing.
// Explicit refinement rolls back to the accepted passage. Existing highlight
// bodies have their own bound editor; this draft then owns questions.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import * as Y from "yjs";
import {encodeBytes, hydrateNote, readBody} from "@nexus/authored/documents";
import {applyDraftBody} from "@/lib/notes/editorBinding";
import {annotationWorkOwners} from "@/lib/notes/highlightAnnotationWork";
import { noteEditorAttachmentOwnerId } from "@/components/notes/NoteEditor";
import { useResourceDraft } from "@/lib/resourceGraph/useResourceDraft";
import { useWorkGuard } from "@/lib/unsavedWork";
import type { Line } from "@/components/feedback/stage";
import { useOutcome } from "@/components/feedback/Feedback";
import { useActionRuntime } from "@/lib/actions/ResourceActionsProvider";
import { requirePaneRuntime, usePaneRuntime } from "@/lib/panes/paneRuntime";
import { isNavigationAttention, NAVIGATION_ATTENTION_EVENTS } from "@/lib/ui/eventTarget";
import { getInteractionGeneration, getInteractionOwner } from "@/lib/ui/overlay";
import { useServerValue, type Visit } from "@/lib/api/serverState";
import { convertReaderQuestion } from "@nexus/authored/markdown";
import { useChatSelection } from "@/lib/chat/selectionMemory";
import { captureReaderQuote, launchReaderChat } from "@/lib/chat/readerIntent";
import { type Catalog } from "@/lib/chat/wire";
import { createRandomId } from "@/lib/createRandomId";
import { rejectedSelectionFact, useReaderState, type DraftAnchor, type Mark, type Passage, type SelectionCapture, type SelectionEvent, type SelectionNotice } from "@/lib/documentReader/DocumentReader";
import type { Reader } from "@/lib/documentReader/runtime";
import { type HighlightColor } from "@/lib/documentReader/model";
import { captureSelection, citeReaderCapture, createHighlight, recolorHighlight, type SourceLabel, type Capture, type ReaderAnnotation } from "@/lib/documentReader/annotations";
import { keepColour, stickyColour } from "@/lib/documentReader/stickyColour";
import { LocalCommitError, isAuthoredStorageFailure, type LocalCommit } from "@/lib/notes/runtime";
import { useCardNotice, useLocalWorkHistory } from "@/lib/notes/work";
import { captureCard, createLink, prepareTarget, type CardAnswer } from "@/lib/resourceGraph/links";
import type { ReferenceInputHost } from "@/lib/resourceGraph/useReferenceInput";
import { bodyHasContent, emptyBody } from "@nexus/authored/body";
import { useAuthoredQuery, useWritingRuntime } from "@/lib/notes/hooks";
import { HeldCitationRefusal, useOfferHeld } from "@/lib/passage/held";
import { definePaneVisitDataKey, usePaneVisitIdentity } from "@/lib/workspace/paneReturnMemento";
import type { MediaAnnotations } from "./annotations";
import { emptyDraftHistory, recordDraftEdit, samePassage, selectionAnnotationOccurrence, type ComposerDraft, type DraftIssue, type NoteEdit } from "./selectionDrafts";

const CATALOG_VISIT = definePaneVisitDataKey<Visit<Catalog>>("Reader.ChatCatalog");
type Opening = { id: string; draftId: string; focus: boolean; ownsFocus: boolean; serial: number };
type Refinement = { id: string; draftId: string; identity: string; candidate: SelectionEvent | null; explicit: boolean; inputHeld: boolean };
type SelectionSubject = { readonly id: string; readonly capture: SelectionCapture };
type Command =
  | { kind: "Save" }
  | { kind: "Ensure" }
  | { kind: "Highlight"; color: HighlightColor; picked: boolean; onMarked?: (id: string, passage: Passage) => void }
  | { kind: "Card" };
export type Settled =
  | { kind: "Done"; id: string }
  | { kind: "Refused"; line: Line }
  | { kind: "Held" };

export const SOURCE_CHANGED: Line = { fact: "the text changed.", reason: "your words are kept." };
const HIGHLIGHT_DELETED: Line = { fact: "this highlight was deleted.", reason: "your words are kept." };

export function useSelectionComposer(input: {
  reader: Reader;
  mediaId: string;
  annotations: MediaAnnotations;
  /** The literal label this host knows for a capture's source, if any. */
  sourceLabel: (sourceRef: string) => SourceLabel | null;
  active: boolean;
  isMobile: boolean;
  canQuote: boolean;
  boundsActive: boolean;
  onError: (error: unknown, title: string, retry?: () => Promise<unknown>) => void;
}) {
  const { reader, mediaId, annotations, sourceLabel, active, isMobile, onError } = input;
  const memory = useChatSelection();
  const guard = useWorkGuard();
  const visitId = usePaneVisitIdentity();
  const { ctx } = useActionRuntime();
  const pane = requirePaneRuntime(usePaneRuntime(), "useSelectionComposer");
  const writing = useWritingRuntime();
  const {history: cardHistory, error: historyError} = useLocalWorkHistory();
  const cardAdded = useCardNotice();
  const {say: onRefused} = useOutcome();
  const catalogRead = useServerValue({ ...memory.catalog, visit: CATALOG_VISIT });
  const refreshCatalog = catalogRead.status === "ready" && !catalogRead.error ? () => catalogRead.revalidate() : catalogRead.refetch;
  const retained = useResourceDraft<ComposerDraft | null>("Reader.SelectionComposer", () => null,
    entry => ({changed: entry !== null && (entry.operation !== null || bodyHasContent(entry.body) || entry.referenceActive || entry.linkInputActive), unconfirmed: false, stopsBrowserWork: entry?.attachmentActive ?? false}));
  const {read, set, owner: draftOwner} = retained;
  const store = useMemo(() => ({
    put: (entry: ComposerDraft) => set(entry),
    remove: (id: string) => set(entry => entry?.id === id ? null : entry),
    update: (id: string, change: (entry: ComposerDraft) => ComposerDraft) => set(entry => entry?.id === id ? change(entry) : entry),
  }), [set]);
  const get = (id: string) => { const entry = read(); return entry?.id === id ? entry : null; };
  const publication = useReaderState(reader, state => state.document.status === "ready" ? state.document.doc.identity : null);
  const [refinement, setRefinement] = useState<Refinement | null>(null);
  const refining = useRef<Refinement | null>(null);
  const selectionActivation = useRef<SelectionSubject | null>(null);
  const showRefinement = useCallback((next: Refinement | null) => { refining.current = next; setRefinement(next); }, []);
  const cancelReselection = useCallback(() => {
    const session = refining.current;
    selectionActivation.current = null;
    showRefinement(null);
    if (session && !session.explicit) set(entry => {
      if (entry?.id !== session.draftId) return entry;
      if (!bodyHasContent(entry.body) && !entry.referenceActive && !entry.linkInputActive && !entry.attachmentActive && !entry.operation) return null;
      return {...entry, capture: null, issue: {kind: "Capture", line: {fact: "select the passage again.", reason: "your words are kept."}}};
    });
  }, [set, showRefinement]);
  const reselection = refinement?.explicit ? refinement : null;
  const [opening, setOpening] = useState<Opening | null>(() => retained.value
    ? {id: createRandomId(), draftId: retained.value.id, focus: false, ownsFocus: false, serial: 0} : null);
  const current = useRef<Opening | null>(opening);
  const interaction = useRef<string | null>(opening?.id ?? null);
  const serial = useRef(0);
  const attention = useRef(0);
  const activeRef = useRef(active);
  activeRef.current = active;
  const show = useCallback((next: Opening | null) => {
    current.current = next; interaction.current = next?.id ?? null; setOpening(next);
  }, []);
  useEffect(() => { cancelReselection(); }, [active, publication, isMobile, cancelReselection]);
  useEffect(() => {
    const entry = read();
    if (publication && entry?.highlightId === null && entry.passage.identity !== publication) {
      store.update(entry.id, value => value.issue?.kind === "Source" ? value : {...value, issue: {kind: "Source", line: SOURCE_CHANGED}});
    }
  }, [publication, read, store]);
  useEffect(() => {
    const retire = () => { if (document.visibilityState === "hidden") cancelReselection(); };
    document.addEventListener("visibilitychange", retire);
    window.addEventListener("blur", cancelReselection);
    return () => { document.removeEventListener("visibilitychange", retire); window.removeEventListener("blur", cancelReselection); };
  }, [cancelReselection]);
  useEffect(() => () => { cancelReselection(); current.current = null; interaction.current = null; activeRef.current = false; }, [cancelReselection]);
  useEffect(() => {
    const moved = (event: Event) => {
      const opened = current.current;
      if (!opened) return;
      if (event.type === "pointerdown" && event.target instanceof Element && event.target.closest("[data-passive-tooltip]")) return;
      if (event.type === "focusin" || event.type === "blur") attention.current++;
      const inside = event.target instanceof Element && event.target.closest("[data-selection-composer]") !== null;
      if (opened.focus || opened.ownsFocus !== inside) show({ ...opened, focus: false, ownsFocus: inside });
    };
    const attended = (event: Event) => {
      if (event.target instanceof Element && event.target.closest("[data-passive-tooltip]")) return;
      if (isNavigationAttention(event)) attention.current++;
    };
    for (const event of NAVIGATION_ATTENTION_EVENTS) window.addEventListener(event, attended, { capture: true, passive: true });
    document.addEventListener("focusin", moved);
    const blurred = () => { if (current.current) attention.current++; };
    document.addEventListener("focusout", blurred);
    document.addEventListener("pointerdown", moved, true);
    window.addEventListener("blur", moved);
    return () => { for (const event of NAVIGATION_ATTENTION_EVENTS) window.removeEventListener(event, attended, true); document.removeEventListener("focusin", moved); document.removeEventListener("focusout", blurred); document.removeEventListener("pointerdown", moved, true); window.removeEventListener("blur", moved); };
  }, [show]);

  const draft = active && opening && retained.value?.id === opening.draftId ? retained.value : null;
  const copyAnnotation = draft?.highlightId ? annotations.annotation(draft.highlightId) : null;
  const copyRead = useAuthoredQuery(copyAnnotation ? { kind: "excerpt", ref: copyAnnotation.ref, reading_ref: copyAnnotation.readingRef } : null);
  const copyResource = copyRead.data?.rows[0]?.resource;
  const fullCopyText = useMemo(() => copyResource?.excerpt?.kind === "content" ? excerptTextParts(copyResource.excerpt.body).exact : null, [copyResource]);
  const copyQuote = draft?.highlightId ? copyResource?.capture_revision === copyAnnotation?.projection.capture_revision && copyResource?.excerpt?.kind === "content" ? fullCopyText : null : draft?.passage.quote ?? null;
  const copyUnavailable = draft?.highlightId && copyQuote === null ? copyRead.error ? "couldn’t load this passage." : copyRead.data ? "this passage isn’t in this reading." : "loading the passage." : copyQuote?.trim() ? null : "this highlight has no text to copy.";
  const firstNoteAbandon = useRef<(() => void) | null>(null);
  const protectFirstNote = useCallback((abandon: (() => void) | null) => { firstNoteAbandon.current = abandon; }, []);
  const owners = useCallback((entry: ComposerDraft) => ({scopes: [], ownerIds: [draftOwner,
    noteEditorAttachmentOwnerId(visitId, `reader-draft:${entry.id}`),
    ...(entry.bodyRole === "question" && entry.highlightId !== null
      ? annotationWorkOwners(visitId, selectionAnnotationOccurrence(entry.highlightId)) : []),
  ]}), [draftOwner, visitId]);
  const canAbandon = () => {
    const entry = read();
    if (entry && !guard.confirmLoss(owners(entry))) return false;
    firstNoteAbandon.current?.();
    return true;
  };
  const close = useCallback((id: string | null) => {
    if (id === null) return;
    store.remove(id);
    if (current.current?.draftId === id) show(null);
    if (refining.current?.draftId === id) cancelReselection();
  }, [store, show, cancelReselection]);
  const release = (openingId?: string) => {
    const entry = read();
    if (!entry || (openingId !== undefined && current.current?.id !== openingId) ||
        refining.current || input.boundsActive || entry.operation || guard.hasWork(owners(entry))) return false;
    close(entry.id);
    return true;
  };

  const annotationState = useSyncExternalStore(annotations.subscribe, annotations.getState, annotations.getState);
  const seen = useRef(new Set<string>());
  const deleted = useRef<string | null>(null);
  const markIsGone = useCallback((id: string) => deleted.current === id ||
    (seen.current.has(id) && annotations.getState().local.status === "ready" && !annotations.annotation(id)), [annotations]);
  const loseMark = useCallback((entry: ComposerDraft) => {
    if (entry.operation) return;
    if (!guard.hasWork(owners(entry))) close(entry.id);
    else if (entry.issue?.kind !== "Orphaned") store.update(entry.id, value => ({...value, issue: {kind: "Orphaned", line: HIGHLIGHT_DELETED}}));
  }, [close, guard, owners, store]);
  useEffect(() => {
    if (annotationState.local.status !== "ready") return;
    for (const annotation of annotationState.local.annotations) seen.current.add(annotation.id);
    const entry = read();
    if (entry?.highlightId && markIsGone(entry.highlightId)) loseMark(entry);
  }, [annotationState, retained.value?.operation, loseMark, markIsGone, read]);

  // Opening fixes the exact capture before any command; commands reuse that frozen target.
  const prepare = (selected: ComposerDraft["passage"], highlightId: string | null, carried: ComposerDraft | null): ComposerDraft => {
    // pdf captures carry the command-only `exact`; the passage keeps the visual anchor.
    const passage: ComposerDraft["passage"] = { identity: selected.identity, quote: selected.quote, excerpt: selected.excerpt, excerpt_start: selected.excerpt_start, excerpt_end: selected.excerpt_end,
      anchor: selected.anchor.kind === "text"
        ? { kind: "text", unit: selected.anchor.unit, start: selected.anchor.start, end: selected.anchor.end }
        : { kind: "pdf", page: selected.anchor.page, quads: selected.anchor.quads },
    };
    const held = read();
    const existing = !carried && held && (highlightId ? held.highlightId === highlightId : held.highlightId === null && samePassage(held.passage, passage)) ? held : null;
    if (existing) {
      if (highlightId && !samePassage(existing.passage, passage)) {
        const updated = { ...existing, passage: { ...passage, quote: existing.passage.quote } };
        store.put(updated);
        return updated;
      }
      return existing;
    }
    const shown = reader.getState().document;
    const annotation = highlightId ? annotations.annotation(highlightId) : null;
    if (annotation) seen.current.add(annotation.id);
    const anchor: DraftAnchor = passage.anchor.kind === "pdf" ? { ...passage.anchor, exact: selected.quote } : passage.anchor;
    let capture: Capture | null = null;
    let refused = false;
    if (!highlightId && shown.status === "ready" && shown.doc.identity === passage.identity) {
      try { capture = captureSelection(shown.doc, mediaId, anchor, selected.excerpt, selected.excerpt_start, selected.excerpt_end); }
      catch (error) { if (error instanceof ExcerptCaptureError) refused = true; else throw error; }
    }
    const entry: ComposerDraft = {
      id: carried?.id ?? createRandomId(), passage: annotation ? { ...passage, quote: "" } : passage,
      capture, highlightId, color: carried?.color ?? annotation?.color ?? stickyColour(ctx.accountId), bodyRole: carried?.bodyRole ?? (highlightId ? "question" : "annotation_or_question"), annotationBase: carried?.annotationBase ?? null,
      body: carried?.body ?? emptyBody(), revision: (carried?.revision ?? -1) + 1, selection: carried?.selection ?? null, history: carried?.history ?? emptyDraftHistory(),
      operation: null, issue: highlightId || capture ? null : { kind: "Capture", line: { fact: refused ? "nexus can’t capture some text in this passage." : "couldn’t capture this passage.", reason: "your words are kept." } },
      referenceActive: false, linkInputActive: false, attachmentActive: false,
      sourceMediaId: mediaId,
    };
    store.put(entry);
    return entry;
  };
  const open = (passage: ComposerDraft["passage"], highlightId: string | null, focus: boolean, carried: ComposerDraft | null) => {
    const previous = read();
    const replacing = previous && carried === null && !(highlightId ? previous.highlightId === highlightId
      : previous.highlightId === null && samePassage(previous.passage, passage));
    if (replacing && !canAbandon()) return false;
    memory.enter();
    refreshCatalog();
    const prepared = prepare(passage, highlightId, carried);
    const opened = current.current;
    show({ id: opened?.draftId === prepared.id ? opened.id : createRandomId(), draftId: prepared.id, focus, ownsFocus: focus, serial: ++serial.current });
    return true;
  };

  const highlightDeleted = useCallback((id: string) => {
    const entry = read();
    if (entry?.highlightId !== id) return;
    deleted.current = id;
    loseMark(entry);
  }, [read, loseMark]);

  const currentSource = (capture: SelectionCapture) => {
    const shown = reader.getState().document;
    return activeRef.current && isMobile && document.visibilityState !== "hidden" && shown.status === "ready" &&
      shown.doc.identity === capture.identity && reader.measureBounds() !== null;
  };
  const selectionCurrent = (subject: SelectionSubject) => selectionActivation.current === subject &&
    refining.current?.id === subject.id && currentSource(subject.capture);
  const captureRefinement = (): SelectionSubject | null => {
    const session = refining.current;
    if (!session || session.inputHeld) return null;
    const capture = reader.captureSelection();
    if (!capture || capture.kind !== "Captured" || capture.identity !== session.identity || !currentSource(capture)) {
      selectionActivation.current = null;
      showRefinement({...session, candidate: capture});
      return null;
    }
    const subject = {id: session.id, capture};
    selectionActivation.current = subject;
    showRefinement({...session, candidate: capture});
    return subject;
  };
  /** Freeze before focus changes the native range; commands read this same retained value. */
  const prepareInteraction = () => {
    const session = refining.current;
    if (input.boundsActive) return false;
    if (!session) return true;
    if (session.explicit || session.inputHeld) return false;
    const entry = get(session.draftId);
    const fresh = reader.captureSelection();
    const held = selectionActivation.current;
    const capture = fresh?.kind === "Captured" ? fresh
      : fresh === null && held && selectionCurrent(held) ? held.capture : null;
    if (!entry || !capture || capture.identity !== session.identity || !currentSource(capture)) {
      selectionActivation.current = null;
      showRefinement({...session, candidate: fresh});
      return false;
    }
    prepare(capture, null, entry);
    selectionActivation.current = null;
    showRefinement(null);
    return true;
  };
  const observeSelection = (notice: SelectionNotice) => {
    if (!activeRef.current || !isMobile) return;
    const next = notice.selection;
    const session = refining.current;
    if (!session) {
      if (notice.kind !== "Admitted" || !next || next.kind !== "Captured" || !currentSource(next)) return;
      if (!open(next, null, false, null)) return;
      showRefinement({id: createRandomId(), draftId: read()!.id, identity: next.identity, candidate: next, explicit: false, inputHeld: false});
      return;
    }
    const inputHeld = notice.kind === "Observed" ? notice.inputHeld : session.inputHeld;
    const held = selectionActivation.current;
    // A control's own focus may collapse its range after the pre-focus capture.
    if (notice.kind === "Observed" && held && !inputHeld && (next === null || next.kind === "Captured" &&
      samePassage(held.capture, next) && held.capture.quote === next.quote)) return;
    if (notice.kind === "Observed" && !session.explicit && !held && !next && !inputHeld) {
      cancelReselection();
      return;
    }
    selectionActivation.current = null;
    showRefinement({...session, candidate: next, inputHeld});
  };
  const selectionDocument = reader.getState().document;
  const selectionBlocked = input.boundsActive ? "apply or cancel the selection first." : refinement === null ? null
    : refinement.explicit ? "apply or cancel the selection first."
      : refinement.candidate === null ? "select a passage first."
        : refinement.candidate.kind === "Rejected" ? rejectedSelectionFact(refinement.candidate.reason, selectionDocument.status === "ready" ? selectionDocument.doc : null)
          : refinement.inputHeld ? "finish adjusting the selection." : null;

  const cardAnswer = (entry: ComposerDraft, id: string, annotation: ReaderAnnotation | null): CardAnswer | null => {
    if (annotation) {
      const revision = annotation.projection.capture_revision;
      return revision ? {kind: "highlight", ref: annotation.ref, revision} : null;
    }
    const capture = entry.capture;
    return capture ? {kind: "selection", id, capture, color: entry.color, source: sourceLabel(capture.sourceRef)} : null;
  };

  /** One local command for the opened draft; the input stays until its commit is durable. */
  const submit = async (command: Command, opened: Opening | null): Promise<Settled> => {
    const refuse = (fact: string): Settled => ({kind: "Refused", line: {fact}});
    if (!prepareInteraction()) return refuse(selectionBlocked ?? "select a passage first.");
    const entry = opened && get(opened.draftId);
    if (!opened || !entry) return refuse("select a passage first.");
    if (entry.operation) return refuse("the last action is still running.");
    if (entry.attachmentActive) return refuse("finish the attachment first.");
    if (entry.linkInputActive) return refuse("finish the link first.");
    if (entry.referenceActive) return refuse("finish the reference first.");
    if (entry.issue) return entry.issue.kind === "Failed" ? refuse("retry saving first.") : {kind: "Refused", line: entry.issue.line};
    if (command.kind === "Save" && entry.bodyRole === "question") return refuse("open its note.");
    if (command.kind === "Card" && !bodyHasContent(entry.body)) return refuse("write a question first.");
    const annotation = entry.highlightId ? annotations.annotation(entry.highlightId) : null;
    if (entry.highlightId && !annotation) return refuse(markIsGone(entry.highlightId) ? HIGHLIGHT_DELETED.fact : "loading the passage.");
    const shown = reader.getState().document;
    const capture = entry.capture;
    if (!annotation && (!capture || shown.status !== "ready" || shown.doc.identity !== entry.passage.identity)) {
      store.update(entry.id, value => ({ ...value, issue: { kind: "Source", line: SOURCE_CHANGED } }));
      return {kind: "Refused", line: SOURCE_CHANGED};
    }
    const submitted = entry;
    const id = submitted.highlightId ?? crypto.randomUUID();
    const answer = command.kind === "Card" ? cardAnswer(submitted, id, annotation) : null;
    if (command.kind === "Card" && !cardHistory) return refuse("opening local writing.");
    if (command.kind === "Card" && !answer) return refuse("select the passage again.");
    const admitCard = cardHistory && answer ? () => captureCard(cardHistory, answer, submitted.body) : null;
    const captureSource = capture ? sourceLabel(capture.sourceRef) : null;
    const consumeWords = command.kind === "Save" || command.kind === "Card";
    const operation = {id: createRandomId(), kind: command.kind};
    const note = command.kind === "Save" && bodyHasContent(submitted.body) ? submitted.body : null;
    const focusIntent = () => ({ openingId: opened.id, attention: attention.current, layer: getInteractionOwner(), generation: getInteractionGeneration() });
    let intent: ReturnType<typeof focusIntent> | null = consumeWords ? focusIntent() : null;
    let createdBody: string | null = null;
    let failed: Extract<DraftIssue, {kind: "Failed"}> | null = null;
    let undoCard: (() => boolean) | null = null;
    const unchanged = (value: ComposerDraft) => value.revision === submitted.revision &&
      !value.referenceActive && !value.linkInputActive && !value.attachmentActive;
    const endOperation = (issue: DraftIssue | null) => store.update(entry.id, value =>
      value.operation?.id === operation.id ? {...value, operation: null, issue} : value);
    const refuseCapture = (error: HighlightCaptureRefusal): Line => {
      const value = get(entry.id);
      if (value && (value.operation?.id === operation.id || failed !== null && value.issue === failed)) {
        store.update(entry.id, value => ({...value, operation: null, issue: null}));
        if (error.reason === "Deleted") highlightDeleted(id);
      }
      return error.reason === "Deleted" ? HIGHLIGHT_DELETED : {fact: error.message};
    };
    const finish = (receipt?: LocalCommit): Settled => {
      const created = receipt?.change.resources.find(resource => resource.ref === `highlight:${id}`);
      if (!annotation) {
        if (created?.kind !== "highlight" || created.body_update === null) throw new Error("highlight creation receipt has no permanent body");
        createdBody = created.body_update;
      }
      const done = {kind: "Done", id} as const;
      if (ctx.sessionSignal().aborted) return done;
      if (command.kind === "Highlight" && command.picked) keepColour(ctx.accountId, command.color);
      if (undoCard) cardAdded(undoCard);
      const value = get(entry.id);
      if (!value) return done;
      if (submitted.highlightId && markIsGone(submitted.highlightId)) {
        endOperation(null);
        const remaining = get(entry.id);
        if (remaining) loseMark(remaining);
        return done;
      }
      const consume = consumeWords && unchanged(value);
      const complete = consume && current.current?.id === opened.id && current.current.draftId === entry.id;
      const restoreFocus = complete && !isMobile && intent !== null && activeRef.current &&
        current.current?.id === intent.openingId &&
        attention.current === intent.attention && getInteractionOwner() === intent.layer && getInteractionGeneration() === intent.generation;
      store.update(entry.id, value => ({ ...value, highlightId: id, capture: null, annotationBase: createdBody ?? value.annotationBase,
        ...(command.kind === "Highlight" && value.color === submitted.color ? {color: command.color} : {}),
        operation: value.operation?.id === operation.id ? null : value.operation,
        issue: failed !== null && value.issue === failed ? null : value.issue,
        ...(consume ? { body: emptyBody(), revision: value.revision + 1, selection: null, history: emptyDraftHistory() } : {}) }));
      if (complete && release(opened.id) && restoreFocus) reader.focusSource();
      if (!annotation && command.kind === "Highlight") command.onMarked?.(id, submitted.passage);
      return done;
    };
    const attempt = async (): Promise<Settled> => {
      store.update(entry.id, value => ({...value, operation}));
      try {
        if (admitCard) {
          const admitted = await admitCard();
          undoCard = admitted.undo;
          return finish(await admitted.result);
        }
        if (!annotation && capture) return finish(await createHighlight(writing, {id, capture,
          color: command.kind === "Highlight" ? command.color : submitted.color, annotation: note, source: captureSource}));
        if (!annotation) throw new Error("the passage command has no capture");
        if (command.kind === "Highlight") {
          if (annotation.color !== command.color) await recolorHighlight(writing, annotation, command.color);
        } else if (command.kind === "Save" && note) {
          if (submitted.annotationBase === null) throw new Error("a materialized selection has no annotation baseline");
          const clone = hydrateNote(submitted.annotationBase);
          const vector = Y.encodeStateVector(clone);
          let delta: Uint8Array;
          try {
            applyDraftBody(clone, readBody(clone), note);
            delta = Y.encodeStateAsUpdate(clone, vector);
            createdBody = encodeBytes(Y.encodeStateAsUpdate(clone));
          } finally {clone.destroy();}
          await writing.writeHighlightBody(annotation.ref, note, delta);
        }

        return finish();
      } catch (error) {
        if (ctx.sessionSignal().aborted) return {kind: "Held"};
        if (error instanceof CommandTooLargeError) {
          const line = {fact: "this passage is too long to save."};
          endOperation({kind: "Capacity", line});
          return {kind: "Refused", line};
        }
        if (error instanceof HighlightCaptureRefusal) return {kind: "Refused", line: refuseCapture(error)};
        const retrying = () => {
          const value = get(entry.id);
          if (!value || value.issue !== failed || value.operation) return false;
          intent = consumeWords && current.current?.id === opened.id && activeRef.current && unchanged(value) ? focusIntent() : null;
          return true;
        };
        if (error instanceof LocalCommitError) {
          intent = null;
          failed = {kind: "Failed", phase: "Commit", occurrence: error.occurrence, retry: () => {
            if (!retrying()) return null;
            store.update(entry.id, value => ({...value, operation}));
            return error.retry().catch(error => {
              intent = null;
              if (!(error instanceof HighlightCaptureRefusal)) endOperation(failed);
              throw error;
            });
          }};
          endOperation(failed);
          void error.completion.then(finish, error => {
            if (!(error instanceof HighlightCaptureRefusal)) return;
            const line = refuseCapture(error);
            if (activeRef.current) onRefused(line);
          }).catch(error => onError(error, "couldn’t save the passage."));
        } else if (isAuthoredStorageFailure(error)) {
          failed = {kind: "Failed", phase: "Preparation", attempt: (failed?.phase === "Preparation" ? failed.attempt : 0) + 1, retry: () => {
            if (retrying()) void attempt().then(result => {if (result.kind === "Refused") onRefused(result.line);});
          }};
          endOperation(failed);
        } else {
          endOperation(null);
          onError(error, command.kind === "Card" ? "couldn’t save the card." : "couldn’t save the highlight.");
        }
        return {kind: "Held"};
      }
    };
    return attempt();
  };

  const quoteFor = (entry: ComposerDraft) => {
    const shown = reader.getState().document;
    if (shown.status !== "ready" || !activeRef.current ||
      entry.highlightId === null && shown.doc.identity !== entry.passage.identity) return null;
    // The render snapshot is the row the user saw; a later lookup cannot authorize it.
    const annotation = entry.highlightId ? copyAnnotation : null;
    if (entry.highlightId && annotation?.id !== entry.highlightId) return null;
    return captureReaderQuote({ scope: {kind: "media", media_id: mediaId}, capture: entry.capture, annotation });
  };
  const transferringChat = useRef(false);
  const sendChat = (gloss?: string): Line | null => {
    if (!input.canQuote) return { fact: "asking isn’t available here." };
    if (transferringChat.current) return { fact: "the last action is still running." };
    if (!prepareInteraction()) return { fact: "select a passage first." };
    const opened = current.current;
    const entry = opened && get(opened.draftId);
    if (!opened || !entry) return { fact: "select a passage first." };
    if (entry.operation) return { fact: "the last action is still running." };
    if (entry.issue) return "line" in entry.issue ? entry.issue.line : { fact: "retry saving first." };
    let text = gloss;
    if (text === undefined) {
      if (entry.attachmentActive) return { fact: "finish the attachment first." };
      if (entry.linkInputActive) return { fact: "finish the link first." };
      if (entry.referenceActive) return { fact: "finish the reference first." };
      const question = convertReaderQuestion(entry.body);
      if (question.kind === "Unsupported") return { fact: "images and embeds can’t be sent from here." };
      text = question.kind === "Blank" ? "" : question.content;
    }
    if ([...text].length > 20_000) return { fact: "this question is too long.", reason: "the limit is 20,000 characters." };
    const quote = quoteFor(entry);
    if (!quote) return { fact: "select the passage again.", reason: "your words are kept." };
    transferringChat.current = true;
    try {
      const result = launchReaderChat({ ctx, guard, originPaneId: pane.paneId, question: text, quote, catalog: catalogRead,
        readSelection: memory.fresh, onUnavailable: "Refuse" });
      if (result.kind === "Cancelled") return { fact: "asking isn’t available here." };
      if (result.kind === "Refused") return { fact: result.reason };
      if (gloss === undefined && get(entry.id)?.revision === entry.revision) {
        store.update(entry.id, value => ({ ...value, body: emptyBody(), revision: value.revision + 1, selection: null, history: emptyDraftHistory() }));
        release(opened.id);
      }
      return null;
    } finally { transferringChat.current = false; }
  };
  const latestAsk = useRef(sendChat);
  latestAsk.current = sendChat;
  useOfferHeld(pane.paneId, active && draft ? () => {
    if (!prepareInteraction()) return null;
    const opened = current.current;
    const entry = opened && get(opened.draftId);
    if (!opened || !entry || entry.issue?.kind === "Orphaned") return null;
    const mark = entry.highlightId ? annotations.annotation(entry.highlightId) : null;
    const capture = entry.capture;
    const text = mark?.selection.quote_exact ?? capture?.selection.quote_exact;
    const sourceRef = mark?.sourceRef ?? capture?.sourceRef;
    if (!sourceRef || !text) return null;
    const source = sourceLabel(sourceRef);
    const changed = () => {
      if (mark) {
        const currentMark = annotations.annotation(mark.id);
        if (!currentMark) return HIGHLIGHT_DELETED;
        if (currentMark.projection.capture_revision !== mark.projection.capture_revision) return SOURCE_CHANGED;
      }
      const live = read();
      return current.current?.id === opened.id && live && live.highlightId === entry.highlightId &&
        samePassage(live.passage, entry.passage) ? null : { fact: "select the passage again.", reason: "your words are kept." };
    };
    return {
      kind: "Passage", text, source: source?.label ?? null,
      cite: mark || capture?.passage ? async runtime => {
        const issue = changed();
        if (issue) throw new HeldCitationRefusal(issue);
        if (mark) return { ref: mark.ref, intents: [] };
        if (!capture) throw new Error("a passage citation requires its capture");
        return citeReaderCapture(runtime, capture, source);
      } : null,
      ask(gloss) {
        return changed() ?? latestAsk.current(gloss);
      },
    };
  } : null);
  const restoreHistoryFocus = () => {
    if (current.current?.ownsFocus) show({ ...current.current, focus: true, serial: ++serial.current });
  };
  const hidden = retained.value?.id !== draft?.id && retained.value?.issue?.kind === "Failed" && retained.value.issue.phase === "Preparation" ? retained.value : null;
  if (historyError) throw historyError;
  return {
    protectFirstNote,
    draft, opening, copyQuote, copyUnavailable, prepareInteraction, selectionBlocked,
    passageStillShown(openingId: string, observed: Pick<ComposerDraft, "id" | "highlightId" | "passage">) {
      const entry = get(observed.id);
      return activeRef.current && current.current?.id === openingId && entry !== null
        && entry.highlightId === observed.highlightId && samePassage(entry.passage, observed.passage)
        && entry.passage.quote === observed.passage.quote;
    },
    release,
    cardAvailable: cardHistory !== null,
    canAsk: input.canQuote,
    hiddenPreparationFailures: hidden && hidden.issue?.kind === "Failed" && hidden.issue.phase === "Preparation"
      ? [{id: hidden.id, issue: hidden.issue, busy: hidden.operation !== null, text: bodyHasContent(hidden.body) ? hidden.body.body_text : null}] : [],
    annotation: copyAnnotation,
    reselection, cancelReselection,
    mobileSelection: refinement?.candidate?.kind === "Captured" ? {id: refinement.id, capture: refinement.candidate} : null,
    selectionVisible: refinement !== null && refinement.candidate?.kind === "Captured" && !refinement.inputHeld,
    observeSelection,
    captureSelection: captureRefinement,
    selectionCurrent,
    ownSelectionFocus(subject: SelectionSubject) {
      const session = refining.current;
      if (!session || session.id !== subject.id || session.inputHeld || session.candidate?.kind !== "Captured" ||
        !samePassage(session.candidate, subject.capture) || session.candidate.quote !== subject.capture.quote || !currentSource(subject.capture)) return false;
      selectionActivation.current = subject;
      return true;
    },
    cancelSelectionActivation() {
      selectionActivation.current = null;
      const session = refining.current;
      if (session) showRefinement({...session, candidate: reader.captureSelection()});
    },
    reselect() {
      const shown = reader.getState().document;
      const entry = read();
      if (!entry || entry.highlightId !== null || entry.operation || shown.status !== "ready") return;
      showRefinement({id: createRandomId(), draftId: entry.id, identity: shown.doc.identity, candidate: null, explicit: true, inputHeld: false});
      selectionActivation.current = null;
      reader.focusSource();
    },
    applyReselection(capture: SelectionCapture) {
      const selected = refining.current, previous = selected && get(selected.draftId);
      const shown = reader.getState().document;
      if (!selected?.explicit || !previous || previous.highlightId !== null || !activeRef.current || shown.status !== "ready" ||
        capture.identity !== selected.identity || shown.doc.identity !== selected.identity) return;
      prepare(capture, null, previous);
      cancelReselection();
      if (!isMobile && current.current) show({...current.current, focus: true, serial: ++serial.current});
    },
    boundHighlight(id: string, capture: SelectionCapture) {
      const entry = read();
      if (entry?.highlightId !== id) return;
      const passage: ComposerDraft["passage"] = {identity: capture.identity, quote: "", excerpt: null, excerpt_start: null, excerpt_end: null,
        anchor: capture.anchor.kind === "text" ? capture.anchor : {kind: "pdf", page: capture.anchor.page, quads: capture.anchor.quads}};
      store.update(entry.id, value => ({...value, passage, revision: value.revision + 1}));
    },
    /** A reference typed in the composer links the passage's highlight to its target. */
    reference(): ReferenceInputHost | null {
      if (!draft || !writing) return null;
      const id = draft.id;
      return { source_ref: draft.highlightId ? `highlight:${draft.highlightId}` : null, replacement: null, label: "selected passage",
        onActiveChange(referencing) { store.update(id, entry => entry.referenceActive === referencing ? entry : { ...entry, referenceActive: referencing }); },
        onSelected(target, item) {
          store.update(id, entry => ({ ...entry, referenceActive: false }));
          // a captured passage target materializes its own binding in the same command as the link.
          void submit({kind: "Ensure"}, current.current).then(async result => {
            if (result.kind === "Refused") onRefused(result.line);
            if (result.kind !== "Done") return;
            const link = async () => {
              const prepared = await prepareTarget(writing, target);
              await createLink(writing, {source_ref: `highlight:${result.id}`, target_ref: prepared.ref, source_label: null,
                target_label: target.kind === "resource" ? item.label : null, after: null, prelude: prepared.intents});
            };
            await link().catch(error => onError(error, "couldn’t link the passage.", link));
          })
            .catch((error: unknown) => {
              if (!(error instanceof LocalCommitError)) onError(error, "couldn’t link the passage.");
            });
        } };
    },
    activePassage: active && draft && (draft.capture !== null || draft.highlightId !== null) && refinement === null && !input.boundsActive ? draft.passage : null,
    select(capture: SelectionCapture) {
      const selected = refining.current;
      const previous = selected?.identity === capture.identity ? get(selected.draftId) ?? null : null;
      cancelReselection();
      return open(capture, null, !isMobile && capture.input !== "touch", previous);
    },
    activate(mark: Mark, identity: string, focus = true) {
      cancelReselection();
      return open({ identity, anchor: mark.anchor, quote: "", excerpt: null, excerpt_start: null, excerpt_end: null }, mark.id, !isMobile && focus, null);
    },
    highlightDeleted,
    dismiss(reason?: "escape") {
      if (!canAbandon()) return false;
      const returnFocus = current.current?.ownsFocus;
      const id = read()?.id;
      close(id ?? null);
      if (reason === "escape" && activeRef.current && returnFocus) reader.focusSource();
      return true;
    },
    attachmentActive(attached: boolean) {
      if (draft) store.update(draft.id, entry => entry.attachmentActive === attached ? entry : { ...entry, attachmentActive: attached });
    },
    linkInputActive(active: boolean) {
      if (draft) store.update(draft.id, entry => entry.linkInputActive === active ? entry : { ...entry, linkInputActive: active });
    },
    compositionStart() { if (draft) store.update(draft.id, entry => ({ ...entry, revision: entry.revision + 1 })); },
    edit(edit: NoteEdit) {
      if (draft) store.update(draft.id, (entry) => ({ ...entry, body: edit.after, revision: entry.revision + 1,
        selection: edit.selectionAfter, issue: entry.issue?.kind === "Capacity" ? null : entry.issue, history: recordDraftEdit(entry.history, edit) }));
    },
    selection(selection: NoteEdit["selectionAfter"]) { if (draft) store.update(draft.id, (entry) => ({ ...entry, selection })); },
    historyBoundary() { if (draft) store.update(draft.id, (entry) => ({ ...entry, history: { ...entry.history, group: entry.history.group + 1 } })); },
    undo() {
      if (!draft) return;
      store.update(draft.id, (entry) => { const edit = entry.history.undo.at(-1); return edit ? { ...entry, body: edit.before, selection: edit.selectionBefore, revision: entry.revision + 1, issue: entry.issue?.kind === "Capacity" ? null : entry.issue,
        history: { undo: entry.history.undo.slice(0, -1), redo: [...entry.history.redo, edit], group: entry.history.group + 1 } } : entry; });
      restoreHistoryFocus();
    },
    redo() {
      if (!draft) return;
      store.update(draft.id, (entry) => { const edit = entry.history.redo.at(-1); return edit ? { ...entry, body: edit.after, selection: edit.selectionAfter, revision: entry.revision + 1, issue: entry.issue?.kind === "Capacity" ? null : entry.issue,
        history: { undo: [...entry.history.undo, edit], redo: entry.history.redo.slice(0, -1), group: entry.history.group + 1 } } : entry; });
      restoreHistoryFocus();
    },
    clear() {
      const entry = read();
      if (!entry || !bodyHasContent(entry.body)) return;
      store.update(entry.id, value => ({...value, body: emptyBody(), revision: value.revision + 1, selection: null, history: emptyDraftHistory(),
        issue: value.issue?.kind === "Capacity" ? null : value.issue}));
      if (entry.issue?.kind === "Orphaned") release();
    },
    save: () => submit({kind: "Save"}, current.current),
    card: () => submit({kind: "Card"}, current.current),
    sendChat,
    highlight(color: HighlightColor, picked = false, onMarked?: (id: string, passage: Passage) => void) {
      return submit({kind: "Highlight", color, picked, onMarked}, current.current);
    },
    async ensure(): Promise<{ id: string; isCurrent: () => boolean } | null> {
      const opened = current.current;
      const result = await submit({kind: "Ensure"}, opened);
      if (result.kind === "Refused") onRefused(result.line);
      return result.kind === "Done" && opened ? {id: result.id, isCurrent: () => activeRef.current && interaction.current === opened.id} : null;
    },
  };
}

export type SelectionComposer = ReturnType<typeof useSelectionComposer>;
