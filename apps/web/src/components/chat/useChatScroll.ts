"use client";

import {
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
  type FocusEvent,
  type MouseEvent,
  type PointerEvent,
} from "react";
import { buildDomTextCursor, type DomTextCursor } from "@/lib/canonicalText/domTextCursor";
import { resolveDomTextRanges } from "@/lib/canonicalText/domTextRanges";
import type { SourceArrivalContext } from "@/lib/reader/sourceArrival";
import type { MarkdownPassage } from "@/lib/chat/markdownPassages";
import { flushSync } from "react-dom";
import { observeScrollMotion, writeScrollPosition, type ScrollMotion } from "@/lib/collections/scrollMotion";
import type { TurnKey } from "@/lib/chat/wire";
import { observePaneVisibleBand, paneVisibleBand } from "@/lib/panes/paneScroll";
import styles from "./messageInspection.module.css";

// The one transcript scroll owner. A new question pins to the top inset
// ("top") until its answer overflows the fold, then follows the newest text
// ("bottom"); a user gesture releases it. A spacer under the newest question
// lets a short turn reach the top inset. Growth is read from a ResizeObserver,
// so live text and markdown reflow hold the pin without any plumbing.

type PinMode = "top" | "bottom" | "released";
export interface ChatReadingPosition {
  readonly scrollTop: number;
  readonly pinMode: PinMode;
  readonly point: {
    runId: string;
    slotOffsetPx: number;
    line: { messageId: string; offset: number; prefix: string; offsetPx: number; messageOffsetPx: number } | null;
  } | null;
}
export interface ChatScrollHandle {
  inspectMessage(id: string, move: boolean, passage: MarkdownPassage | null): HTMLElement | null;
  /** Hold the inspected control's eye-line while content above it changes. */
  inspectDisclosure(trigger: HTMLElement): void;
  captureReadingPosition(): ChatReadingPosition | null;
  restoreReadingPosition(position: ChatReadingPosition): boolean;
  getTranscriptElement(): HTMLDivElement | null;
  subscribeGeometry(listener: () => void): () => void;
  releaseFollowing(): void;
  inspectReference(messageId: string, citationId: string | null, marker: number | null): HTMLElement | null;
  revealControl(target: HTMLElement): void;
}

type WindowGeometry = {
  readonly shown: readonly TurnKey[];
  readonly motion: ScrollMotion;
  offset(id: string): number | null;
  readViewport(): void;
  setMotion(motion: ScrollMotion): void;
};

