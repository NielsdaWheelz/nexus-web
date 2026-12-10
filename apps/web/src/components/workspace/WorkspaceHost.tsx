"use client";

import { DndContext, DragOverlay, MouseSensor, TouchSensor, useDraggable, useSensor, useSensors, type DragMoveEvent } from "@dnd-kit/core";
import { getEventCoordinates } from "@dnd-kit/utilities";
import { createPortal } from "react-dom";
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type MouseEvent,
  type TouchEvent,
} from "react";
import { PaneRouteErrorBoundary } from "@/components/workspace/PaneRouteErrorBoundary";
import PaneShell from "@/components/workspace/PaneShell";
import WorkspacePaneCanvas from "@/components/workspace/WorkspacePaneCanvas";
import PaneSpine from "@/components/workspace/PaneSpine";
import ResizeHandle from "@/components/workspace/ResizeHandle";
import { useOutcome } from "@/components/feedback/Feedback";
import { Fact, Failed } from "@/components/feedback/Fact";
import { Ruling } from "@/components/feedback/Ruling";
import { StageAnchor } from "@/components/feedback/Slips";
import { useStageWorkspace } from "@/components/feedback/stage";
import { RetainedActionFeedback } from "@/lib/actions/ResourceActionsProvider";
import { admissionError } from "@/lib/api/client";
import { checkSession, installedApp, remoteAdmission, remoteAttemptAllowed } from "@/lib/native/admission";
import { useRemoteAdmission } from "@/lib/native/admissionHooks";
import { useAuthoredAvailability } from "@/lib/authored/provider";
import { IndexPaneEntry } from "@/lib/panes/indexPaneEntry";
import { requirePaneRuntime, usePaneIsActive, usePaneRuntime } from "@/lib/panes/paneRuntime";
import { renderPane } from "@/lib/panes/paneRenderRegistry";
import { paneMountKey, resolvePaneRouteModel, type PaneRouteId } from "@/lib/panes/paneRouteModel";
import { COMPANION_MIN_WIDTH_PX } from "@/lib/panes/paneSecondaryModel";
import { useReaderProfile } from "@/lib/reader/ReaderProfileContext";
import { getBrowserViewportKind, useRenderEnvironment, useViewportState } from "@/lib/renderEnvironment/provider";
import { paneGlyph } from "@/lib/resources/type";
import { matchesShortcut, SHORTCUTS } from "@/lib/shortcuts";
import { suppressPointerReleaseClick } from "@/lib/ui/dragGesture";
import { getInteractionGeneration, hasActiveInteractionOwner, hasWorkspaceNavigationBlocker, useInteractionOwner } from "@/lib/ui/overlay";
import { isEditableTarget, isNavigationAttention, NAVIGATION_ATTENTION_EVENTS } from "@/lib/ui/eventTarget";
import { nextRovingIndexForKey } from "@/lib/ui/rovingIndex";
import { FLOOR_PX } from "@/lib/workspace/desk";
import {
  findPaneChromeFocusTarget,
  findPaneLandmarkFocusTarget,
} from "@/lib/workspace/paneDom";
import { isFieldFocusDelivery } from "@/lib/workspace/targetActivation";
import { estimatePrimaryWidthPx } from "@/lib/workspace/paneSizing";
import { useWorkspacePresentations } from "@/lib/workspace/presentations";
import {
  useLatestWorkspace,
  useWorkspaceStore,
  WorkspaceSessionNotice,
  type WorkspaceSelection,
} from "@/lib/workspace/store";
import styles from "./WorkspaceHost.module.css";

/** cold bodies wait for presentation; admitted bodies retain their mounted work.
 * the existing body key owns replacement, and primitive props avoid unrelated renders.
 * a browser admits while unavailable, so the body's own read probes; a refusal names what
 * admission waits on, and only an installed client can ask its shell to check again. a check
 * still pending is nothing to show yet, so the body rules until admission decides. */
