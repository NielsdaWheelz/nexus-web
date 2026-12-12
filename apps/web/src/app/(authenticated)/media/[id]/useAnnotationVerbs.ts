"use client";
import { ExcerptCaptureError } from "@nexus/authored/excerpt";
import { CommandTooLargeError, HighlightCaptureRefusal } from "@nexus/authored/types";

// What a reader does with a selection or a mark. A selection is not yet a
// resource: highlight, note and share create a new independent highlight and
// continue with it; overlapping or identical extents never reuse another one.
// Mobile selections open one retained composer; native ranges remain provisional
// until an owned interaction freezes them. A mark's verbs arrive as this pane visit's entry, claimed
// once its marks load. Resizing and relocation replace one highlight's whole
// selection capture locally; its identity, colour and notes stay.
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useOutcome } from "@/components/feedback/Feedback";
import type { Line, Retract, Verb, Verbs } from "@/components/feedback/stage";
import { handleUnauthenticatedApiError } from "@/lib/auth/UnauthenticatedApiBoundary";
import { createRandomId } from "@/lib/createRandomId";
import {
  rejectedSelectionFact,
  useReaderState,
  type FillMark,
  type Mark,
  type MarkEvent,
  type SelectionEvent,
  type SelectionCapture,
  type SelectionNotice,
} from "@/lib/documentReader/DocumentReader";
import { sameAnchor } from "@/lib/documentReader/anchors";
import { captureSelection, recolorHighlight, resizeHighlight, type SourceLabel, type Capture } from "@/lib/documentReader/annotations";
import { deleteResource } from "@/lib/resourceGraph/links";
import type { HighlightColor } from "@/lib/documentReader/model";

import { useWritingRuntime } from "@/lib/notes/hooks";
import { LocalCommitError, isAuthoredStorageFailure } from "@/lib/notes/runtime";
import { normalize } from "@nexus/authored/rules";
import { requirePaneRuntime, usePaneEntryDelivery, usePaneRuntime } from "@/lib/panes/paneRuntime";
import { useShareController } from "@/lib/sharing/controller";
import { anchoredShareOpenOptions } from "@/lib/sharing/openOptions";
import { resourceShareTarget } from "@/lib/sharing/targets";
import { useOverlay } from "@/lib/ui/overlay";
import type { Reader } from "@/lib/documentReader/runtime";
import { useSelectionComposer, type SelectionComposer } from "./useSelectionComposer";
import type { MediaAnnotations } from "./annotations";
import { samePassage } from "./selectionDrafts";

export interface MobileSelection {
  readonly id: string;
  readonly capture: SelectionCapture;
}

interface BoundsSession {
  readonly id: string;
  readonly highlightId: string;
  readonly identity: string;
  /** Where the new extent must fall: its text section, its pdf page, or (relocation) anywhere matching its quote. */
  readonly scope: { readonly kind: "unit"; readonly unit: string } | { readonly kind: "page"; readonly page: number } | { readonly kind: "quote" };
  readonly phase: "Selecting" | "Submitting";
  /** Replaces the prompt in the reader's lane until the next selection. */
  readonly issue: Line | null;
}

type MarkMenu = Omit<Extract<MarkEvent, { kind: "activate" }>, "marks"> & { readonly marks: readonly FillMark[] };