function createScrollOwner(
  port: HTMLDivElement,
  transcript: RefObject<HTMLDivElement | null>,
  spacerElement: RefObject<HTMLDivElement | null>,
  setSpacer: (px: number) => void,
  setDetached: (detached: boolean) => void,
  setPlacementBlocked: (blocked: boolean) => void,
  onAttention: () => void,
  geometry: () => WindowGeometry,
) {
  let mode: PinMode = "released";
  let anchorId: string | null = null;
  let spacer = 0;
  let previousOrder: readonly TurnKey[] = [];
  let motion: ScrollMotion = "still";
  let lastReaderTop: number | null = null;
  let readerAtEnd = false;
  let readerClaim = false;
  let accountedTop = port.scrollTop;
  let awaitingScrollEvent = false;
  let paneVisible = false;
  let latestScope = false;
  let inspection: { trigger: HTMLElement; offset: number; top: number; focus: HTMLElement | null } | null = null;
  let laidOut = false;
  let readingPoint: ChatReadingPosition["point"] = null;
  const geometryListeners = new Set<() => void>();
  let notificationPending = false;
  const notifyGeometry = () => {
    if (notificationPending || geometryListeners.size === 0) return;
    notificationPending = true;
    // Source corrections finish before consumers measure. A microtask runs after
    // React's commit and before paint, including resize and native scroll delivery.
    queueMicrotask(() => { notificationPending = false; for (const listener of geometryListeners) listener(); });
  };
  const cursorOf = (body: HTMLElement) => buildDomTextCursor(body, element => element.matches(".sr-only, [data-pane-find-exclude], button, [role='button']"));
  const rectAt = (cursor: DomTextCursor, offset: number): DOMRect | null => {
    const spans = resolveDomTextRanges(cursor, offset, offset + 1);
    if (!spans) return null;
    const range = document.createRange();
    for (const span of spans) {
      range.setStart(span.startContainer, span.startOffset); range.setEnd(span.endContainer, span.endOffset);
      const rect = range.getClientRects()[0];
      if (rect) return rect;
    }
    return null;
  };
  const capturePoint = () => {
    const band = paneVisibleBand(port);
    if (band.bottom <= band.top) return;
    const top = band.top;
    const eye = top + inset();
    const slot = [...transcript.current?.querySelectorAll<HTMLElement>("[data-chat-run]") ?? []]
      .find(row => row.getBoundingClientRect().bottom > eye);
    readingPoint = slot ? { runId: slot.dataset.chatRun!, slotOffsetPx: slot.getBoundingClientRect().top - top, line: null } : null;
    if (!readingPoint) return;
    const bottom = Math.min(slot?.getBoundingClientRect().bottom ?? eye, band.bottom);
    for (const root of slot?.querySelectorAll<HTMLElement>("[data-message-id]") ?? []) {
      const body = root.querySelector<HTMLElement>("[data-message-content]");
      if (!body || body.getBoundingClientRect().bottom <= eye) continue;
      const cursor = cursorOf(body);
      // Table cells are not vertically ordered in canonical DOM order. Find
      // the visible text run first; only offsets within that run share its line flow.
      const probe = document.createRange();
      let run: (typeof cursor.nodes)[number] | null = null;
      let distance = Infinity;
      for (const candidate of cursor.nodes) {
        probe.selectNodeContents(candidate.node);
        for (const box of probe.getClientRects()) {
          if (box.bottom <= eye || box.top >= bottom || box.right <= port.getBoundingClientRect().left || box.left >= port.getBoundingClientRect().right) continue;
          const next = Math.max(0, box.top - eye);
          if (next < distance) { run = candidate; distance = next; }
        }
        if (distance === 0) break;
      }
      if (!run) continue;
      let lo = run.start, hi = run.end;
      while (lo < hi) {
        const middle = (lo + hi) >>> 1;
        let at = middle, rect = rectAt(cursor, at);
        while (!rect && ++at < run.end) rect = rectAt(cursor, at);
        if (rect && rect.bottom > eye) hi = middle; else lo = middle + 1;
      }
      let rect = rectAt(cursor, lo);
      while (!rect && ++lo < run.end) rect = rectAt(cursor, lo);
      if (!rect) continue;
      readingPoint.line = { messageId: root.dataset.messageId!, offset: lo,
        prefix: Array.from(cursor.emitted).slice(0, lo + 1).join(""), offsetPx: rect.top - top,
        messageOffsetPx: root.getBoundingClientRect().top - top };
      return;
    }
  };
  const holdReadingPoint = () => {
    const point = readingPoint;
    if (!point) { capturePoint(); return; }
    const view = geometry();
    let runId = point.runId;
    let offset = view.offset(runId);
    if (offset === null) {
      const rank = previousOrder.findIndex(key => key.run_id === runId);
      if (rank < 0) { capturePoint(); return; }
      const neighbor = [...previousOrder.slice(rank + 1), ...previousOrder.slice(0, rank).reverse()]
        .find(key => view.offset(key.run_id) !== null);
      if (!neighbor) { capturePoint(); return; }
      runId = neighbor.run_id;
      offset = view.offset(runId);
    }
    const root = point.line && runId === point.runId ? message(point.line.messageId) : null;
    const body = root?.querySelector<HTMLElement>("[data-message-content]");
    if (root && body && point.line) {
      const cursor = cursorOf(body);
      const rect = Array.from(cursor.emitted).slice(0, point.line.offset + 1).join("") === point.line.prefix
        ? rectAt(cursor, point.line.offset) : null;
      const drift = (rect ? rect.top - point.line.offsetPx : root.getBoundingClientRect().top - point.line.messageOffsetPx)
        - paneVisibleBand(port).top;
      if (Math.abs(drift) > .5) jump(port.scrollTop + drift);
      if (rect) {
        // Rewrapping changes the first glyph on this line. Keep the reader's
        // original character and update only the fallback geometry.
        const top = paneVisibleBand(port).top;
        const slot = root.closest<HTMLElement>("[data-chat-run]")!;
        readingPoint = { ...point, slotOffsetPx: slot.getBoundingClientRect().top - top,
          line: { ...point.line, messageOffsetPx: root.getBoundingClientRect().top - top } };
      } else capturePoint();
      return;
    }
    const slot = transcript.current?.querySelector<HTMLElement>(`[data-chat-run="${CSS.escape(runId)}"]`);
    if (slot) jump(port.scrollTop + slot.getBoundingClientRect().top - paneVisibleBand(port).top - point.slotOffsetPx);
    else if (offset !== null) jump(offset - point.slotOffsetPx);
    // An offscreen or unhydrated slot may still regain its exact source text.
    if (runId !== point.runId || !point.line || slot?.hasAttribute("data-chat-measured")) capturePoint();
  };

  const message = (id: string | null) =>
    id
      ? (transcript.current?.querySelector<HTMLElement>(
          `[data-message-id="${CSS.escape(id)}"]`,
        ) ?? null)
      : null;
  const inset = () =>
    transcript.current
      ? parseFloat(getComputedStyle(transcript.current).paddingTop) || 0
      : 0;
  const clamp = (port: HTMLElement, top: number) =>
    Math.min(
      Math.max(0, top),
      Math.max(0, port.scrollHeight - port.clientHeight),
    );
  const paintedSpacer = () => spacerElement.current?.getBoundingClientRect().height ?? 0;
  // Native scrolling can reach the compositor before the DOM scroll event. Until delivery,
  // an unaccounted offset belongs to the browser. A shrinking extent may clamp a known offset.
  const canWrite = () => {
    if (!paneVisible || !port.clientWidth || motion !== "still" || readerClaim ||
      Math.abs(port.scrollTop - clamp(port, accountedTop)) >= 0.01) return false;
    const band = paneVisibleBand(port);
    return band.bottom > band.top;
  };
  const canPlace = () => {
    if (canWrite()) return true;
    setPlacementBlocked(true);
    return false;
  };
  /** Would the newest content end below the fold with the transcript scrolled to `top`? */
  const overflows = (top: number) => {
    const content = transcript.current;
    return !!content && content.getBoundingClientRect().bottom - paintedSpacer()
      + port.scrollTop - top > paneVisibleBand(port).bottom + 1;
  };
  const jump = (top: number) => {
    if (!canWrite()) return;
    const target = clamp(port, top);
    if (Math.abs(port.scrollTop - target) < 0.5) return;
    const before = port.scrollTop;
    writeScrollPosition(port, target);
    accountedTop = port.scrollTop;
    if (accountedTop !== before) awaitingScrollEvent = true;
    geometry().readViewport();
  };
  const measure = () => {
    const content = transcript.current, anchor = message(anchorId);
    if (!content || !canWrite()) return;
    const band = paneVisibleBand(port);
    const below = anchor ? content.getBoundingClientRect().bottom - anchor.getBoundingClientRect().top - paintedSpacer() : 0;
    const next = anchor ? Math.max(0, Math.round(band.bottom - band.top - inset() - below)) : 0;
    if (next !== spacer) setSpacer((spacer = next));
  };
  const report = () => setDetached(laidOut && mode === "released");
  const topFor = (element: HTMLElement) =>
    port.scrollTop + element.getBoundingClientRect().top - paneVisibleBand(port).top - inset();
  const hold = () => {
    const anchor = message(anchorId);
    if (!canWrite()) return;
    if (holdInspection()) { capturePoint(); return; }
    if (mode === "released") { holdReadingPoint(); return; }
    if (mode === "top" && anchor) {
      const top = clamp(port, topFor(anchor));
      if (!overflows(top)) {
        if (Math.abs(port.scrollTop - top) > 1) jump(top);
        capturePoint();
        return;
      }
      mode = "bottom";
    }
    if (
      mode === "bottom" &&
      Math.abs(port.scrollTop - clamp(port, port.scrollHeight)) > 1
    )
      jump(port.scrollHeight);
    capturePoint();
  };
  const holdInspection = () => {
    consumeFocusScroll();
    if (!inspection) return false;
    const { trigger, offset } = inspection;
    if (!port.contains(trigger) || !trigger.getClientRects().length) {
      inspection = null;
      return false;
    }
    const drift = trigger.getBoundingClientRect().top - paneVisibleBand(port).top - offset;
    if (Math.abs(drift) > 1) jump(port.scrollTop + drift);
    inspection.top = port.scrollTop;
    return true;
  };
  const releaseInspection = () => {
    inspection = null;
    mode = "released";
  };
  const consumeFocusScroll = () => {
    if (!inspection?.focus) return;
    const target = inspection.focus;
    if (document.activeElement !== target || !port.contains(target)) {
      inspection.focus = null;
      return;
    }
    const box = paneVisibleBand(port);
    if (port.scrollTop !== clamp(port, inspection.top)) {
      // Browsers scroll focused controls either before or after the focus event.
      inspection.offset = inspection.trigger.getBoundingClientRect().top - box.top;
      inspection.top = port.scrollTop;
      inspection.focus = null;
      return;
    }
    const bounds = target.getBoundingClientRect();
    if (bounds.top >= box.top && bounds.bottom <= box.bottom)
      inspection.focus = null;
  };
  const handle: ChatScrollHandle = {
    inspectMessage(id, move, passage) {
      const root = message(id);
      const target = passage ? root?.querySelector<HTMLElement>("[data-message-passage]") ?? null : root;
      if (!target) return null;
      if (passage && !(Number(target.dataset.messageSourceStart) <= passage.start && Number(target.dataset.messageSourceEnd) >= passage.end)) return null;
      releaseInspection();
      if (move) jump(topFor(target));
      capturePoint(); report(); notifyGeometry();
      return target;
    },
    inspectDisclosure(trigger) {
      if (!port.contains(trigger)) return;
      onAttention(); releaseInspection(); report();
      inspection = { trigger, offset: trigger.getBoundingClientRect().top - paneVisibleBand(port).top, top: port.scrollTop, focus: null };
    },
    captureReadingPosition: () => laidOut
      ? { scrollTop: paneVisible ? port.scrollTop : accountedTop, pinMode: mode, point: readingPoint } : null,
    restoreReadingPosition(position) {
      if (!canPlace()) return false;
      releaseInspection();
      mode = position.pinMode;
      readingPoint = position.point;
      jump(position.scrollTop);
      hold(); report(); notifyGeometry();
      return true;
    },
    getTranscriptElement: () => transcript.current,
    subscribeGeometry(listener) { geometryListeners.add(listener); return () => { geometryListeners.delete(listener); }; },
    releaseFollowing() { onAttention(); releaseInspection(); capturePoint(); report(); },
    revealControl(target) {
      onAttention(); releaseInspection();
      const bounds = target.getBoundingClientRect(), viewport = paneVisibleBand(port);
      if (bounds.top < viewport.top || bounds.bottom > viewport.bottom)
        jump(topFor(target));
      capturePoint(); report(); notifyGeometry();
    },
    inspectReference(id, citationId, marker) {
      const root = message(id);
      const suffix = marker === null ? "" : `[data-citation-marker-start="${marker}"]`;
      const target = citationId === null ? root?.querySelector<HTMLElement>("[data-message-content]")
        : root?.querySelector<HTMLElement>(`[data-citation-id="${CSS.escape(citationId)}"]${suffix}`);
      if (!target) return null;
      onAttention(); releaseInspection();
      jump(topFor(target));
      capturePoint(); report(); notifyGeometry();
      return citationId === null ? target : target.querySelector<HTMLElement>("a[href]") ?? target;
    },

  };

  return {
    handle,
    afterInitialPlacement(linkedTarget: string | null, reveal: () => void) {
      let frame = 0;
      const schedule = () => {
        if (frame) return;
        frame = requestAnimationFrame(() => {
          frame = 0;
          if (!laidOut || !canWrite() || awaitingScrollEvent || Math.abs(paintedSpacer() - spacer) > 1) return;
          if (mode === "bottom" && port.scrollHeight - port.clientHeight - port.scrollTop > 1) return;
          const root = transcript.current;
          const target = mode === "bottom" ? geometry().shown.at(-1)?.run_id : linkedTarget;
          if (!root || target && !root.querySelector(`[data-chat-run="${CSS.escape(target)}"]:not([data-chat-awaiting-body])`)) return;
          const band = paneVisibleBand(port);
          if (band.bottom <= band.top) return;
          for (const row of root.querySelectorAll("[data-chat-awaiting-body]")) {
            const rect = row.getBoundingClientRect();
            if (rect.bottom > band.top && rect.top < band.bottom) return;
          }
          reveal();
        });
      };
      const unsubscribe = handle.subscribeGeometry(schedule);
      schedule();
      return () => { unsubscribe(); cancelAnimationFrame(frame); };
    },
    turn(userId: string | null, initialId: string | null, latest: boolean, visible: boolean) {
      if (visible && !paneVisible) {
        accountedTop = port.scrollTop;
        awaitingScrollEvent = false;
      }
      paneVisible = visible;
      latestScope = latest;
      // A receipt names the question it framed. Other tabs can append while that question is pinned.
      if (mode !== "top" || !message(anchorId)) anchorId = userId;
      if (!canPlace()) return;
      measure();
      if (!laidOut && geometry().shown.length > 0) {
        laidOut = true;
        if (latest) { mode = "bottom"; jump(port.scrollHeight); }
        else if (initialId !== null) jump(geometry().offset(initialId) ?? 0);
        capturePoint();
      } else hold();
      previousOrder = geometry().shown;
      report(); notifyGeometry();
    },
    // A terminal replacement can move the footer without changing total height.
    afterLayout() {
      if (canWrite()) { measure(); hold(); setPlacementBlocked(false); }
      report(); notifyGeometry();
    },
    observe(savePosition: () => void) {
      const resize = () => {
        if (canWrite()) { measure(); hold(); setPlacementBlocked(false); }
        geometry().readViewport();
        report(); notifyGeometry();
      };
      const observer = new ResizeObserver(resize);
      if (transcript.current) observer.observe(transcript.current);
      const unobserveBand = observePaneVisibleBand(port, resize);
      let connected = true;
      const unobserveMotion = observeScrollMotion(port, next => {
        if (next === "still") {
          // Settle in the painted, frozen geometry. Unfreezing can itself clamp the port.
          if (lastReaderTop !== null && clamp(port, port.scrollTop) === lastReaderTop) {
            capturePoint();
            if (latestScope && readerAtEnd && port.scrollHeight - port.clientHeight - port.scrollTop <= 1)
              mode = "bottom";
          }
          lastReaderTop = null;
          readerAtEnd = false;
        }
        motion = next;
        flushSync(() => geometry().setMotion(next));
      }, undefined, undefined, (_, direction) => {
        laidOut = true;
        releaseInspection();
        onAttention();
        lastReaderTop = clamp(port, port.scrollTop);
        readerAtEnd = direction === "forward" && port.scrollHeight - port.clientHeight - port.scrollTop <= 1;
        capturePoint();
        report();
      }, {
        onReaderClaim(pending) {
          readerClaim = pending;
          // An inner editor can consume a wheel completely. Resume corrections once the
          // claim expires, after any scroll event from the same dispatch has run.
          if (!pending) queueMicrotask(() => { if (connected && canWrite()) resize(); });
        },
        adoptUnclaimedMove() {
          const active = document.activeElement;
          if (active?.closest("[data-pane-dock]")) return false;
          const selection = window.getSelection();
          const selecting = selection && !selection.isCollapsed && transcript.current?.contains(selection.anchorNode);
          const focusing = !inspection && active?.matches(":focus-visible") && transcript.current?.contains(active);
          if (!selecting && !focusing) return false;
          // Browser focus reveal and selection autoscroll change the reading
          // point, but reaching the end this way cannot resume following.
          releaseInspection();
          lastReaderTop = null;
          readerAtEnd = false;
          onAttention(); capturePoint(); report();
          return true;
        },
      });
      const onScroll = () => {
        if (!paneVisible || !port.clientWidth) return;
        awaitingScrollEvent = false;
        accountedTop = port.scrollTop;
        consumeFocusScroll();
        // A browser can reveal the dock caret before its scroll event. Keep the place that
        // preceded focus. Native reader movement is adopted above, including dock chaining.
        if (canWrite()) { hold(); setPlacementBlocked(false); }
        geometry().readViewport();
        notifyGeometry(); savePosition();
      };
      port.addEventListener("scroll", onScroll, { passive: true });
      return () => {
        connected = false;
        unobserveMotion(); unobserveBand(); observer.disconnect();
        port.removeEventListener("scroll", onScroll);
      };
    },
    toLatest(userId: string | null) {
      if (!canPlace()) return false;
      const anchor = message(userId);
      if (userId !== null && !anchor) return false;
      inspection = null;
      const newest = geometry().shown.at(-1)?.user_message_id ?? null;
      if (anchor && userId !== newest) {
        // Another tab already appended beyond this receipt. Reveal the named question and
        // leave it readable. The latest button still leads to the newer turn.
        anchorId = newest;
        measure();
        const top = topFor(anchor);
        if (clamp(port, top) + 1 < top && spacer - paintedSpacer() > 0.5) return false;
        releaseInspection(); jump(top);
        capturePoint(); report(); notifyGeometry();
        return true;
      }
      anchorId = userId;
      measure();
      mode = anchor && !overflows(topFor(anchor)) ? "top" : "bottom";
      hold(); report(); notifyGeometry();
      return true;
    },
    onFocus(event: FocusEvent<HTMLElement>) {
      if (event.target.closest("[data-chat-run]") && event.target.matches(":focus-visible") && !inspection)
        handle.revealControl(event.target);
      if (!inspection) return;
      inspection.focus = event.target;
      consumeFocusScroll();
    },
    onPointerDown(event: PointerEvent<HTMLElement>) {
      if (inspection) inspection.focus = null;
      if (event.target !== event.currentTarget && event.isPrimary && !event.defaultPrevented) onAttention();
    },
    onClick(event: MouseEvent<HTMLElement>) {
      if (event.target instanceof Element && event.target.closest("a[href]")) { onAttention(); releaseInspection(); report(); }
    },
  };
}

