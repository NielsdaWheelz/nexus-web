"use client";

import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { PaneRouteErrorBoundary } from "@/components/workspace/PaneRouteErrorBoundary";
import PaneShell from "@/components/workspace/PaneShell";
import WorkspacePaneCanvas from "@/components/workspace/WorkspacePaneCanvas";
import WorkspacePaneStrip from "@/components/workspace/WorkspacePaneStrip";
import { usePaneCanvas } from "@/components/workspace/usePaneCanvas";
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
import { getInteractionGeneration, hasActiveInteractionOwner, useInteractionOwner } from "@/lib/ui/overlay";
import { isNavigationAttention, NAVIGATION_ATTENTION_EVENTS } from "@/lib/ui/eventTarget";
import { useIsMobileViewport } from "@/lib/ui/useIsMobileViewport";
import { useAdjacentPaneKeybindings } from "@/lib/workspace/adjacentPaneKeybindings";
import {
  findPaneChromeFocusTarget,
  findPaneLandmarkFocusTarget,
} from "@/lib/workspace/paneDom";
import { isFieldFocusDelivery } from "@/lib/workspace/targetActivation";
import { primaryWidth } from "@/lib/workspace/paneSizing";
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
  const local = props.routeId === "unsupported" || ["downloads", "settingsAccount", "settingsAppearance", "settingsKeybindings",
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

/**
 * The workspace's layout: the strip and the horizontal canvas on desktop, the
 * one active pane on mobile; the browser title; and which pane holds focus
 * when activation or the layout changes. It knows nothing of pane chrome.
 */
export default function WorkspaceHost() {
  const store = useWorkspaceStore();
  const { state, columnWidthPx } = store;
  const [paneDefaults, setPaneDefaults] = useState(() => new Map(state.panes.map(pane => [pane.id, columnWidthPx])));
  if (paneDefaults.size !== state.panes.length || state.panes.some(pane => !paneDefaults.has(pane.id))) {
    setPaneDefaults(new Map(state.panes.map(pane => [pane.id, paneDefaults.get(pane.id) ?? columnWidthPx])));
  }
  const presentations = useWorkspacePresentations();
  const activeId = state.active_primary_pane_id;
  const isMobile = useIsMobileViewport();
  const latestWorkspace = useLatestWorkspace();
  const interactionOwner = useInteractionOwner();
  const maximized = store.desktopMaximized && !isMobile;
  const panes = useMemo(
    () =>
      state.panes.map((pane) => {
        const presentation = presentations.forVisit(pane.current_visit);
        return {
          pane,
          route: resolvePaneRouteModel(pane.current_visit.href),
          label: presentation.title,
          mediaKind: presentation.mediaKind,
        };
      }),
    [state.panes, presentations],
  );
  const active = panes.find(({ pane }) => pane.id === activeId)!;
  const rendered = (isMobile ? [active] : panes).map((item) => ({
    ...item,
    bodyKey: paneMountKey(item.route, item.pane.current_visit.id),
    isVisible: item.pane.visibility === "visible" && (!maximized || item.pane.id === activeId),
  }));
  const canvas = usePaneCanvas({
    mode: isMobile ? "Disabled" : maximized ? "Maximized" : "Canvas",
    paneIds: panes.map(({ pane }) => pane.id),
  });
  useStageWorkspace({ inView: canvas.fullyInViewPaneIds, active: activeId, single: isMobile || maximized });

  // ---- focus follows activation; a layout flip only repairs lost focus ----
  const pendingFocus = useRef<string | null>(null);
  const contentActivation = useRef<string | null>(null);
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
      contentActivation.current = null;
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
      contentActivation.current = null;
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
    if (contentActivation.current === activeId || hasActiveInteractionOwner()) {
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
  const { scrollPaneIntoView } = canvas;
  useLayoutEffect(() => {
    const contentOrigin = contentActivation.current === activeId;
    contentActivation.current = null;
    if (!contentOrigin) scrollPaneIntoView(activeId);
  }, [activeId, scrollPaneIntoView]);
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
  useAdjacentPaneKeybindings({ onActivated: requestPaneFocus });

  const activateFromContent = (paneId: string) => {
    pendingFocus.current = null;
    const workspace = latestWorkspace();
    if (workspace.state.active_primary_pane_id === paneId) return;
    contentActivation.current = paneId;
    canvas.releaseHeldTarget();
    workspace.activatePane(paneId);
  };

  return (
    <section className={styles.host} aria-label="Workspace host"
      onPointerOver={event => {
        const host = event.currentTarget;
        for (const element of host.querySelectorAll("[data-brushed]")) element.removeAttribute("data-brushed");
        if (isMobile || !(event.target instanceof Element)) return;
        const chip = event.target.closest<HTMLElement>("[data-strip-pane-id]");
        if (chip && !chip.hasAttribute("data-active")) {
          host.querySelector(`[data-pane-id="${CSS.escape(chip.dataset.stripPaneId!)}"]`)?.setAttribute("data-brushed", "");
          return;
        }
        const wrap = event.target.closest("[data-pane-header]")?.closest<HTMLElement>("[data-pane-id]");
        if (wrap && wrap.dataset.paneId !== activeId)
          host.querySelector(`[data-strip-pane-id="${CSS.escape(wrap.dataset.paneId!)}"]`)?.setAttribute("data-brushed", "");
      }}
      onPointerLeave={event => {
        for (const element of event.currentTarget.querySelectorAll("[data-brushed]")) element.removeAttribute("data-brushed");
      }}>
      {/* the only writer of the browser title: inactive panes never race it. */}
      <title>{`${active.label} · Nexus`}</title>
      {isMobile ? null : (
        <WorkspacePaneStrip
          state={state}
          isMaximized={store.desktopMaximized}
          subscribeSpans={canvas.subscribeSpans}
          items={panes.map(({ pane, label, mediaKind }) => ({
            paneId: pane.id,
            href: pane.current_visit.href,
            label,
            mediaKind,
            isActive: pane.id === activeId,
            minimized: pane.visibility === "minimized",
          }))}
          onActivate={(paneId, disposition) => {
            contentActivation.current = null;
            const result = store.activateWorkspacePane({ paneId, disposition });
            if (result && result.kind !== "Cancelled") scrollPaneIntoView(result.paneId);
            return result;
          }}
          onMaximize={store.maximizePane}
          onRestoreCanvas={store.restoreCanvas}
          onMove={store.movePane}
          onMinimize={store.minimizePane}
          onClose={store.closePane}
        />
      )}
      <div className={styles.canvasViewport}>
        <WorkspacePaneCanvas
          canvasRef={canvas.ref}
          panes={rendered.map(({ pane, bodyKey, isVisible }) => ({
            paneId: pane.id,
            visitId: pane.current_visit.id,
            bodyKey,
            isVisible,
          }))}
          maximized={maximized}
          onWheel={canvas.onWheel}
        >
          {rendered.map(({ pane, route, label, bodyKey, isVisible }) => {
            const defaultWidth = paneDefaults.get(pane.id) ?? columnWidthPx;
            const slot = primaryWidth({
              storedPx: pane.primary_width_px,
              columnPx: defaultWidth,
              routeMaxPx: route.width.maxWidthPx,
              intrinsicPx: null,
            });
            return (
              <div
                key={pane.id}
                className={styles.paneWrap}
                data-pane-id={pane.id}
                data-active={pane.id === activeId}
                data-mobile={isMobile}
                data-maximized={maximized || undefined}
                hidden={!isVisible}
                inert={!isVisible || undefined}
                onPointerDown={(event) => {
                  if (event.button === 0 && event.currentTarget.contains(event.target as Node)) {
                    canvas.releaseHeldTarget();
                    activateFromContent(pane.id);
                  }
                }}
                onFocusCapture={(event) => {
                  if (event.currentTarget.contains(event.target as Node))
                    activateFromContent(pane.id);
                }}
              >
                <PaneRouteErrorBoundary
                  paneId={pane.id}
                  visitId={pane.current_visit.id}
                  isActive={pane.id === activeId}
                  resetKey={`${pane.id}:${pane.current_visit.id}:${route.routeKey}`}
                  slotMinWidth={isMobile || maximized ? "100%" : `${slot.widthPx}px`}
                  onBack={pane.history.back.length ? intent => {
                    store.goBackPane(pane.id, { disposition: { kind: intent === "new_pane" ? "Fork" : "Follow" } });
                  } : null}
                >
                  <PaneShell
                    pane={pane}
                    bodyKey={bodyKey}
                    route={route}
                    label={label}
                    isActive={pane.id === activeId}
                    isMobile={isMobile}
                    isVisible={isVisible}
                    isPresented={isVisible && (pane.id === activeId || canvas.inViewPaneIds.has(pane.id))}
                    isMaximized={maximized}
                    availableWidthPx={canvas.availableWidthPx}
                    columnWidthPx={defaultWidth}
                    onChromeMouseDown={canvas.onChromeMouseDown}
                  >
                    <PaneContent
                      key={bodyKey}
                      routeId={route.id}
                      pathname={route.pathname}
                      isPresented={isVisible && (pane.id === activeId || canvas.inViewPaneIds.has(pane.id))}
                    />
                  </PaneShell>
                </PaneRouteErrorBoundary>
              </div>
            );
          })}
        </WorkspacePaneCanvas>
        {canvas.edges.start ? (
          <div className={styles.edgeFade} data-side="start" />
        ) : null}
        {canvas.edges.end ? (
          <div className={styles.edgeFade} data-side="end" />
        ) : null}
        <StageAnchor kind="Root" />
          <RetainedActionFeedback />
          <WorkspaceSessionNotice />
      </div>
    </section>
  );
}