export interface AnnotationVerbs {
  readonly menu: MarkMenu | null;
  readonly composer: SelectionComposer;
  readonly focused: string | null;
  readonly hovered: string | null;
  /** Being recoloured from its menu. */
  readonly recolouring: string | null;
  /** A highlight whose attached notes the Evidence row should focus. */
  readonly noteEdit: { readonly id: string; readonly request: number } | null;
  annotate(id: string): void;
  readonly bounds: BoundsSession | null;
  cancelBounds(): void;
  editBounds(id: string): void;
  relocate(id: string): void;
  readonly mobileSelection: MobileSelection | null;
  readonly selectionVisible: boolean;
  captureSelection(): MobileSelection | null;
  ownSelectionFocus(subject: MobileSelection): boolean;
  cancelSelectionActivation(): void;
  selectionCurrent(subject: MobileSelection): boolean;
  dismissSelection(): void;
  applySelection(subject: MobileSelection): void;
  onSelection(notice: SelectionNotice): void;
  onMarks(event: MarkEvent): void;
  share(trigger: HTMLElement | null): void;
  focus(id: string | null): void;
  hover(id: string | null): void;
  chooseMark(id: string): void;
  closeMenu(): void;
  recolour(color: HighlightColor | null): void;
  remove(id: string): Promise<void> | undefined;
  closeNoteEdit(): void;
}