const PaneContent = memo(function PaneContent(props: {
  readonly routeId: PaneRouteId | "unsupported";
  readonly pathname: string;
  readonly isPresented: boolean;
}) {
  const admission = useRemoteAdmission();
  const runtime = requirePaneRuntime(usePaneRuntime(), "PaneContent");
  const availability = useAuthoredAvailability();
  const active = usePaneIsActive();
  const needsStore = ["notes", "pageNew", "page", "dailyDate", "habits", "cards", "highlight", "xCapture", "media", "librarian"].includes(props.routeId);
  useEffect(() => {
    if (active && needsStore) window.dispatchEvent(new Event("nexus:authored-needed"));
  }, [active, needsStore]);
  const local = props.routeId === "unsupported" || ["downloads", "settingsAccount", "settingsAppearance", "settingsReader", "settingsKeybindings",
    "notes", "pageNew", "page", "dailyDate", "habits", "cards", "note", "highlight", "search"].includes(props.routeId);
  // Covered bodies own saved-data and coverage states; mounting grants no remote
  // capability. Other cold server panes still require credential admission.
  const catalog = ["libraries", "library", "feeds", "feedDetail", "podcasts", "podcastDetail", "lectern",
    "notes", "librarian", "media", "page", "note"].includes(props.routeId);
  const canAdmit = local || catalog || remoteAttemptAllowed();
  const [admitted, setAdmitted] = useState(props.isPresented && canAdmit);
  if (!admitted && props.isPresented && canAdmit) setAdmitted(true);
  if (!admitted && !props.isPresented) return null;
  if (!admitted && !canAdmit) return admission === "Checking" ? <Ruling /> : <div className={styles.paneFailure}>
    <Failed error={admissionError(remoteAdmission())} noun="this pane’s contents" retry={installedApp ? { run: checkSession } : undefined} />
  </div>;
  if (needsStore && availability.kind !== "ready") return availability.kind === "unavailable"
    ? <Fact line={{ fact: "couldn’t open this pane.", reason: availability.reason }} speak />
    : <Ruling />;
  if (props.routeId !== "unsupported") return <IndexPaneEntry routeId={props.routeId} params={runtime.pathParams} query={runtime.searchParams}>{renderPane(props.routeId)}</IndexPaneEntry>;
  return <div className={styles.paneFailure}><Fact line={{ fact: "nexus has no view for this address." }} speak /></div>;
});

function PaneWrap({ paneId, mobile, shelved, ...props }: {
  paneId: string;
  mobile: boolean;
  shelved: boolean;
} & Pick<ComponentProps<"div">, "id" | "style" | "onFocus" | "onKeyDown" | "children">) {
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: paneId, disabled: mobile });
  const canDrag = (event: MouseEvent<HTMLDivElement> | TouchEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || hasWorkspaceNavigationBlocker()) return false;
    const { target, currentTarget } = event;
    if (!(target instanceof Element) || !currentTarget.contains(target)) return false;
    if (shelved) return target.closest("[data-spine]") !== null && !target.closest("button:not([data-spine-stand])");
    return target.closest("[data-pane-header]") !== null &&
      !target.closest("button, a, input, select, textarea, [role='button'], [contenteditable]");
  };
  return <div
    {...props}
    ref={setNodeRef}
    className={styles.paneWrap}
    data-pane-id={paneId}
    data-mobile={mobile}
    data-shelved={shelved || undefined}
    data-lifted={isDragging || undefined}
    onMouseDown={event => {
      if (event.button === 0 && canDrag(event)) listeners?.onMouseDown?.(event);
    }}
    onTouchStart={event => {
      if (canDrag(event)) listeners?.onTouchStart?.(event);
    }}
  />;
}