export function useChatScroll(
  port: HTMLDivElement,
  transcript: RefObject<HTMLDivElement | null>,
  lastUserId: string | null,
  initialId: string | null,
  latest: boolean,
  visible: boolean,
  onAttention: () => void,
  savePosition: () => void,
  geometry: WindowGeometry,
) {
  const spacerElement = useRef<HTMLDivElement>(null);
  const [spacer, setSpacer] = useState(0);
  const [detached, setDetached] = useState(false);
  const [placementBlocked, setPlacementBlocked] = useState(true);
  const attention = useRef(onAttention);
  attention.current = onAttention;
  const save = useRef(savePosition); save.current = savePosition;
  const layout = useRef(geometry); layout.current = geometry;
  const [owner] = useState(() =>
    createScrollOwner(port, transcript, spacerElement, setSpacer, setDetached, setPlacementBlocked, () => attention.current(), () => layout.current),
  );
  useLayoutEffect(
    () => owner.turn(lastUserId, initialId, latest, visible),
    [owner, lastUserId, initialId, latest, visible, placementBlocked, geometry.shown, geometry.motion],
  );
  useLayoutEffect(() => { owner.afterLayout(); });
  useLayoutEffect(() => owner.observe(() => save.current()), [owner]);
  return { ...owner, spacer, spacerElement, detached, placementBlocked };
}

/** The transcript owns scrolling; inspection never changes its message content. */
export async function inspectChatMessage(
  handle: ChatScrollHandle | null,
  id: string,
  context: SourceArrivalContext,
  passage: MarkdownPassage | null,
): Promise<boolean> {
  if (!handle || context.signal.aborted) return false;
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  if (context.signal.aborted) return false;
  const target = handle.inspectMessage(id, !context.restored, passage);
  if (!target) return false;
  target.dataset.sourceInspection = context.activationId;
  target.classList.add(styles.inspected);
  const clear = () => {
    if (target.dataset.sourceInspection !== context.activationId) return;
    delete target.dataset.sourceInspection;
    target.classList.remove(styles.inspected);
  };
  context.signal.addEventListener("abort", clear, { once: true });
  if (context.mayFocus()) {
    handle.getTranscriptElement()?.closest<HTMLElement>('[role="region"]')?.focus({ preventScroll: true });
  }
  return true;
}
