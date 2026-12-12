"use client";

import { useCallback, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type SyntheticEvent } from "react";
import { createPortal, flushSync } from "react-dom";
import { Fact, Failed } from "@/components/feedback/Fact";
import { Ruling } from "@/components/feedback/Ruling";
import Button from "@/components/ui/Button";
import { useAuthenticatedAccount } from "@/lib/account/authenticatedAccount";
import type { ServerValue } from "@/lib/api/serverState";
import { codepointLength, codepointToUtf16 } from "@nexus/authored/codepoints";
import { imprintOf, retryLabel } from "@/lib/chat/turnFace";
import type { Timeline, Turn, TurnKey } from "@/lib/chat/wire";
import { useChatDraft } from "@/lib/chat/drafts";
import { paneVisibleBand } from "@/lib/panes/paneScroll";
import { requirePaneRuntime, usePaneIsPresented, usePaneRuntime, usePaneRouter } from "@/lib/panes/paneRuntime";
import { useSourceArrival, useArrivalFailure } from "@/lib/reader/sourceArrival";
import { useHydratedBrowserTimeZone } from "@/lib/time/browserTimeZone";
import * as Icon from "@/lib/ui/icons";
import { focusableElements } from "@/lib/ui/overlay";
import { definePaneVisitDataKey, usePaneVisitData, usePaneVisitDataWriter } from "@/lib/workspace/paneReturnMemento";
import ChatTurn from "./ChatTurn";
import { EMPTY_CITATION_PASSAGES, useLibrarianReferences } from "./LibrarianReferences";
import { useTranscriptBodies } from "./transcriptBodies";
import { useTranscriptWindow } from "./transcriptWindow";
import { inspectChatMessage, useChatScroll, type ChatReadingPosition, type ChatScrollHandle } from "./useChatScroll";
import styles from "./ChatSurface.module.css";

const EMPTY_ORDER: readonly TurnKey[] = [];

const READING_POSITION = definePaneVisitDataKey<{ queryKey: string; position: ChatReadingPosition | null }>("Librarian.ReadingPosition");

export function useLibrarianFormats() {
  const timeZone = useHydratedBrowserTimeZone();
  return useMemo(() => {
    if (timeZone === null) return null;
    const daily = { timeZone, weekday: "long", day: "numeric", month: "long" } as const;
    const short = new Intl.DateTimeFormat("en-GB", daily);
    const dated = new Intl.DateTimeFormat("en-GB", { ...daily, year: "numeric" });
    const year = new Intl.DateTimeFormat("en-GB", { timeZone, year: "numeric" });
    return {
      day: (date: Date) => (year.format(date) === year.format(new Date()) ? short : dated).format(date).toLowerCase(),
      full: new Intl.DateTimeFormat("en-GB", { timeZone, dateStyle: "full", timeStyle: "long" }).format,
      time: new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format,
    };
  }, [timeZone]);
}

export type LibrarianReveal = Readonly<{ runId: string | null; focusTranscript: boolean }>;

/** React portals retain ancestry; only this scrollport's DOM can affect its reading place. */
function containsTarget(event: SyntheticEvent<HTMLElement>): boolean {
  return event.target instanceof Node && event.currentTarget.contains(event.target);
}