export function useAnnotationVerbs(input: {
  readonly reader: Reader;
  readonly mediaId: string;
  readonly sourceLabel: (sourceRef: string) => SourceLabel | null;
  readonly active: boolean;
  readonly isMobile: boolean;
  readonly canQuote: boolean;
  readonly store: MediaAnnotations;
  /** The marks mounted in the reader; pane entries wait for their first load. */
  readonly marks: readonly Mark[] | null;
  readonly openEvidence: (itemId: string | null) => void;
}): AnnotationVerbs {
  const { reader, mediaId, sourceLabel, active, isMobile, store, marks, openEvidence } = input;
  const writing = useWritingRuntime();
  const outcome = useOutcome();
  const { say } = outcome;
  // Each slip's owner retracts it when what it reported is superseded.
  const notice = useRef<Retract>(() => {});
  const issue = useRef<Retract>(() => {});
  const showNotice = useCallback((line: Line | null, verbs?: Verbs) => {
    notice.current();
    notice.current = line === null ? () => {} : say(line, verbs);
  }, [say]);
  const setSelectionIssue = useCallback((line: Line | null) => {
    issue.current();
    issue.current = line === null ? () => {} : say(line);
  }, [say]);
  const { closeSecondaryPane } = requirePaneRuntime(usePaneRuntime(), "useAnnotationVerbs");
  const { openShare } = useShareController();
  const [menu, setMenu] = useState<AnnotationVerbs["menu"]>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const activatedMark = useRef<Mark | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const currentHover = useRef<string | null>(null);
  const hover = useCallback((id: string | null) => {
    if (currentHover.current === id) return;
    currentHover.current = id;
    // Continuous pointer events must commit the mark before the next paint.
    flushSync(() => setHovered(id));
  }, []);
  const [noteEdit, setNoteEdit] = useState<AnnotationVerbs["noteEdit"]>(null);
  // A mounted row outlives closeNoteEdit, so a request number never repeats within a pane visit.
  const noteRequest = useRef(0);
  const annotate = useCallback((id: string) => setNoteEdit({ id, request: ++noteRequest.current }), []);
  const [colour, setColour] = useState<string | null>(null);
  const [bounds, setBounds] = useState<BoundsSession | null>(null);
  const currentBounds = useRef<BoundsSession | null>(null);
  const [mobileSelection, setMobileSelection] = useState<MobileSelection | null>(null);
  const candidate = useRef<MobileSelection | null>(null);
  const activation = useRef<MobileSelection | null>(null);
  const inputHeld = useRef(false);
  const mobileRef = useRef(isMobile);
  mobileRef.current = isMobile;
  const activeRef = useRef(active);
  activeRef.current = active;
  const documentState = useReaderState(reader, state => state.document);
  const publication = documentState.status === "ready" ? documentState.doc.identity : null;
  const retireSelection = useCallback(() => {
    candidate.current = null; activation.current = null; inputHeld.current = false;
    setMobileSelection(null);
  }, []);
  // Admission changes synchronously, before another source event or commit completion.
  const showBounds = useCallback((next: BoundsSession | null) => { currentBounds.current = next; setBounds(next); }, []);
  const cancelBounds = useCallback(() => {
    if (currentBounds.current?.phase !== "Selecting") return;
    retireSelection();
    showBounds(null);
    setSelectionIssue(null);
    reader.focusSource();
  }, [reader, retireSelection, setSelectionIssue, showBounds]);
  useOverlay(active && !isMobile && bounds !== null && bounds.identity === publication && bounds.phase === "Selecting", {
    kind: "transient",
    onDismiss: cancelBounds,
  });
  useEffect(() => {
    retireSelection();
    showBounds(null);
    setSelectionIssue(null);
  }, [active, isMobile, publication, retireSelection, setSelectionIssue, showBounds]);
  useEffect(() => {
    const retire = () => { retireSelection(); showBounds(null); setSelectionIssue(null); };
    const visibility = () => { if (document.visibilityState === "hidden") retire(); };
    window.addEventListener("blur", retire);
    document.addEventListener("visibilitychange", visibility);
    return () => { window.removeEventListener("blur", retire); document.removeEventListener("visibilitychange", visibility); };
  }, [retireSelection, setSelectionIssue, showBounds]);
  useEffect(() => () => { candidate.current = null; activation.current = null; currentBounds.current = null; activeRef.current = false; }, []);

  /** A refused or failed write. Storage failures say the title; transport says why for the rest. */
  const fail = useCallback(
    (error: unknown, title: string, retry?: () => Promise<unknown>): void => {
      if (error instanceof CommandTooLargeError) { showNotice({ fact: "this passage is too long to save." }); return; }
      if (error instanceof HighlightCaptureRefusal) { showNotice({ fact: error.message }); return; }
      if (handleUnauthenticatedApiError(error)) return;
      // an uncommitted local frame is retried from the pane's writing error notice.
      if (error instanceof LocalCommitError) return;
      // the press dismissed the slip it stood on; a landed retry has nothing left to retract.
      const again: Verb | undefined = retry && { label: "retry", commandKey: `retry ${title}`,
        run: () => void retry().catch((failure: unknown) => fail(failure, title, retry)) };
      if (isAuthoredStorageFailure(error)) { showNotice({ fact: title }, again && [again]); return; }
      notice.current();
      notice.current = outcome.fail(error, title, again);
    },
    [outcome, showNotice],
  );

  const composer = useSelectionComposer({ reader, mediaId, annotations: store, sourceLabel, active, isMobile, canQuote: input.canQuote, boundsActive: bounds !== null, onError: fail });
  const { highlightDeleted } = composer;
  const withHighlight = composer.ensure;

  const currentSource = (capture: SelectionCapture) => {
    const shown = reader.getState().document;
    return activeRef.current && mobileRef.current && document.visibilityState !== "hidden" &&
      shown.status === "ready" && shown.doc.identity === capture.identity && reader.measureBounds() !== null;
  };
  const selectionCurrent = (subject: MobileSelection) => currentBounds.current !== null
    ? activation.current === subject && currentSource(subject.capture) : composer.selectionCurrent(subject);
  const consumeSelection = () => {
    candidate.current = null; setMobileSelection(null);
  };
  const observeSelection = (capture: SelectionCapture, held: boolean) => {
    const previous = candidate.current;
    const next = previous && samePassage(previous.capture, capture) && previous.capture.quote === capture.quote
      ? previous : { id: previous?.id ?? createRandomId(), capture };
    candidate.current = next; setMobileSelection(next);
    inputHeld.current = held;
  };
  const rejectedSelection = (next: Extract<SelectionEvent, { kind: "Rejected" }>) => {
    const shown = reader.getState().document;
    setSelectionIssue({ fact: rejectedSelectionFact(next.reason, shown.status === "ready" ? shown.doc : null) });
  };
  /** The new extent's exact capture, when it may replace this highlight's selection. */
  const boundsCapture = (session: BoundsSession, next: SelectionEvent) => {
    const annotation = store.annotation(session.highlightId);
    const shown = reader.getState().document;
    let capture: Capture | null = null;
    if (next.kind === "Captured" && annotation && shown.status === "ready" && shown.doc.identity === next.identity) {
      try { capture = captureSelection(shown.doc, mediaId, next.anchor, next.excerpt, next.excerpt_start, next.excerpt_end); }
      catch (error) {
        if (!(error instanceof ExcerptCaptureError)) throw error;
        showBounds({ ...session, issue: { fact: rejectedSelectionFact("UnsupportedExcerpt", shown.doc) } });
        return null;
      }
    }
    const scope = session.scope;
    const fits = next.kind === "Captured" && capture !== null && capture.sourceRef === annotation?.sourceRef && session.identity === next.identity && (
      scope.kind === "unit" ? next.anchor.kind === "text" && next.anchor.unit === scope.unit
        : scope.kind === "page" ? next.anchor.kind === "pdf" && next.anchor.page === scope.page
          : normalize(capture.selection.quote_exact).text === normalize(annotation.selection.quote_exact).text);
    if (fits) return { annotation: annotation!, capture: capture! };
    showBounds({ ...session, issue: { reason: "the highlight is unchanged.", fact: scope.kind === "quote" ? "that text doesn’t match the original quote."
      : scope.kind === "page" ? "that selection isn’t on this highlight’s page." : "that selection isn’t in this highlight’s section." } });
    return null;
  };
  const applyBounds = (session: BoundsSession, next: SelectionEvent) => {
    const admitted = boundsCapture(session, next);
    if (!admitted || !writing || next.kind !== "Captured") return;
    const capture = admitted.capture;
    const submitted: BoundsSession = { ...session, phase: "Submitting", issue: null };
    showBounds(submitted);
    const owns = () => activeRef.current && currentBounds.current?.id === submitted.id;
    showNotice(null);
    const resize = () => {
      if (owns()) showBounds(submitted);
      return resizeHighlight(writing, admitted.annotation, capture).then(
        () => {composer.boundHighlight(session.highlightId, next); if (owns()) showBounds(null);},
        (error: unknown) => {
          if (owns()) showBounds(error instanceof CommandTooLargeError ? {...session, phase: "Selecting", issue: { fact: "this passage is too long to save." }}
            : isAuthoredStorageFailure(error) ? {...session, phase: "Selecting", issue: null} : null);
          throw error;
        },
      );
    };
    void resize().catch(error => fail(error, "couldn’t change the highlight.", resize));
  };
  const startBounds = useCallback((id: string, scope: BoundsSession["scope"]) => {
    if (!publication) return;
    retireSelection();
    if (composer.draft?.highlightId !== id) {
      const annotation = store.annotation(id);
      if (annotation?.placement.kind === "placed") {
        if (!composer.activate({ id, ink: { kind: "fill", color: annotation.color }, anchor: annotation.placement.anchor }, publication, false)) return;
      } else if (!composer.dismiss()) return;
    }
    composer.cancelReselection();
    setMenu(null);
    setSelectionIssue(null);
    showBounds({ id: createRandomId(), highlightId: id, identity: publication, scope, phase: "Selecting", issue: null });
    setFocused(id);
    reader.focusSource();
  }, [composer, publication, reader, retireSelection, setSelectionIssue, showBounds, store]);
  const editBounds = useCallback((id: string) => {
    const annotation = store.annotation(id);
    if (annotation?.placement.kind !== "placed") { showNotice({ fact: "this highlight isn’t shown in this version." }); return; }
    const chosen = activatedMark.current;
    const anchor = chosen?.id === id && marks?.some(mark => mark.id === id && sameAnchor(mark.anchor, chosen.anchor)) ? chosen.anchor : annotation.placement.anchor;
    startBounds(id, anchor.kind === "text" ? { kind: "unit", unit: anchor.unit } : { kind: "page", page: anchor.page });
  }, [marks, startBounds, store, showNotice]);
  const remove = useCallback((id: string) => {
    const annotation = store.annotation(id);
    if (!annotation || !writing) return;
    showNotice(null);
    const remove = () => deleteResource(writing, {ref: annotation.ref}).then(() => {setFocused(current => current === id ? null : current); highlightDeleted(id);});
    return remove().catch(error => { fail(error, "couldn’t delete the highlight.", remove); });
  }, [fail, highlightDeleted, store, writing, showNotice]);

  // Resource actions target this visit; no other mounted reader may consume them.
  const { delivery, claim } = usePaneEntryDelivery();
  useEffect(() => {
    if (delivery === null || !("highlightId" in delivery.entry) || marks === null) return;
    if (!claim(delivery)) return;
    const { entry } = delivery;
    const id = entry.highlightId;
    if (!store.annotation(id)) return showNotice({ fact: "couldn’t find this highlight here." });
    retireSelection();
    showNotice(null);
    setColour(null);
    showBounds(null);
    setSelectionIssue(null);
    setMenu(null);
    switch (entry.kind) {
      case "EditHighlight":
        return setColour(id);
      case "EditHighlightAnnotation":
        annotate(id);
        return openEvidence(id);
      case "EditHighlightBounds":
        return editBounds(id);
      case "DeleteHighlight":
        void remove(id);
        return;
    }
  }, [annotate, claim, delivery, editBounds, marks, openEvidence, remove, retireSelection, setSelectionIssue, showBounds, store, showNotice]);

  const closeNoteEdit = useCallback(() => setNoteEdit(null), []);

  return {
    menu,
    composer,
    focused,
    hovered,
    recolouring: colour,
    noteEdit,
    annotate,
    bounds,
    cancelBounds,
    editBounds,
    remove,
    mobileSelection: bounds ? mobileSelection : composer.mobileSelection,
    selectionVisible: active && isMobile && (bounds ? mobileSelection !== null && !inputHeld.current : composer.selectionVisible),
    captureSelection() {
      if (currentBounds.current === null) return composer.captureSelection();
      const shown = candidate.current;
      if (!shown || inputHeld.current || !currentSource(shown.capture)) return null;
      const fresh = reader.captureSelection();
      if (!fresh || fresh.kind !== "Captured" || !currentSource(fresh)) { retireSelection(); return null; }
      if (!samePassage(shown.capture, fresh) || shown.capture.quote !== fresh.quote) {
        activation.current = null; observeSelection(fresh, inputHeld.current); return null;
      }
      candidate.current = shown; activation.current = shown; setMobileSelection(shown);
      return shown;
    },
    ownSelectionFocus(subject) {
      if (currentBounds.current === null) return composer.ownSelectionFocus(subject);
      if (candidate.current !== subject || inputHeld.current || !currentSource(subject.capture)) return false;
      activation.current = subject;
      return true;
    },
    cancelSelectionActivation() {
      if (currentBounds.current === null) { composer.cancelSelectionActivation(); return; }
      activation.current = null;
      const fresh = reader.captureSelection();
      if (fresh?.kind === "Captured" && candidate.current && currentSource(fresh)) observeSelection(fresh, inputHeld.current);
      else retireSelection();
    },
    selectionCurrent,
    dismissSelection() {
      retireSelection(); composer.cancelReselection();
      if (currentBounds.current?.phase === "Selecting") showBounds(null);
      setSelectionIssue(null);
    },
    applySelection(subject) {
      if (!selectionCurrent(subject)) return;
      const session = currentBounds.current;
      if (session?.phase === "Selecting") { consumeSelection(); applyBounds(session, subject.capture); }
      else if (composer.reselection) { consumeSelection(); composer.applyReselection(subject.capture); }
    },
    relocate(id) {
      const document = reader.getState().document;
      const annotation = store.annotation(id);
      if (!active || document.status !== "ready" || document.doc.kind !== "text" || annotation?.placement.kind !== "unlocated") {
        showNotice({ fact: "couldn’t start relocating this highlight." });
        return;
      }
      startBounds(id, { kind: "quote" });
      closeSecondaryPane({ restoreFocus: false });
    },
    onSelection(notice) {
      if (!isMobile && notice.kind === "Observed") return;
      const shown = reader.getState().document;
      if (!active || shown.status !== "ready") return;
      const next = notice.selection;
      if (next && next.identity !== shown.doc.identity) {
        retireSelection(); setSelectionIssue({ fact: "the text changed. select again." }); return;
      }
      const session = currentBounds.current;
      if (isMobile) {
        if (session === null) {
          setSelectionIssue(null);
          if (notice.kind === "Admitted" && next?.kind === "Rejected" && composer.draft === null) rejectedSelection(next);
          composer.observeSelection(notice);
          return;
        }
        const held = notice.kind === "Observed" ? notice.inputHeld : inputHeld.current;
        inputHeld.current = held;
        if (reader.measureBounds() === null) { retireSelection(); return; }
        // Default focus may collapse the browser range after this control froze
        // it. Only source activity, cancellation or dismissal retires that press.
        const owned = activation.current;
        if (notice.kind === "Observed" && owned && !held && (next === null ||
          next.kind === "Captured" && samePassage(owned.capture, next) && owned.capture.quote === next.quote)) return;
        activation.current = null;
        if (!next) { retireSelection(); inputHeld.current = held; return; }
        if (session.phase === "Submitting") { retireSelection(); return; }
        if (notice.kind === "Observed" && candidate.current === null) return;
        setSelectionIssue(null);
        if (next.kind === "Rejected") {
          retireSelection();
          boundsCapture(session, next);
          return;
        }
        if (!boundsCapture(session, next)) { retireSelection(); return; }
        if (session.issue) showBounds({ ...session, issue: null });
        observeSelection(next, held);
        return;
      }
      if (!next) return;
      setSelectionIssue(null);
      if (session?.phase === "Selecting" && session.identity === next.identity) { applyBounds(session, next); return; }
      showBounds(null);
      if (next.kind === "Rejected") { composer.dismiss(); setMenu(null); rejectedSelection(next); return; }
      composer.select(next); setMenu(null);
    },
    onMarks(event) {
      if (event.kind === "hover") return hover(event.id);
      if (!event.marks.length) {
        if (!currentBounds.current) composer.release();
        return;
      }
      if (currentBounds.current?.phase === "Selecting") return;
      retireSelection();
      showBounds(null);
      setSelectionIssue(null);
      const fills = event.marks.filter((mark): mark is FillMark => mark.ink.kind === "fill");
      const [first, second] = fills;
      if (!first) {
        setMenu(null);
        openEvidence(event.marks[0].id);
        return;
      }
      setFocused(first.id);
      activatedMark.current = second ? null : first;
      if (second) { setMenu({ ...event, marks: fills }); return; }
      // library members' highlights are read-only server evidence.
      if (store.annotation(first.id)) composer.activate(first, event.identity, event.input !== "touch");
      else openEvidence(first.id);
    },
    share(trigger) {
      void withHighlight().then((result) => {
        if (result?.isCurrent()) openShare(resourceShareTarget(`highlight:${result.id}`), anchoredShareOpenOptions(trigger, () => null));
      });
    },
    focus: setFocused,
    hover,
    chooseMark(id) {
      const mark = menu?.marks.find((entry) => entry.id === id);
      if (mark && menu) {
        activatedMark.current = mark;
        if (store.annotation(id)) composer.activate(mark, menu.identity, menu.input !== "touch");
        else openEvidence(id);
      }
      setMenu(null);
    },
    closeMenu: () => setMenu(null),
    recolour(color) {
      const id = colour;
      setColour(null);
      const annotation = id ? store.annotation(id) : null;
      if (!annotation || !color || !writing) return;
      void recolorHighlight(writing, annotation, color).catch((error: unknown) => fail(error, "couldn’t change the highlight."));
    },
    closeNoteEdit,
  };
}
