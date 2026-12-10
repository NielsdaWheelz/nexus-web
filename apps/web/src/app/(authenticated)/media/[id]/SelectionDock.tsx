"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ComponentProps, type FocusEvent, type MouseEvent, type PointerEvent, type RefObject } from "react";
import { flushSync } from "react-dom";
import * as Icon from "@/lib/ui/icons";
import { Hold, useOutcome } from "@/components/feedback/Feedback";
import { useOptionalAuthoredStore, usePassageCommitNotice } from "@/lib/authored/provider";
import { Announcement } from "@/components/feedback/Announcement";
import { StageAnchor } from "@/components/feedback/Slips";
import type { Retract, Verb } from "@/components/feedback/stage";
import NoteEditor, { type NoteEditorHandle } from "@/components/notes/NoteEditor";
import { useThingMenu } from "@/components/menus/useThingMenu";
import {directLinkSource} from "@/lib/resourceGraph/links";
import Button from "@/components/ui/Button";
import Dialog from "@/components/ui/Dialog";
import FloatingActionSurface from "@/components/ui/FloatingActionSurface";
import { Legend, LegendSign } from "@/components/ui/Legend";
import { usePress } from "@/lib/ui/usePress";
import type { HighlightColor } from "@/lib/documentReader/model";
import type { Reader } from "@/lib/documentReader/runtime";
import { useReaderState, type Passage } from "@/lib/documentReader/DocumentReader";
import HighlightAnnotation, { type FirstNote } from "@/components/notes/HighlightAnnotation";
import { PlacementNote } from "@/lib/documentReader/chrome/ReaderAnnotation";
import {PreparedResourcesContext} from "@/lib/resources/preparedResources";
import { localResourceLabel } from "@/lib/resources/localResource";
import { PaneReturnVisitScope, usePaneVisitWorkScope } from "@/lib/workspace/paneReturnMemento";
import type { HereRow, Subject as MenuSubject } from "@/lib/menus/subject";
import { useCopyFeedback } from "@/components/ui/useCopyFeedback";
import { ClipboardWriteUnavailableError } from "@/lib/ui/copyText";
import { useRenderEnvironment } from "@/lib/renderEnvironment/provider";
import { usesMeta } from "@/lib/shortcuts";
import { usePaneIsActive, usePaneRuntime } from "@/lib/panes/paneRuntime";
import { useKeyboardReport, useMobileViewport } from "@/lib/mobileShell/viewport";
import { useOverlay } from "@/lib/ui/overlay";
import { isTextEntryTarget } from "@/lib/ui/eventTarget";
import { bodyHasContent } from "@nexus/authored/body";
import type { MediaAnnotations } from "./annotations";
import type { AnnotationVerbs, MobileSelection } from "./useAnnotationVerbs";
import ColourFan, { Colours, type FanOpening } from "./ColourFan";
import { legend, type Act, type Lit, type Sign, type Subject } from "./legend";
import { samePassage, selectionAnnotationOccurrence } from "./selectionDrafts";
import { SOURCE_CHANGED, type SelectionComposer, type Settled } from "./useSelectionComposer";
import styles from "./media.module.css";

function PassageMore({ build, returnFocus, ...sign }: ComponentProps<typeof LegendSign> & {
  build(opener: HTMLElement): MenuSubject | null;
  returnFocus(): HTMLElement | null;
}) {
  const { thing, more, openByKey } = useThingMenu(build, { returnFocus });
  return <LegendSign {...more} {...sign} onKeyDown={event => {
    thing.onKeyDown?.(event);
    more.onKeyDown?.(event);
    if (event.defaultPrevented || event.nativeEvent.isComposing || event.keyCode === 229
      || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) openByKey(event.currentTarget);
  }} />;
}

/** A refused clipboard says so once and offers the passage to copy by hand. */
function usePassageCopy(target: unknown) {
  const copied = useCopyFeedback(target);
  const { say } = useOutcome();
  const refusal = useRef<Retract>(() => {});
  const [manual, setManual] = useState<string | null>(null);
  const [defect, setDefect] = useState<{error: unknown} | null>(null);
  useEffect(() => { refusal.current(); setManual(null); }, [target]);
  if (defect) throw defect.error;
  return {copy: (text: string) => {void copied.copy(text).then(() => refusal.current(), error => {
      if (!(error instanceof ClipboardWriteUnavailableError)) return setDefect({error});
      refusal.current = say({ fact: "couldn’t copy the passage.", reason: "the clipboard isn’t available here." },
        [{ label: "show passage", commandKey: "ShowPassage", run: () => setManual(text) }]);
    });},
    notice: <>
      {copied.occurrence ? <Announcement text="copied" level="Polite" occurrence={copied.occurrence} /> : null}
      <Dialog open={manual !== null} title="copy passage" onClose={() => setManual(null)} initialFocus={panel => panel.querySelector('textarea')}>
        <textarea aria-label="passage to copy" readOnly value={manual ?? ""} onFocus={event => event.currentTarget.select()} />
      </Dialog>
    </>};
}