/** The timeline's mounted scroll owner; search mounts a separate result surface. */
export default function LibrarianTranscript({ history, adopted, messageId, queryKey, retryBlocked, onRetry, scrollport, actionSlot, reveal, retireReveal,
  admissionRunId, onAdmissionPresented, onHead }: {
  queryKey: string;
  messageId: string | null;
  history: ServerValue<Timeline>;
  adopted: readonly Turn[];
  retryBlocked: string | null;
  onRetry(runId: string, question: string): Promise<void>;
  scrollport: HTMLDivElement;
  actionSlot: HTMLDivElement | null;
  reveal: LibrarianReveal | null;
  retireReveal(request: LibrarianReveal): void;
  admissionRunId: string | null;
  onAdmissionPresented(runId: string): void;
  onHead(title: string | null): void;
}) {
  const { accountId } = useAuthenticatedAccount();
  const runtime = requirePaneRuntime(usePaneRuntime(), "librarian transcript");
  const visible = usePaneIsPresented();
  const scope = `${accountId}:${runtime.visitId}:${queryKey}`;
  const router = usePaneRouter();
  const formats = useLibrarianFormats();
  const { clearReveal, pendingReveal, entry: draftOwner } = useChatDraft(runtime.paneId);
  const region = useRef<HTMLDivElement>(null);
  const latestAction = useCallback((node: HTMLDivElement | null) => {
    if (node) return () => {
      if (node.contains(document.activeElement)) region.current?.focus({ preventScroll: true });
    };
  }, []);
  const transcript = useRef<HTMLDivElement>(null);
  const timeline = history.status === "ready" ? history.data : null;
  const { revalidate } = history;
  const revalidateMenu = useCallback(() => revalidate({ passive: true }), [revalidate]);
  const order = useMemo(() => {
    const canonical = timeline?.order ?? EMPTY_ORDER;
    const accepted = new Set(canonical.map(key => key.run_id));
    const pending = adopted.flatMap(turn => accepted.has(turn.run_id) ? [] : [{
      run_id: turn.run_id, user_message_id: turn.user_message.id, assistant_message_id: turn.assistant_message.id,
      user_seq: turn.user_message.seq, created_at: turn.user_message.created_at,
    }]);
    return pending.length === 0 ? canonical
      : [...canonical, ...pending].sort((left, right) => BigInt(left.user_seq) < BigInt(right.user_seq) ? -1 : 1);
  }, [timeline, adopted]);
  const entry = useMemo(() => messageId === null ? null : order.find(key =>
    key.user_message_id === messageId || key.assistant_message_id === messageId)?.run_id ?? null, [messageId, order]);
  const scrollHandle = useRef<ChatScrollHandle | null>(null);
  const pendingPosition = useRef<ChatReadingPosition | null>(null);
  const retainedPosition = usePaneVisitData(READING_POSITION, () => {
    const position = pendingPosition.current ?? (history.status === "ready" ? scrollHandle.current?.captureReadingPosition() : null);
    return position ? { queryKey, position } : null;
  });
  const readingPosition = retainedPosition?.queryKey === queryKey ? retainedPosition.position : null;
  const saveReadingPosition = usePaneVisitDataWriter(READING_POSITION);
  const [restored, setRestored] = useState(readingPosition === null);
  const [presented, setPresented] = useState(false);
  pendingPosition.current = restored ? null : readingPosition;
  const restoreId = pendingPosition.current?.point?.runId ?? null;
  const [requestedLatest, setRequestedLatest] = useState<LibrarianReveal | null>(null);
  const requested = reveal ?? requestedLatest;
  // The server can publish a turn before the POST response returns. Its exact id is
  // already authoritative in the timeline, and its originating gesture can still expire.
  const observedIntent = messageId === null && pendingReveal?.visitId === runtime.visitId &&
    timeline?.order.some(key => key.run_id === pendingReveal.runId) ? pendingReveal : null;
  const revealId = requested ? requested.runId : observedIntent?.runId ?? null;
  const [passage, setPassage] = useState<{ messageId: string; start: number; end: number; activationId: string } | null>(null);
  const [keyboard, setKeyboard] = useState<{ id: string; reverse: boolean; origin: HTMLElement } | null>(null);
  const keyboardId = keyboard?.id ?? null;
  const pinned = useMemo(() => [
    ...(keyboardId === null ? [] : [keyboardId]),
    ...(entry === null ? [] : [entry]),
    ...(restoreId === null ? [] : [restoreId]),
    ...(revealId === null ? [] : [revealId]),
    ...(timeline?.items ?? []).filter(turn => turn.assistant_message.status === "pending").map(turn => turn.run_id),
    ...adopted.map(turn => turn.run_id),
  ], [keyboardId, entry, restoreId, revealId, timeline, adopted]);
  const view = useTranscriptWindow(scrollport, transcript, order, restoreId ?? revealId ?? entry, pinned);
  const bodies = useTranscriptBodies(timeline, adopted, view.demand, history.revalidate);
  const last = view.shown.at(-1);
  const getBody = bodies.get;
  const turns = useMemo(() => view.rows.flatMap(row => {
    const body = getBody(row.key.run_id);
    return body ? [body] : [];
  }), [view.rows, getBody]);
  const arrivalRef = useRef<ReturnType<typeof useSourceArrival> | null>(null);
  const releaseRequests = () => {
    setPresented(true);
    clearReveal(runtime.visitId);
    if (reveal) retireReveal(reveal);
    if (requestedLatest) setRequestedLatest(null);
    if (pendingPosition.current) { pendingPosition.current = null; setRestored(true); }
    arrivalRef.current?.supersede({ preserveSignal: null, retireFailure: false });
  };
  const scroll = useChatScroll(scrollport, transcript, last?.user_message_id ?? null, entry, messageId === null, visible,
    releaseRequests, () => {
      if (history.status !== "ready" || pendingPosition.current) return;
      saveReadingPosition({ queryKey, position: scrollHandle.current?.captureReadingPosition() ?? null });
    }, view);
  scrollHandle.current = scroll.handle;
  const { subscribeGeometry } = scroll.handle;
  useLayoutEffect(() => {
    if (!visible || !presented || admissionRunId === null) return;
    const measure = () => {
      const row = transcript.current?.querySelector(`[data-chat-run="${CSS.escape(admissionRunId)}"]`);
      const question = row?.querySelector('[data-role="user"] [data-message-content]');
      if (!row || !question || getComputedStyle(question).visibility !== "visible") return;
      const bounds = question.getBoundingClientRect();
      const slot = row.getBoundingClientRect();
      const band = paneVisibleBand(scrollport);
      if (bounds.width === 0 || Math.min(bounds.bottom, slot.bottom, band.bottom) <= Math.max(bounds.top, slot.top, band.top)) return;
      unsubscribe();
      onAdmissionPresented(admissionRunId);
    };
    const unsubscribe = subscribeGeometry(measure);
    measure();
    return unsubscribe;
  }, [admissionRunId, onAdmissionPresented, presented, scrollport, subscribeGeometry, visible]);
  useLayoutEffect(() => {
    if (!visible || !presented) return;
    let named: string | undefined;
    const measure = () => {
      const band = paneVisibleBand(scrollport);
      const slot = band.bottom > band.top
        ? Array.from(transcript.current?.querySelectorAll<HTMLElement>("[data-chat-run]") ?? []).find(row => {
          const rect = row.getBoundingClientRect();
          return rect.top < band.top && rect.bottom > band.top;
        })
        : undefined;
      const question = slot?.querySelector('[data-role="user"] [data-message-content]');
      const answer = slot?.querySelector('[data-role="assistant"] [data-message-content]')?.getBoundingClientRect();
      const run = question && question.getBoundingClientRect().bottom <= band.top
        && answer && answer.top <= band.top && answer.bottom > band.top ? slot?.dataset.chatRun : undefined;
      if (run === named) return;
      named = run;
      onHead(run === undefined ? null : question?.textContent?.split(/\r?\n/, 1)[0].trim() || null);
    };
    measure();
    const unsubscribe = subscribeGeometry(measure);
    return () => {
      unsubscribe();
      if (named !== undefined) onHead(null);
    };
  }, [onHead, presented, scrollport, subscribeGeometry, visible]);
  const references = useLibrarianReferences({ scope, queryKey, turns, ready: history.status === "ready", port: scrollport, transcript, scroll: scroll.handle });
  const restoreReady = restoreId === null || bodies.get(restoreId) !== null || !order.some(key => key.run_id === restoreId)
    || bodies.unavailable(restoreId) || bodies.error(restoreId) !== null;
  const approach = useRef(false);
  useLayoutEffect(() => {
    const position = pendingPosition.current;
    if (!position || history.status !== "ready" || view.motion !== "still" || scroll.placementBlocked) return;
    if (restoreReady && formats !== null) {
      if (!scroll.handle.restoreReadingPosition(position)) return;
      pendingPosition.current = null;
      setRestored(true);
    } else if (!approach.current) {
      // Land on the saved offset while the body containing the saved text line hydrates.
      approach.current = scroll.handle.restoreReadingPosition({ ...position, point: null });
    }
  }, [history.status, restoreReady, formats, view.motion, scroll.handle, scroll.placementBlocked]);
  const { toLatest } = scroll;
  const requestedTurn = revealId === null ? last : view.shown.find(key => key.run_id === revealId);
  const requestedBody = requestedTurn ? getBody(requestedTurn.run_id) : null;
  useLayoutEffect(() => {
    if ((!requested && (!observedIntent || draftOwner.getSnapshot().pendingReveal !== observedIntent))
      || history.status !== "ready" || view.motion !== "still" || scroll.placementBlocked || formats === null
      || ((requestedTurn !== undefined || revealId !== null) && requestedBody === null)
      || !toLatest(requestedTurn?.user_message_id ?? null)) return;
    if (requested?.focusTranscript && (document.activeElement === document.body || actionSlot?.contains(document.activeElement)))
      region.current?.focus({ preventScroll: true });
    if (reveal) retireReveal(reveal);
    if (observedIntent && observedIntent.runId === revealId) clearReveal(observedIntent.visitId, observedIntent.runId);
    setRequestedLatest(null);
  }, [requested, observedIntent, draftOwner, history.status, view.motion, scroll.placementBlocked, scroll.spacer, formats, requestedTurn,
    requestedBody, revealId, toLatest, actionSlot, reveal, retireReveal, clearReveal]);
  const moveFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Tab" || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
    const origin = event.target;
    const slot = origin instanceof HTMLElement ? origin.closest<HTMLElement>("[data-chat-run]") : null;
    if (!slot || !(origin instanceof HTMLElement)) return;
    const controls = focusableElements(slot);
    if ((event.shiftKey ? controls[0] : controls.at(-1)) !== origin) return;
    const rank = view.shown.findIndex(key => key.run_id === slot.dataset.chatRun);
    const next = view.shown[rank + (event.shiftKey ? -1 : 1)];
    if (!next) return;
    const neighbor = transcript.current?.querySelector<HTMLElement>(`[data-chat-run="${CSS.escape(next.run_id)}"]`);
    if (neighbor && focusableElements(neighbor).length > 0) return;
    event.preventDefault();
    setKeyboard({ id: next.run_id, reverse: event.shiftKey, origin });
  };
  const hasKeyboardBody = keyboard !== null && bodies.get(keyboard.id) !== null;
  useLayoutEffect(() => {
    if (!keyboard) return;
    if (document.activeElement !== keyboard.origin || !order.some(key => key.run_id === keyboard.id)) {
      setKeyboard(null);
      return;
    }
    const row = transcript.current?.querySelector<HTMLElement>(`[data-chat-run="${CSS.escape(keyboard.id)}"]`);
    const target = row ? focusableElements(row).at(keyboard.reverse ? -1 : 0) : null;
    if (!target) return;
    target.focus({ preventScroll: true });
    scroll.handle.revealControl(target);
    setKeyboard(null);
  }, [hasKeyboardBody, keyboard, order, scroll.handle]);
  const arrival = useSourceArrival({ ready: visible && !scroll.placementBlocked && history.status === "ready" && restoreReady && formats !== null, sourceIdentity: accountId, apply: async (target, context) => {
    if (target.kind === "message_citation") {
      return references.revealEdge(target.message_id, target.edge_id, context) ? "Applied" : "Unavailable";
    }
    if (target.kind !== "source") return "Unavailable";
    const location = target.source.location;
    const resource = target.source.source_activation?.resource_ref;
    if (!resource?.startsWith("message:")) return "Unavailable";
    const id = resource.slice("message:".length);
    const message = turns.flatMap(turn => [turn.user_message, turn.assistant_message]).find(message => message.id === id);
    if (!message) return "Unavailable";
    const offsets = location.kind === "live" && location.locator.kind === "TextOffsets" ? location.locator
      : location.kind === "located" && location.locator.type === "message_offsets" && location.locator.message_id === id ? location.locator : null;
    if (location.kind !== "resource" && offsets === null) return "Unavailable";
    if (offsets && (offsets.start_offset < 0 || offsets.end_offset <= offsets.start_offset || offsets.end_offset > codepointLength(message.content))) return "Unavailable";
    const selected = offsets ? { start: codepointToUtf16(message.content, offsets.start_offset), end: codepointToUtf16(message.content, offsets.end_offset) } : null;
    // Message arrival follows awaited source-target resolution, outside React's
    // commit. Commit its paint before the scroll owner measures that passage.
    flushSync(() => setPassage(selected ? { messageId: id, ...selected, activationId: context.activationId } : null));
    context.signal.addEventListener("abort", () => setPassage(current => current?.activationId === context.activationId ? null : current), { once: true });
    const restore = context.restored || context.purpose === "RestoreVisit" && readingPosition !== null;
    return await inspectChatMessage(scroll.handle, id, { ...context, restored: restore }, selected) ? "Applied" : "Unavailable";
  } });
  arrivalRef.current = arrival;
  useArrivalFailure(arrival.failure);
  const firstFailure = view.demand.find(id => bodies.error(id) !== null || bodies.unavailable(id));
  const placementTarget = readingPosition === null ? entry : null;
  const awaitingPlacement = history.status === "ready" && !presented;
  const { afterInitialPlacement } = scroll;
  useLayoutEffect(() => {
    if (!awaitingPlacement) return;
    if (order.length === 0) { setPresented(true); return; }
    if (!restored || arrival.pending || formats === null) return;
    return afterInitialPlacement(placementTarget, () => setPresented(true));
  }, [awaitingPlacement, order.length, restored, arrival.pending, formats, placementTarget, afterInitialPlacement]);
  const waiting = history.status === "loading" || awaitingPlacement && order.length > 0;
  return <div ref={region} role="region" tabIndex={-1} aria-label="librarian conversation"
    onFocusCapture={event => { if (containsTarget(event)) references.interactions.onFocusCapture(event); }}
    onPointerDownCapture={event => { if (containsTarget(event)) references.interactions.onPointerDownCapture(); }}
    onMouseOver={event => { if (containsTarget(event)) references.interactions.onMouseOver(event); }}
    onMouseLeave={event => { if (containsTarget(event)) references.interactions.onMouseLeave(); }}
    onKeyDown={event => { if (containsTarget(event)) moveFocus(event); }}
    onFocus={event => { if (containsTarget(event)) scroll.onFocus(event); }}
    onPointerDown={event => { if (containsTarget(event)) scroll.onPointerDown(event); }}
    onClick={event => { if (containsTarget(event)) scroll.onClick(event); }}>
    {waiting ? <div className={styles.opening}><Ruling /></div> : history.status === "failed" ? <Failed error={history.error} noun="messages" retry={{ run: history.refetch, busy: history.retrying }} /> : null}
    <div ref={transcript} className={styles.transcript} style={waiting ? { visibility: "hidden" } : undefined} role="log" aria-label="librarian messages">
      {history.status === "ready" && order.length === 0 ? <div className={styles.absent}><p className={styles.empty}>read, think, and make connections with your librarian.</p></div> : null}
      {view.rows.map(({ rank, key, height, gap }) => {
        const turn = bodies.get(key.run_id);
        const measured = turn !== null && formats !== null;
        const date = new Date(key.created_at);
        const before = view.shown[rank - 1];
        const after = view.shown[rank + 1];
        const previous = before ? bodies.get(before.run_id) : null;
        const next = after ? bodies.get(after.run_id) : null;
        const error = key.run_id === firstFailure ? bodies.error(key.run_id) : null;
        const label = formats?.day(date) ?? "";
        const newDay = !before || formats?.day(new Date(before.created_at)) !== label;
        const imprint = turn ? imprintOf(turn) : "";
        return <div key={key.run_id} style={{ marginBlockStart: gap }}>
          <div ref={view.observe} className={styles.turnSlot} data-chat-run={key.run_id}
            data-after-first={rank !== 0 || undefined} data-chat-measured={measured || undefined}
            data-chat-awaiting-body={!measured && !bodies.unavailable(key.run_id) && !bodies.error(key.run_id) || undefined}
            style={measured && view.motion === "still" ? undefined : { height, overflow: "clip" }}>
            {turn && formats
              ? <ChatTurn turn={turn} passage={passage}
                  day={newDay ? { label, full: formats.full(date) } : null}
                  imprint={newDay || (previous !== null && imprintOf(previous) !== imprint) ? imprint : ""}
                  retry={retryLabel(turn, view.shown, formats)} retried={next?.retry_of_run_id === turn.run_id}
                  time={formats.time(date)} refresh={history.revalidate} revalidateMenu={revalidateMenu}
                  onInspect={scroll.handle.inspectDisclosure}
                  onRetry={() => onRetry(turn.run_id, turn.user_message.content)} retryBlocked={retryBlocked} inlineAttachments={references.inlineAttachments}
                  citationPassages={references.passagesByMessage.get(turn.assistant_message.id) ?? EMPTY_CITATION_PASSAGES}
                  onReadTurn={bodies.adopt} onRevealReferences={references.reveal} />
              : error ? <Failed error={error} noun="messages" retry={{ run: bodies.retry, busy: false }} />
              : key.run_id === firstFailure && bodies.unavailable(key.run_id) ? <Fact line={{ fact: "this turn is unavailable." }} /> : null}
          </div>
        </div>;
      })}
      <div ref={scroll.spacerElement} className={styles.spacer} aria-hidden="true" style={{ height: scroll.spacer }} />
    </div>
    {actionSlot && ((scroll.detached && view.shown.length > 0) || messageId !== null) ? createPortal(
      <div ref={latestAction} className={styles.latest}><Button icon={<Icon.Down />} aria-label="go to latest turn and follow replies" onClick={event => {
        const focusTranscript = event.currentTarget === document.activeElement;
        if (messageId !== null) router.push("/librarian", { entry: { kind: "RevealLibrarianLatest", runId: null, focusTranscript } });
        else setRequestedLatest({ runId: null, focusTranscript });
      }}>latest</Button></div>, actionSlot) : null}
  </div>;
}