export default function WorkspaceHost() {
  const store = useWorkspaceStore();
  const { state, columnWidthPx, desk, setDesk, shown, slots } = store;
  const presentations = useWorkspacePresentations();
  const activeId = state.active_primary_pane_id;
  const { isMobile, hydrated } = useViewportState();
  const { platform } = useRenderEnvironment();
  const latestWorkspace = useLatestWorkspace();
  const interactionOwner = useInteractionOwner();
  const { say } = useOutcome();
  const rowRef = useRef<HTMLDivElement>(null);
  const profile = useReaderProfile();
  const shortPx = Math.max(FLOOR_PX, estimatePrimaryWidthPx({ ...profile, column_width_ch: Math.min(45, profile.column_width_ch) }));
  useLayoutEffect(() => {
    const row = rowRef.current!;
    const measure = () => {
      if (getBrowserViewportKind() !== "desktop") {
        setDesk(null);
        return;
      }
      setDesk({
        widthPx: Math.round(row.getBoundingClientRect().width),
        spinePx: Math.round(parseFloat(getComputedStyle(row).getPropertyValue("--pane-spine-width"))),
        shortPx,
      });
    };
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        measure();
      });
    };
    measure();
    const observer = new ResizeObserver(schedule);
    observer.observe(row);
    const coarse = matchMedia("(any-pointer: coarse)");
    coarse.addEventListener("change", schedule);
    return () => {
      observer.disconnect();
      coarse.removeEventListener("change", schedule);
      cancelAnimationFrame(frame);
    };
  }, [isMobile, setDesk, shortPx]);

  const shownBefore = useRef<readonly string[] | null>(null);
  useLayoutEffect(() => {
    const before = shownBefore.current;
    // a phone shows its current pane alone, so widening fades in the rest.
    shownBefore.current = isMobile ? [activeId] : shown;
    if (!before || isMobile || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (const id of shown) {
      if (!before.includes(id)) rowRef.current
        ?.querySelector(`:scope > [data-pane-id="${CSS.escape(id)}"] > .${styles.slot}`)
        ?.animate([{ opacity: 0 }, {}], { duration: 150, easing: "cubic-bezier(0.2, 0, 0, 1)" });
    }
  }, [shown, isMobile, activeId]);

  const panes = useMemo(() => state.panes.map(pane => {
    const { title: label, detail, mediaKind } = presentations.forVisit(pane.current_visit);
    return { pane, label, detail, Glyph: paneGlyph(pane.current_visit.href, mediaKind), route: resolvePaneRouteModel(pane.current_visit.href) };
  }), [state.panes, presentations]);
  const active = panes.find(({ pane }) => pane.id === activeId)!;
  const rendered = (isMobile ? [active] : panes).map(item => {
    const isShown = shown.includes(item.pane.id);
    return {
      ...item,
      bodyKey: paneMountKey(item.route, item.pane.current_visit.id),
      shelved: !isMobile && !isShown,
      isPresented: isMobile || !hydrated ? item.pane.id === activeId : isShown,
    };
  });
  const inView = useMemo(() => new Set(isMobile ? [activeId] : shown), [activeId, isMobile, shown]);
  useStageWorkspace({ inView, active: activeId, single: isMobile || shown.length === 1 });

  const pendingFocus = useRef<string | null>(null);
  const destinationFocus = useRef<{ request: WorkspaceSelection; overlayGeneration: number } | null>(null);
  const requestedFocus = store.pendingPaneFocus;
  useLayoutEffect(() => {
    if (!requestedFocus) {
      destinationFocus.current = null;
      return;
    }
    if (destinationFocus.current?.request !== requestedFocus) {
      // This baseline follows the activation's own commit, not its former foreground.
      destinationFocus.current = { request: requestedFocus, overlayGeneration: getInteractionGeneration() };
      pendingFocus.current = null;
    }
    if (destinationFocus.current.overlayGeneration !== getInteractionGeneration()) {
      latestWorkspace().claimPaneFocus(requestedFocus);
      return;
    }
    if (interactionOwner) return;
    const workspace = latestWorkspace();
    const delivery = workspace.pendingPaneEntryDeliveryByPaneId.get(requestedFocus.paneId);
    if (delivery === requestedFocus && isFieldFocusDelivery(delivery)) return;
    const entry = delivery?.visitId === requestedFocus.visitId ? delivery.entry.kind : null;
    if (entry === "EditPageTitle" || entry === "EditNoteBody" || entry === "AppendNote" || entry === "FocusNote") {
      workspace.claimPaneFocus(requestedFocus);
      return;
    }
    const frame = requestAnimationFrame(() => {
      const workspace = latestWorkspace();
      if (workspace.pendingPaneFocus !== requestedFocus || hasActiveInteractionOwner()) return;
      const landmark = findPaneLandmarkFocusTarget(requestedFocus.paneId);
      if (landmark?.contains(document.activeElement)) {
        workspace.claimPaneFocus(requestedFocus);
        return;
      }
      const target = isMobile ? landmark : findPaneChromeFocusTarget(requestedFocus.paneId);
      if (target && workspace.claimPaneFocus(requestedFocus)) target.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [requestedFocus, interactionOwner, isMobile, latestWorkspace]);
  const focusPane = useCallback(
    (paneId: string) => {
      if (hasActiveInteractionOwner() || latestWorkspace().state.active_primary_pane_id !== paneId) {
        pendingFocus.current = null;
        return;
      }
      const target = isMobile
        ? findPaneLandmarkFocusTarget(paneId)
        : findPaneChromeFocusTarget(paneId);
      if (!target) return;
      target.focus({ preventScroll: true });
      pendingFocus.current = null;
    },
    [isMobile, latestWorkspace],
  );
  const requestPaneFocus = useCallback(
    (paneId: string) => {
      pendingFocus.current = paneId;
      requestAnimationFrame(() => {
        if (pendingFocus.current === paneId) focusPane(paneId);
      });
    },
    [focusPane],
  );
  const wasMobile = useRef(isMobile);
  // null: a mobile first mount moves focus into its pane, as a switch does.
  const wasActive = useRef<string | null>(null);
  useLayoutEffect(() => {
    const flipped = wasMobile.current !== isMobile;
    const switched = wasActive.current !== activeId;
    wasMobile.current = isMobile;
    wasActive.current = activeId;
    const workspace = latestWorkspace();
    if (workspace.pendingPaneFocus) return;
    if (hasActiveInteractionOwner()) {
      pendingFocus.current = null;
      return;
    }
    const delivery = workspace.pendingPaneEntryDeliveryByPaneId.get(activeId);
    // Authored entries own their focus while the actual editor becomes ready.
    const entry = delivery?.entry.kind;
    if (
      (isFieldFocusDelivery(delivery) || entry === "AppendNote" || entry === "FocusNote" || entry === "EditPageTitle" || entry === "EditNoteBody") &&
      delivery?.visitId === workspace.state.panes.find((pane) => pane.id === activeId)?.current_visit.id
    ) {
      pendingFocus.current = null;
      return;
    }
    if (pendingFocus.current) return focusPane(pendingFocus.current);
    // mobile mounts a newly active pane: focus moves into it.
    if (isMobile && switched) return focusPane(activeId);
    // a flip moves focus only when the focused element went away.
    const lost =
      document.activeElement === null ||
      document.activeElement === document.body;
    // A removed control's owner restores its specific successor after commit.
    // The pane fallback yields to that recovery and to intentional focus.
    if (flipped && lost) queueMicrotask(() => {
      if (document.activeElement === null || document.activeElement === document.body)
        focusPane(activeId);
    });
  }, [activeId, isMobile, focusPane, latestWorkspace]);
  useEffect(() => {
    const cancelFocus = () => {
      pendingFocus.current = null;
    };
    document.addEventListener("focusin", cancelFocus);
    document.addEventListener("pointerdown", cancelFocus);
    return () => {
      cancelFocus();
      document.removeEventListener("focusin", cancelFocus);
      document.removeEventListener("pointerdown", cancelFocus);
    };
  }, []);
  useEffect(() => {
    const cancelDestinationFocus = (event: Event) => {
      if (!isNavigationAttention(event)) return;
      const workspace = latestWorkspace();
      if (workspace.pendingPaneFocus) workspace.claimPaneFocus(workspace.pendingPaneFocus);
    };
    // Before React's document capture: the gesture creating a request cannot revoke it.
    for (const event of NAVIGATION_ATTENTION_EVENTS) window.addEventListener(event, cancelDestinationFocus, { capture: true, passive: true });
    return () => {
      for (const event of NAVIGATION_ATTENTION_EVENTS) window.removeEventListener(event, cancelDestinationFocus, true);
    };
  }, [latestWorkspace]);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isEditableTarget(event.target) || hasWorkspaceNavigationBlocker()) return;
      const key = (["pane-next", "pane-previous", "pane-shelve", "pane-alone"] as const)
        .find(id => matchesShortcut(SHORTCUTS[id], event, platform));
      if (!key) return;
      const workspace = latestWorkspace();
      const current = workspace.state.active_primary_pane_id;
      if (key === "pane-shelve") {
        const result = workspace.shelvePane(current);
        if (result !== "NotShown") event.preventDefault();
        if (result === "OnlyShownPane") say({ fact: "the desk keeps one pane open." });
      } else if (key === "pane-alone") {
        const result = workspace.openPaneAlone(current);
        if (!result) return;
        event.preventDefault();
        requestPaneFocus(result.paneId);
      } else {
        event.preventDefault();
        const result = workspace.activateAdjacentPane({ direction: key === "pane-next" ? "Next" : "Previous" });
        if (result.kind === "Activated") requestPaneFocus(result.paneId);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [latestWorkspace, platform, requestPaneFocus, say]);

  const [spineStops, setSpineStops] = useState<readonly string[]>([]);
  const restoreFocus = useRef<string | null>(null);
  const spineStand = useCallback((paneId: string) => rowRef.current?.querySelector<HTMLButtonElement>(
    `[data-spine][data-pane-id="${CSS.escape(paneId)}"] [data-spine-stand]`,
  ), []);
  useLayoutEffect(() => {
    const paneId = restoreFocus.current;
    if (paneId === null) return;
    restoreFocus.current = null;
    if (hasWorkspaceNavigationBlocker()) return;
    const target = spineStand(paneId);
    if (target) target.focus({ preventScroll: true });
    else if (!latestWorkspace().pendingPaneFocus) focusPane(paneId);
  }, [state.panes, focusPane, latestWorkspace, spineStand]);

  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [caret, setCaret] = useState<number | null>(null);
  const pointerId = useRef<number | null>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
  );
  const dropAt = (paneId: string, event: Event, dx: number, dy: number) => {
    const row = rowRef.current;
    const start = getEventCoordinates(event);
    if (!row || !start) return null;
    const bounds = row.getBoundingClientRect();
    const x = start.x + dx;
    const y = start.y + dy;
    if (x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom) return null;
    const siblings = Array.from(row.children).flatMap(element =>
      element instanceof HTMLElement && element.dataset.paneId && element.dataset.paneId !== paneId
        ? [{ id: element.dataset.paneId, rect: element.getBoundingClientRect() }] : []);
    if (!siblings.length) return null;
    const index = siblings.filter(({ rect }) => rect.left + rect.width / 2 < x).length;
    const next = siblings[index];
    return { beforePaneId: next?.id ?? null, left: (next?.rect.left ?? siblings.at(-1)!.rect.right) - bounds.left };
  };
  const finishDrag = () => {
    setDraggedId(null);
    setCaret(null);
  };
  const dragged = !isMobile ? panes.find(({ pane }) => pane.id === draggedId) : undefined;

  const activateFromContent = (paneId: string) => {
    pendingFocus.current = null;
    const workspace = latestWorkspace();
    if (workspace.state.active_primary_pane_id !== paneId) workspace.activatePane(paneId);
  };

  return (
    <section className={styles.host} aria-label="Workspace host">
      <title>{`${active.label} · Nexus`}</title>
      <DndContext
        sensors={sensors}
        autoScroll={false}
        accessibility={{
          announcements: {
            onDragStart: () => undefined, onDragOver: () => undefined,
            onDragEnd: () => undefined, onDragCancel: () => undefined,
          },
          screenReaderInstructions: { draggable: "" },
          restoreFocus: false,
        }}
        onDragStart={({ active, activatorEvent }) => {
          if (pointerId.current !== null) suppressPointerReleaseClick(pointerId.current);
          const paneId = String(active.id);
          setDraggedId(paneId);
          setCaret(dropAt(paneId, activatorEvent, 0, 0)?.left ?? null);
        }}
        onDragMove={({ active, activatorEvent, delta }: DragMoveEvent) => {
          setCaret(dropAt(String(active.id), activatorEvent, delta.x, delta.y)?.left ?? null);
        }}
        onDragCancel={finishDrag}
        onDragEnd={({ active, activatorEvent, delta }) => {
          finishDrag();
          const paneId = String(active.id);
          const drop = dropAt(paneId, activatorEvent, delta.x, delta.y);
          if (!drop || getBrowserViewportKind() !== "desktop" || hasWorkspaceNavigationBlocker()) return;
          const wrap = rowRef.current?.querySelector(`:scope > [data-pane-id="${CSS.escape(paneId)}"]`);
          if (wrap?.contains(document.activeElement)) restoreFocus.current = paneId;
          if (!store.movePane({ paneId, beforePaneId: drop.beforePaneId })) restoreFocus.current = null;
        }}
      >
        <div className={styles.canvasViewport} onPointerDownCapture={event => {
          if (event.isPrimary && event.button === 0) pointerId.current = event.pointerId;
        }}>
          <WorkspacePaneCanvas
            canvasRef={rowRef}
            panes={rendered.map(({ pane, bodyKey, isPresented }) => ({
              paneId: pane.id, visitId: pane.current_visit.id, bodyKey, isPresented,
            }))}
            several={!isMobile && shown.length > 1}
          >
            {rendered.flatMap(({ pane, route, label, detail, Glyph, bodyKey, shelved, isPresented }, index) => {
              const slotPx = isMobile ? null : slots.get(pane.id) ?? null;
              const nextShown = rendered.findIndex((item, at) => at > index && !item.shelved);
              const right = !shelved && slotPx !== null && nextShown !== -1 ? rendered[nextShown] : undefined;
              const rightPx = right ? slots.get(right.pane.id) : undefined;
              const runIds = shelved ? rendered.slice(
                rendered.findLastIndex((item, at) => at < index && !item.shelved) + 1,
                nextShown === -1 ? undefined : nextShown,
              ).map(item => item.pane.id) : [];
              const startsRun = runIds[0] === pane.id;
              const spokenName = panes.some(item => item.pane.id !== pane.id && item.label === label)
                ? [label, detail, `pane ${index + 1} of ${panes.length}`].filter(Boolean).join(", ") : label;
              const secondary = pane.secondary?.visibility === "visible" ? pane.secondary : null;
              return [
                // Keep keyed wraps under the canvas when a run splits or joins.
                ...(startsRun ? [<div key={`run:${pane.id}`} className="sr-only" role="toolbar" aria-label="Shelved panes"
                  aria-owns={runIds.map(id => `desk-spine-${id}`).join(" ")} />] : []),
                <PaneWrap
                  key={pane.id}
                  id={shelved ? `desk-spine-${pane.id}` : undefined}
                  paneId={pane.id}
                  mobile={isMobile}
                  shelved={shelved}
                  style={shelved || isMobile ? undefined : slotPx === null
                    ? { flex: `${(pane.primary_width_px ?? columnWidthPx) + (secondary?.width_px ?? 0)} 1 0`, minWidth: FLOOR_PX }
                    : { width: slotPx }}
                  onFocus={shelved ? event => {
                    if (!(event.target instanceof Element) || !event.target.closest("[data-spine]")) return;
                    setSpineStops(previous => [pane.id, ...previous.filter(id => !runIds.includes(id))]);
                  } : undefined}
                  onKeyDown={shelved ? event => {
                    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
                      event.shiftKey || event.nativeEvent.isComposing || event.target !== spineStand(pane.id)) return;
                    const next = nextRovingIndexForKey({
                      key: event.key, currentIndex: runIds.indexOf(pane.id), itemCount: runIds.length,
                      orientation: "horizontal",
                    });
                    if (next === null) return;
                    event.preventDefault();
                    spineStand(runIds[next]!)?.focus({ preventScroll: true });
                  } : undefined}
                >
                  {shelved ? <PaneSpine
                    paneId={pane.id}
                    name={label}
                    spokenName={spokenName}
                    glyph={<Glyph aria-hidden size={16} />}
                    tabStop={(spineStops.find(id => runIds.includes(id)) ?? runIds[0]) === pane.id}
                    onOpen={event => {
                      if (event.altKey || event.ctrlKey || event.metaKey || hasWorkspaceNavigationBlocker()) return;
                      store.activateWorkspacePane({ paneId: pane.id, disposition: { kind: event.shiftKey ? "Fork" : "Follow" } });
                    }}
                    onClose={() => {
                      if (hasWorkspaceNavigationBlocker()) return;
                      const next = rendered.slice(index + 1).find(item => item.shelved);
                      const previous = rendered.slice(0, index).findLast(item => item.shelved);
                      // The store requests pane focus only for a close of a shown pane.
                      restoreFocus.current = next?.pane.id ?? previous?.pane.id ?? activeId;
                      if (!store.closePane(pane.id)) restoreFocus.current = null;
                    }}
                  /> : null}
                  <div className={styles.slot} hidden={shelved} inert={shelved || undefined}
                    onPointerDown={event => {
                      if (event.button === 0 && event.currentTarget.contains(event.target as Node)) activateFromContent(pane.id);
                    }}
                    onFocusCapture={event => {
                      if (event.currentTarget.contains(event.target as Node)) activateFromContent(pane.id);
                    }}
                  >
                    <PaneRouteErrorBoundary
                      paneId={pane.id}
                      visitId={pane.current_visit.id}
                      isActive={pane.id === activeId}
                      resetKey={`${pane.id}:${pane.current_visit.id}:${route.routeKey}`}
                      onBack={pane.history.back.length ? intent => {
                        store.goBackPane(pane.id, { disposition: { kind: intent === "new_pane" ? "Fork" : "Follow" } });
                      } : null}
                    >
                      <PaneShell pane={pane} bodyKey={bodyKey} route={route} label={label}
                        isActive={pane.id === activeId} isMobile={isMobile}
                        isPresented={isPresented} slotPx={slotPx}
                      >
                        <PaneContent key={bodyKey} routeId={route.id} pathname={route.pathname} isPresented={isPresented} />
                      </PaneShell>
                    </PaneRouteErrorBoundary>
                  </div>
                  {right && rightPx !== undefined && slotPx !== null ? <ResizeHandle
                    edge="trailing"
                    label={`Resize ${label} and ${right.label}`}
                    controls={`${pane.id}-body ${right.pane.id}-body`}
                    widthPx={slotPx}
                    minWidthPx={FLOOR_PX + (secondary ? COMPANION_MIN_WIDTH_PX : 0)}
                    maxWidthPx={slotPx + rightPx - FLOOR_PX -
                      (right.pane.secondary?.visibility === "visible" ? COMPANION_MIN_WIDTH_PX : 0)}
                    onResize={px => store.resizePanes({ kind: "Rule", leftId: pane.id, rightId: right.pane.id, leftPx: px })}
                  /> : null}
                </PaneWrap>,
              ];
            })}
          </WorkspacePaneCanvas>
          {!isMobile && caret !== null ? <div className={styles.caret} style={{ left: caret }} /> : null}
          <StageAnchor kind="Root" />
          <RetainedActionFeedback />
          <WorkspaceSessionNotice />
        </div>
        {dragged ? createPortal(
          <DragOverlay
            adjustScale={false}
            dropAnimation={null}
            modifiers={[({ transform, activatorEvent, activeNodeRect }) => {
              const start = activatorEvent && getEventCoordinates(activatorEvent);
              return start && activeNodeRect ? {
                ...transform, x: transform.x + start.x - activeNodeRect.left - (desk?.spinePx ?? activeNodeRect.width) / 2,
              } : transform;
            }]}
          >
            <div className={styles.ghost} inert>
              <PaneSpine paneId={dragged.pane.id} name={dragged.label} spokenName={dragged.label}
                glyph={<dragged.Glyph aria-hidden size={16} />} tabStop={false}
                onOpen={() => undefined} onClose={() => undefined} />
            </div>
          </DragOverlay>,
          document.body,
        ) : null}
      </DndContext>
    </section>
  );
}