export default function SelectionDock({ verbs, store, reader, readerScrollport, isMobile, returnFocus, sharePiece, onMarked }: {
  readonly verbs: AnnotationVerbs;
  readonly store: MediaAnnotations;
  readonly reader: Reader;
  readonly readerScrollport: RefObject<HTMLElement | null>;
  readonly isMobile: boolean;
  readonly returnFocus: () => HTMLElement | null;
  readonly sharePiece: ((trigger: HTMLElement | null) => void) | null;
  readonly onMarked?: (id: string, passage: Passage, color: HighlightColor) => void;
}) {
  const { composer, menu } = verbs;
  const authored = useOptionalAuthoredStore();
  const { platform } = useRenderEnvironment();
  const visitScope = usePaneVisitWorkScope();
  const paneActive = usePaneIsActive();
  const paneId = usePaneRuntime()?.paneId;
  const viewport = useMobileViewport();
  const { draft, opening, annotation } = composer;
  const {say} = useOutcome();
  const [spoken, setSpoken] = useState<{ text: string } | null>(null);
  const copying = usePassageCopy(draft?.id);
  const copy = copying.copy;
  const refinementId = useId();
  const questionEditor = useRef<NoteEditorHandle | null>(null);
  const editorReady = useCallback((handle: NoteEditorHandle | null) => { questionEditor.current = handle; }, []);
  const annotationEditor = useRef<NoteEditorHandle | null>(null);
  const annotationEditorReady = useCallback((handle: NoteEditorHandle | null) => { annotationEditor.current = handle; }, []);
  const [firstNote, setFirstNote] = useState<FirstNote | null>(null);
  const retainedNote = draft && firstNote?.state === "Retained" ? firstNote : null;
  const commitFailure = draft?.issue?.kind === "Failed" && draft.issue.phase === "Commit" ? draft.issue : null;
  const failureCopy = commitFailure
    ? draft && bodyHasContent(draft.body) ? () => copy(draft.body.body_text) : null
    : retainedNote?.copy ?? null;
  usePassageCommitNotice(paneId ?? null, commitFailure ?? retainedNote?.failure ?? null, failureCopy);
  const protectFirstNote = composer.protectFirstNote;
  const reportFirstNote = useCallback((note: FirstNote | null) => {
    setFirstNote(note);
    protectFirstNote(note?.abandon ?? null);
  }, [protectFirstNote]);
  const [fieldChoice, setFieldChoice] = useState<{ draftId: string; lit: Lit | null } | null>(null);
  const [fan, setFan] = useState<{ openingId: string; gesture: FanOpening } | null>(null);
  const highlightTrigger = useRef<HTMLButtonElement | null>(null);
  const openFan = useRef<(gesture: FanOpening) => void>(() => {});
  const composerContent = useRef<HTMLDivElement | null>(null);
  const press = usePress({ active: paneActive && draft !== null, admits: () => paneActive, resetOn: opening?.id ?? null });
  const settleEditor = (editor: NoteEditorHandle | null) => {
    if (editor?.settleNativeInput()) return true;
    say({ fact: editor ? "finish typing, then try again." : "the editor is still opening. try again." });
    return false;
  };
  const dismiss = () => composer.dismiss("escape");
  const annotationSerial = useRef(0);
  const [annotationRequest, setAnnotationRequest] = useState<{
    openingId: string; highlightId: string; serial: number; trigger: HTMLElement;
  } | null>(null);
  const mobileSurface = useRef<HTMLDivElement | null>(null);
  const hasDraft = draft !== null && opening !== null;
  if (fan && (fan.openingId !== opening?.id || !draft || draft.operation || draft.issue)) setFan(null);
  const mobileActive = isMobile && paneActive && (hasDraft || verbs.bounds !== null);
  const confirming = verbs.bounds !== null || composer.reselection !== null;
  const dismissMobile = () => {
    const ownsFocus = mobileSurface.current?.contains(document.activeElement) === true;
    if (verbs.bounds) verbs.cancelBounds();
    else if (composer.reselection) verbs.dismissSelection();
    else { dismiss(); return; }
    if (ownsFocus && paneActive) reader.focusSource();
  };
  useOverlay(mobileActive, { kind: "transient", workspaceNavigation: "allow", inside: () => [mobileSurface.current],
    dismissOnOutside: false, onDismiss: dismissMobile });
  useKeyboardReport(mobileActive);

  // A layout allocation may hide a low endpoint. Reveal it once, without a reader
  // navigation or a second clearance band; subsequent handle movement owns its scroll.
  const revealedSelection = useRef<string | null>(null);
  useLayoutEffect(() => {
    const selected = verbs.mobileSelection;
    if (!mobileActive || confirming || !selected || revealedSelection.current === selected.id) return;
    revealedSelection.current = selected.id;
    viewport.refreshGeometry();
    const geometry = reader.measurePassage(selected.capture);
    const scrollport = readerScrollport.current;
    const first = geometry?.lines[0], last = geometry?.lines.at(-1);
    if (!geometry || !scrollport || !first || !last) return;
    const room = Math.min(last.height, geometry.bounds.height / 4);
    const below = last.bottom + room - geometry.bounds.bottom;
    const above = first.top - room - geometry.bounds.top;
    if (below > 0) scrollport.scrollTop += below;
    else if (above < 0) scrollport.scrollTop += above;
  }, [mobileActive, confirming, verbs.mobileSelection, viewport, reader, readerScrollport]);

  const current = useRef(verbs);
  current.current = verbs;
  const transfer = useRef<MobileSelection | null>(null);
  const selectionFocus = useRef<{ subject: MobileSelection; control: Element } | null>(null);
  const applyPress = useRef<{
    subject: MobileSelection; control: HTMLButtonElement; pointer: number; x: number; y: number; released: boolean;
  } | null>(null);
  useEffect(() => {
    if (!mobileActive) return;
    const cancel = () => {
      applyPress.current = null;
      selectionFocus.current = null;
      transfer.current = null;
      current.current.cancelSelectionActivation();
    };
    const down = (event: globalThis.PointerEvent) => {
      const outside = !(event.target instanceof Node) || !mobileSurface.current?.contains(event.target);
      if (applyPress.current || outside && (transfer.current || selectionFocus.current)) cancel();
    };
    const move = (event: globalThis.PointerEvent) => {
      const held = applyPress.current;
      if (held && (held.pointer !== event.pointerId || Math.hypot(event.clientX - held.x, event.clientY - held.y) > 8)) cancel();
    };
    const up = (event: globalThis.PointerEvent) => {
      const held = applyPress.current;
      if (!held || held.pointer !== event.pointerId) return;
      if (!event.composedPath().includes(held.control)) cancel();
      else held.released = true;
    };
    const cancelled = (event: globalThis.PointerEvent) => {
      if (applyPress.current?.pointer === event.pointerId || transfer.current || selectionFocus.current) cancel();
    };
    const tab = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Tab" || event.defaultPrevented || event.isComposing || !current.current.selectionVisible) return;
      const owned = selectionFocus.current;
      transfer.current = owned && document.activeElement === owned.control && current.current.selectionCurrent(owned.subject)
        ? owned.subject : current.current.captureSelection();
    };
    const outsideFocus = (event: globalThis.FocusEvent) => {
      if (event.target instanceof Node && mobileSurface.current?.contains(event.target)) return;
      if (transfer.current || selectionFocus.current) cancel();
    };
    const scroll = (event: Event) => {
      if (event.target instanceof Node && mobileSurface.current?.contains(event.target)) return;
      if (applyPress.current || selectionFocus.current) cancel();
    };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", cancelled, true);
    window.addEventListener("scroll", scroll, { capture: true, passive: true });
    document.addEventListener("keydown", tab, true);
    document.addEventListener("focusin", outsideFocus, true);
    return () => {
      applyPress.current = null; selectionFocus.current = null; transfer.current = null;
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", cancelled, true);
      window.removeEventListener("scroll", scroll, true);
      document.removeEventListener("keydown", tab, true);
      document.removeEventListener("focusin", outsideFocus, true);
    };
  }, [mobileActive]);
  const pointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary || event.button !== 0 || !(event.target instanceof Element) || !event.currentTarget.contains(event.target)) return;
    const button = event.target.closest("button");
    // Both owned editors keep their keyboard and the pressed control until click.
    if (button && isTextEntryTarget(document.activeElement) && event.currentTarget.contains(document.activeElement)) event.preventDefault();
    if (button?.dataset.passageApply === "true") {
      const owned = selectionFocus.current;
      const subject = owned && document.activeElement === owned.control && verbs.selectionCurrent(owned.subject)
        ? owned.subject : verbs.captureSelection();
      if (subject) {
        applyPress.current = { subject, control: button, pointer: event.pointerId, x: event.clientX, y: event.clientY, released: false };
        transfer.current = subject;
      }
      return;
    }
    if (!event.target.closest("[data-passage-interaction]")) return;
    composer.prepareInteraction();
  };
  const settlePressedEditor = (button: HTMLElement, root: HTMLElement | null) => {
    const active = document.activeElement;
    if (!isTextEntryTarget(active) || !root?.contains(active)) return true;
    const editor = active?.closest("[data-highlight-annotation]") ? annotationEditor.current : questionEditor.current;
    button.focus({ preventScroll: true });
    return settleEditor(editor);
  };
  const click = (event: MouseEvent<HTMLDivElement>) => {
    if (!(event.target instanceof Element) || !event.currentTarget.contains(event.target)) return;
    const button = event.target.closest("button");
    // The press kept the control still; its semantic click now owns native focus.
    if (button && !settlePressedEditor(button, event.currentTarget)) { event.preventDefault(); event.stopPropagation(); }
  };
  const focus = (event: FocusEvent<HTMLDivElement>) => {
    if (!(event.target instanceof Element) || !event.currentTarget.contains(event.target)) return;
    const applying = event.target instanceof HTMLButtonElement && event.target.dataset.passageApply === "true";
    if (!applying && (!event.target.closest("[data-passage-interaction]"))) {
      if (transfer.current) { transfer.current = null; verbs.cancelSelectionActivation(); }
      selectionFocus.current = null;
      return;
    }
    const subject = transfer.current ?? verbs.mobileSelection;
    transfer.current = null;
    const owned = subject !== null && verbs.ownSelectionFocus(subject);
    selectionFocus.current = owned ? { subject, control: event.target } : null;
    if (!applying) composer.prepareInteraction();
  };
  const apply = (event: MouseEvent<HTMLButtonElement>) => {
    if (verbs.mobileSelection === null || verbs.bounds?.phase === "Submitting") return;
    const held = applyPress.current;
    applyPress.current = null;
    const subject = event.detail > 0
      ? held?.released && held.control === event.currentTarget &&
        (!(event.nativeEvent instanceof globalThis.PointerEvent) || event.nativeEvent.pointerId <= 0 || event.nativeEvent.pointerId === held.pointer)
        ? held.subject : null
      : selectionFocus.current?.control === event.currentTarget ? selectionFocus.current.subject : null;
    if (subject && verbs.selectionCurrent(subject)) verbs.applySelection(subject);
  };
  const refinementControls = confirming ? <div className={styles.selectionRefinement}
    ref={isMobile ? viewport.registerSeat : undefined} data-dock-foot={isMobile || undefined}>
    <span id={refinementId}>{verbs.bounds?.issue?.fact ?? "select the passage, then apply."}</span>
    <Button size="comfortable" emphasis="strong" data-passage-apply="true"
      aria-label="apply selection"
      aria-describedby={refinementId}
      aria-disabled={verbs.mobileSelection === null || verbs.bounds?.phase === "Submitting" || undefined}
      onKeyDown={event => {
        if (event.key !== "Enter" && event.key !== " ") return;
        if (event.repeat) { event.preventDefault(); return; }
        const owned = selectionFocus.current;
        if (owned?.control === event.currentTarget && verbs.selectionCurrent(owned.subject)) return;
        const subject = verbs.captureSelection();
        selectionFocus.current = subject ? { subject, control: event.currentTarget } : null;
      }} onClick={apply}>apply</Button>
    <Button size="comfortable" onClick={dismissMobile}>cancel</Button>
  </div> : null;

  const identity = useReaderState(reader, (state) => state.document.status === "ready" ? state.document.doc.identity : null);
  const sourceChanged = draft?.issue?.kind === "Source" || (draft !== null && draft.highlightId === null && identity !== null && draft.passage.identity !== identity);
  const anchor = useCallback(() => {
    if (!draft) return null;
    const measured = reader.measurePassage(draft.passage);
    if (measured) return measured;
    const bounds = reader.measureBounds();
    return bounds ? { rect: null, lines: [], bounds } : null;
  }, [draft, reader]);
  const chooserAnchor = useCallback(() => {
    if (!menu?.marks[0]) return null;
    return reader.measurePassage({ identity: menu.identity, anchor: menu.marks[0].anchor });
  }, [menu, reader]);
  const renderComposer = (placed: boolean, unavailable: boolean) => {
    if (!draft || !opening) return null;
    const fresh = draft.bodyRole === "annotation_or_question";
    const annotationId = !fresh && store.getState().local.status !== "loading" && (!annotation || annotation.display) ? draft.highlightId : null;
    const resource = annotation?.display?.projection ?? null;
    const noted = resource?.kind === "highlight" && resource.body_pm_json !== null;
    const words = bodyHasContent(draft.body);
    const field = fieldChoice?.draftId === draft.id ? fieldChoice.lit : isMobile && !words ? null : fresh ? "Note" : "Ask";
    const fieldOpen = field !== null && (!isMobile || !confirming);
    const lost = draft.issue?.kind === "Orphaned";
    const selectedColour = annotation?.color ?? draft.color;
    const subject: Subject = lost ? { kind: "Orphaned" }
      : fresh ? { kind: "Fresh", marked: draft.highlightId !== null }
      : { kind: "Reopened", firstNote: firstNote !== null };
    const operation = draft.operation?.kind;
    const failed = draft.issue?.kind === "Failed" ? draft.issue : null;
    const problem = draft.issue && "line" in draft.issue ? draft.issue.line : sourceChanged ? SOURCE_CHANGED : null;
    const blocked = failed || retainedNote ? "retry saving first."
      : draft.attachmentActive ? "finish the attachment first."
      : draft.linkInputActive ? "finish the link first."
      : draft.referenceActive ? "finish the reference first."
      : operation === "Ensure" ? "the last action is still running."
      : composer.selectionBlocked ?? problem?.fact ?? (unavailable && !draft.highlightId ? "this passage is no longer available." : null);
    const pendingFirstNote = firstNote?.state === "Saving";
    const firstSave = pendingFirstNote || retainedNote?.busy === true;
    const signs = legend({ subject, words, field, sticky: draft.color, blocked, canAsk: composer.canAsk, history: composer.cardAvailable,
      commit: operation === "Highlight" ? "Mark" : operation === "Save" || firstSave ? "Note" : operation === "Card" ? "Card" : null });
    const labels = [draft.highlightId ? `highlighted ${selectedColour}, change colour` : `highlight ${draft.color}`,
      fresh ? "note on this passage" : firstNote ? "save its note" : "open its note", "ask the librarian", "make a card", "more for this passage"] as const;
    const captions = ["highlight", "note", "ask", "card", "more"] as const;
    const glyphs = [Icon.Highlight, Icon.Note, Icon.Chat, Icon.Card, Icon.More] as const;
    const placeholder = field === "Card" ? "question for a card…" : field === "Ask" ? "ask about this passage…" : "note…";
    const matchingRequest = annotationRequest?.openingId === opening.id && annotationRequest.highlightId === annotationId ? annotationRequest : null;
    const openedFan = signs[0].state === "Ready" && fan?.openingId === opening.id ? fan.gesture : null;
    const closeFan = () => setFan(null);
    const complete = (result: Settled) => {
      if (result.kind === "Refused") say(result.line);
      else if (result.kind === "Done") return true;
      return false;
    };
    const mark = (color: HighlightColor, picked: boolean) => {
      void composer.highlight(color, picked, (id, passage) => {
        const currentSelection = reader.captureSelection();
        if (currentSelection?.kind === "Captured" && samePassage(passage, currentSelection)) document.getSelection()?.removeAllRanges();
        setSpoken({ text: "highlighted" });
        onMarked?.(id, passage, color);
      }).then(complete);
    };
    const act = (action: Act, trigger: HTMLElement | null) => {
      switch (action.kind) {
        case "Mark": mark(action.color, false); break;
        case "OpenFan": setFan({ openingId: opening.id, gesture: { by: "Tap" } }); break;
        case "OpenField":
          flushSync(() => setFieldChoice({ draftId: draft.id, lit: action.lit }));
          questionEditor.current?.focus(draft.selection ?? "end");
          break;
        case "CloseField": setFieldChoice({ draftId: draft.id, lit: null }); break;
        case "SaveNote":
          if (settleEditor(questionEditor.current)) void composer.save().then(result => {
            if (complete(result)) setSpoken({ text: "noted" });
          });
          break;
        case "OpenNote":
          if (!trigger || !annotationId) { say({ fact: "opening local writing." }); break; }
          trigger.focus({ preventScroll: true });
          flushSync(() => setAnnotationRequest({ openingId: opening.id, highlightId: annotationId, serial: ++annotationSerial.current, trigger }));
          break;
        case "SaveFirstNote": {
          const refusal = firstNote?.state === "Draft" ? firstNote.save() : {fact: "open its note first."};
          if (refusal) say(refusal);
          break;
        }
        case "Ask": {
          if (fieldOpen && !settleEditor(questionEditor.current)) break;
          const refusal = composer.sendChat();
          if (refusal) say(refusal);
          break;
        }
        case "MakeCard":
          if (settleEditor(questionEditor.current)) void composer.card().then(complete);
          break;
        case "OpenMenu": break;
      }
    };
    const admits = (sign: Sign): sign is Extract<Sign, { state: "Ready" }> => {
      if (!composer.prepareInteraction()) say({ fact: "select a passage first." });
      else if (sign.state === "Refused") say({ fact: sign.reason });
      else return true;
      return false;
    };
    const invoke = (sign: Sign, trigger: HTMLElement | null = null) => { if (admits(sign)) act(sign.act, trigger); };
    openFan.current = (gesture: FanOpening) => {
      if (admits(signs[0])) flushSync(() => setFan({ openingId: opening.id, gesture }));
    };
    const fanGesture = press.hold(gesture => openFan.current(gesture), { mouse: true });
    const hasWork = words || firstNote?.changed === true;
    const copyText: Verb = { label: "copy text", commandKey: "CopyDraftText",
      run: () => { if (words) copy(draft.body.body_text); else firstNote?.copy?.(); } };
    const id = draft.highlightId;
    const stillShown = () => {
      if (composer.passageStillShown(opening.id, draft)) return true;
      say(SOURCE_CHANGED);
      return false;
    };
    const here: HereRow[] = [
      composer.copyUnavailable !== null ? { kind: "Blocked", verb: "CopyPassage", reason: composer.copyUnavailable }
        : { kind: "Available", verb: "CopyPassage", run() { if (composer.copyQuote !== null) copy(composer.copyQuote); } },
      { kind: "Available", verb: "SharePassage", run({ opener }) {
        if (sharePiece) sharePiece(opener);
        else if (stillShown()) verbs.share(opener);
      } },
    ];
    if (id === null || annotation?.placement.kind === "placed") {
      here.push({ kind: "Available", verb: "AdjustSelection", run() {
        if (id !== null) verbs.editBounds(id);
        else if (stillShown()) composer.reselect();
      } });
    } else if (annotation?.placement.kind === "unlocated") {
      here.push({ kind: "Available", verb: "Relocate", run: () => verbs.relocate(id) });
    }
    if (id !== null) here.push({ kind: "Available", verb: "DeleteHighlight", run: () => verbs.remove(id) });

    const row = <div className={styles.legendRow} ref={isMobile && !fieldOpen ? viewport.registerSeat : undefined}
      data-dock-foot={isMobile && !fieldOpen || undefined} data-passage-interaction>
      <Legend label="passage legend">
        {signs.map((sign, index) => {
          const Glyph = glyphs[index]!;
          const label = labels[index]!;
          const caption = captions[index]!;
          const refused = sign.state === "Refused" ? sign.reason : null;
          const props = {
            className: styles.readerSign, "aria-label": label, "data-reader-sign": caption,
            glyph: index === 0 ? <span className={styles.highlightGlyph} style={{ backgroundColor: `var(--highlight-${selectedColour})` }} aria-hidden="true">
              <Glyph size={isMobile ? 20 : 16} />
              <span className={styles.highlightColour} style={{ backgroundColor: `var(--highlight-${selectedColour}-ink)` }} />
            </span> : <Glyph size={isMobile ? 20 : 16} aria-hidden="true" />,
            caption: isMobile ? caption : undefined,
            lit: index > 0 && index < 4 ? sign.state === "Ready" && sign.lit : undefined,
            busy: sign.state === "Refused" && sign.busy || undefined,
            refused, title: isMobile ? undefined : refused ?? label,
          };
          if (index === 4) return <PassageMore key={caption} {...props} returnFocus={returnFocus}
            build={opener => admits(sign) && settlePressedEditor(opener, composerContent.current) && stillShown() ? {
              head: { title: composer.copyQuote || (id === null ? "passage" : "highlight") },
              thing: { kind: "Ref" }, open: null, here,
              link: id === null ? null : directLinkSource(`highlight:${id}`, composer.copyQuote ?? "highlight"),
              revalidate() { if (id !== null) authored?.wake(); },
            } : null} />;
          const button = <LegendSign key={caption} {...props}
            {...(index === 0 ? fanGesture : {})}
            ref={index === 0 ? highlightTrigger : undefined}
            aria-expanded={index === 0 ? openedFan !== null : undefined}
            onKeyDown={index === 0 ? event => {
              if (event.key === "ArrowUp") {
                event.preventDefault();
                event.stopPropagation();
                if (!event.repeat) openFan.current({ by: "Tap" });
              } else fanGesture.onKeyDown(event);
            } : undefined}
            onClick={event => invoke(sign, event.currentTarget)} />;
          return button;
        })}
      </Legend>
      <ColourFan anchor={highlightTrigger} current={selectedColour} opened={openedFan} onClose={closeFan}
        onPick={color => { closeFan(); if (admits(signs[0])) mark(color, true); }} />
    </div>;
    const savedAnnotation = annotationId ? <PreparedResourcesContext value={annotation?.display?.resources ?? null}>
      <HighlightAnnotation highlightRef={`highlight:${annotationId}`} resource={resource} occurrenceKey={selectionAnnotationOccurrence(annotationId)}
        onEditorReady={annotationEditorReady} offerBlank={false}
        focusRequest={matchingRequest?.serial ?? null}
        onFocused={() => setAnnotationRequest(current => current === matchingRequest ? null : current)}
        mayFocus={() => matchingRequest === null || document.hasFocus() && document.activeElement === matchingRequest.trigger}
        hostCommits={{ draft: reportFirstNote, submit: () => invoke(signs[1]), deleted: () => composer.highlightDeleted(annotationId), saved: () => {
          composer.release(opening.id);
          setSpoken({ text: "noted" });
        } }} />
    </PreparedResourcesContext> : null;
    const quote = composer.copyQuote ?? draft.passage.quote;
    return <div ref={composerContent} data-mobile={isMobile} data-selection-composer={opening.id} className={styles.selectionComposer}>
      <div className={styles.noteSlip}>
        {(noted || firstNote || matchingRequest || lost) && annotation && annotation.placement.kind !== "placed"
          ? <PlacementNote kind={annotation.placement.kind} /> : null}
        {savedAnnotation}
      </div>
      {!noted && !firstNote && !matchingRequest && !lost && fieldOpen && quote
        ? <div className={styles.passageSlip} style={{ borderColor: `var(--highlight-${selectedColour}-ink)` }}>{quote}</div> : null}
      {isMobile && confirming ? refinementControls : row}
      <div ref={isMobile && fieldOpen ? viewport.registerSeat : undefined} data-dock-foot={isMobile && fieldOpen || undefined}
        data-field-open={fieldOpen} inert={!fieldOpen} className={styles.selectionInput} data-passage-interaction data-passage-question
        onCompositionStartCapture={composer.compositionStart} onChangeCapture={composer.compositionStart} onPasteCapture={composer.compositionStart} onDropCapture={composer.compositionStart}>
        <PaneReturnVisitScope visitId={visitScope.visitId} routeKey={visitScope.routeKey}>
          <NoteEditor key={draft.id} editorKey={`reader-draft:${draft.id}`} containingNoteRef={null}
            onEditorReady={editorReady} body={draft.body} revision={draft.revision} label={placeholder.slice(0, -1)}
            reference={composer.reference()} placeholder={placeholder} editable
            focus={!isMobile && placed && opening.focus && fieldOpen ? { selection: draft.selection ?? "end", serial: opening.serial, preventScroll: true } : null}
            onEdit={composer.edit} onSelectionChange={composer.selection} onAttachmentActiveChange={composer.attachmentActive} onLinkInputActiveChange={composer.linkInputActive}
            history={{ undo: composer.undo, redo: composer.redo, boundary: composer.historyBoundary }}
            onSave={() => invoke(signs[field === "Card" ? 3 : field === "Ask" ? 2 : 1])} onAskLibrarian={() => invoke(signs[2])} />
        </PaneReturnVisitScope>
        {words ? <Button iconOnly icon={<Icon.Dismiss />} aria-label="clear draft" className={styles.clearDraft} onClick={composer.clear} /> : null}
      </div>
      {!isMobile && fieldOpen ? <div className={styles.legendKeys}>enter sends · shift+enter breaks · {usesMeta(platform) ? "cmd" : "ctrl"}+enter asks</div> : null}
      {failed?.phase === "Preparation" ? <Hold id={`passage-write:${draft.id}`} attempt={failed.attempt} risk={words}
        line={words ? UNSAVED : { fact: "couldn’t save the highlight." }}
        verbs={words ? [retrySave(failed.retry, operation !== undefined), copyText] : [retrySave(failed.retry, operation !== undefined)]} />
        : problem ? <Hold id={`passage-issue:${draft.id}`} risk={hasWork} line={problem} verbs={hasWork ? [copyText] : null} />
        : operation === "Save" || operation === "Card" || pendingFirstNote ? <Hold id={`passage-pending:${draft.id}`} line={{ fact: "saving…" }} /> : null}
      {copying.notice}
    </div>;
  };
  const recolouring = verbs.recolouring ? store.annotation(verbs.recolouring) : null;
  const eligible = () => {
    const focused = document.activeElement;
    return focused === null || focused === document.body || composerContent.current?.contains(focused) === true
      || readerScrollport.current?.contains(focused) === true;
  };
  return <>
    {spoken ? <Announcement text={spoken.text} level="Polite" occurrence={spoken} /> : null}
    {composer.hiddenPreparationFailures.map(failure => <HiddenPreparationFailure key={failure.id} failure={failure} copy={copy} />)}
    {draft === null ? copying.notice : null}
    {isMobile ? hasDraft || verbs.bounds ? <div ref={mobileSurface} className={styles.mobileComposer} role="group" aria-label="passage composer"
      data-selection-composer={opening?.id} onPointerDownCapture={pointerDown} onClickCapture={click} onFocusCapture={focus}>
      {paneId ? <StageAnchor kind="Pane" paneId={paneId} /> : null}
      {hasDraft ? renderComposer(true, false) : <div className={styles.selectionComposer} data-mobile="true">{refinementControls}</div>}
    </div> : null : draft && opening ? <FloatingActionSurface anchor={anchor} subscribeAnchor={reader.subscribe}
      strategy="text-selection" label="passage annotation" className={styles.composerSurface}
      persistent={eligible} onDismiss={dismiss}>
      {(placed, anchorState) => renderComposer(placed, anchorState === "unavailable")}
    </FloatingActionSurface> : null}
    {menu ? <FloatingActionSurface anchor={chooserAnchor} subscribeAnchor={reader.subscribe} label="choose highlight" onDismiss={verbs.closeMenu}>
      <div className={styles.chooser}>
        <span>choose highlight</span>
        {menu.marks.map((mark) => {
          const own = store.annotation(mark.id);
          return <button key={mark.id} type="button" onClick={() => verbs.chooseMark(mark.id)}>
            {own ? localResourceLabel(own.projection) : "highlight"}
            <span>{mark.color} · {own ? `your highlight${own.body ? " · annotation" : ""}` : "shared highlight"}</span>
          </button>;
        })}
      </div>
    </FloatingActionSurface> : null}
    <Dialog open={verbs.recolouring !== null} title="edit highlight" onClose={() => verbs.recolour(null)}>
      <Colours selected={recolouring?.color ?? null} onSelect={verbs.recolour} />
    </Dialog>

  </>;
}

const UNSAVED = { fact: "this note isn’t saved yet." };
const retrySave = (retry: () => void, busy: boolean): Verb => ({ label: "retry", commandKey: "RetryPassagePreparation", run: retry, busy });

/** A draft that is no longer shown still owns its failed preparation: words at risk hold a risk
 * slip; a bare highlight says it once. */
function HiddenPreparationFailure({ failure, copy }: {
  readonly failure: SelectionComposer["hiddenPreparationFailures"][number];
  readonly copy: (text: string) => void;
}) {
  const { say } = useOutcome();
  const { issue, text, busy } = failure;
  useEffect(() => text === null ? say({ fact: "couldn’t save the highlight." }, [retrySave(issue.retry, false)]) : undefined, [issue, say, text]);
  return text === null ? null
    : <Hold id={`preparation:${failure.id}`} attempt={issue.attempt} risk line={UNSAVED} verbs={[retrySave(issue.retry, busy), { label: "copy text", commandKey: "CopyUnsavedText", run: () => copy(text) }]} />;
}
