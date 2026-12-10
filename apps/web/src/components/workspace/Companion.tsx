"use client";

import * as Icon from "@/lib/ui/icons";
import {
  useCallback,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { RulingRegion } from "@/components/feedback/Ruling";
import { paneSourceKey, usePaneRuntime } from "@/lib/panes/paneRuntime";
import { FindResults } from "@/components/find/FindBar";
import { observeScrollMotion, type ScrollMotion } from "@/lib/collections/scrollMotion";
import { CompanionScrollMotion } from "@/lib/workspace/paneReturnMemento";
import ContextualActionMenu from "@/components/resources/ContextualActionMenu";
import HeaderMenuButton from "@/components/menus/HeaderMenuButton";
import Button from "@/components/ui/Button";
import MobileSheet from "@/components/ui/MobileSheet";
import MobileFullScreenTask from "@/components/ui/MobileFullScreenTask";
import { TabList } from "@/components/ui/Tabs";
import compact from "@/components/ui/CompactChrome.module.css";
import type { CompanionPresentation } from "@/components/workspace/companionPresentation";
import ResizeHandle from "@/components/workspace/ResizeHandle";
import type { FindController } from "@/lib/find/useFind";
import {
  usePaneChromeState,
  type PaneChromeState,
  type PaneChromeStore,
  type PaneCompanion,
  type PaneCompanionAction,
} from "@/lib/panes/paneChrome";
import {
  COMPANION_MIN_WIDTH_PX,
  companionWidthPx,
  paneSecondaryRegionId,
  SECONDARY_SURFACES,
  type WorkspaceSecondarySurfaceId,
} from "@/lib/panes/paneSecondaryModel";
import type { CanonicalResourceRef } from "@/lib/sharing/types";
import type { Subject } from "@/lib/menus/subject";
import {
  hasActiveInteractionOwner,
  isTopmostInteractionOwner,
  OverlayContext,
  useInteractionBlocked,
  type Layer,
} from "@/lib/ui/overlay";
import type { WorkspaceSecondaryPane } from "@/lib/workspace/model";
import {
  findPaneChromeFocusTarget,
  findPaneLandmarkFocusTarget,
} from "@/lib/workspace/paneDom";
import type { SecondaryPanePatch } from "@/lib/workspace/store";
import styles from "./Companion.module.css";

type TabId = WorkspaceSecondarySurfaceId | "find-results";
const title = (id: TabId) =>
  id === "find-results" ? "search results" : SECONDARY_SURFACES[id].title;

function published(
  companion: PaneCompanion | null,
  surfaceId: WorkspaceSecondarySurfaceId,
): boolean {
  return (
    companion?.surfaces.some((surface) => surface.id === surfaceId) ?? false
  );
}

/** A stored Companion shows its remembered tab while published, else the default. */
function shownSurface(
  companion: PaneCompanion,
  secondary: WorkspaceSecondaryPane,
): WorkspaceSecondarySurfaceId {
  return published(companion, secondary.active_surface_id)
    ? secondary.active_surface_id
    : companion.defaultSurfaceId;
}

export type CompanionController = ReturnType<typeof createCompanionController>;

/**
 * Commands act on the current presentation. Durable patches belong to the
 * companion occurrence that supplied the controls. Find's
 * results are this pane's transient tab. A command acts only on a surface the
 * pane publishes now, and nothing but a command opens, closes or retargets it.
 */
export function createCompanionController(input: {
  readonly paneId: string;
  readonly chrome: PaneChromeStore;
  readonly latest: () => {
    readonly secondary: WorkspaceSecondaryPane | null;
    readonly presentation: CompanionPresentation;
    readonly isVisible: boolean;
  };
  readonly requestSecondarySurface: (
    paneId: string,
    surfaceId: WorkspaceSecondarySurfaceId,
  ) => void;
  readonly patchSecondary: ((patch: SecondaryPanePatch) => void) | null;
}) {
  const { paneId, chrome, latest, patchSecondary } = input;
  const focusLater = (resolve: () => HTMLElement | null) => {
    const from = document.activeElement;
    requestAnimationFrame(() => {
      const target = resolve();
      if (!latest().isVisible || !target?.isConnected || target.closest("[hidden], [inert]") ||
        hasActiveInteractionOwner() ||
        (document.activeElement !== from && document.activeElement !== document.body)) return;
      target.focus({ preventScroll: true });
    });
  };
  const open = (surfaceId: WorkspaceSecondarySurfaceId) => {
    chrome.skipReturnFocus = false;
    chrome.set({ results: null });
    input.requestSecondarySurface(paneId, surfaceId);
  };
  const controller = {
    /** null opens the remembered tab while published, else the default. */
    requestSecondarySurface(
      surfaceId: WorkspaceSecondarySurfaceId | null,
      options?: { readonly returnFocusTo?: HTMLElement | null },
    ) {
      const { companion } = chrome.get();
      const { secondary } = latest();
      const target =
        surfaceId ??
        (companion && secondary?.group_id === companion.groupId
          ? shownSurface(companion, secondary)
          : companion?.defaultSurfaceId);
      if (!target || !published(companion, target)) return;
      // commands without an invoker return to the pane, preserving its viewport.
      const opener = options?.returnFocusTo ?? findPaneLandmarkFocusTarget(paneId);
      chrome.returnFocus = opener?.isConnected ? opener : null;
      open(target);
    },
    /** Collapses it; focus goes to `focusAfterClose`, else its opener, else the pane chrome. */
    closeSecondaryPane(options?: {
      readonly focusAfterClose?: HTMLElement | null;
      readonly restoreFocus?: boolean;
    }) {
      chrome.skipReturnFocus = options?.restoreFocus === false;
      const results = chrome.get().results;
      if (results) chrome.set({ results: { ...results, expanded: false } });
      const destination = options?.focusAfterClose;
      const opener = chrome.returnFocus;
      chrome.returnFocus = destination?.isConnected
        ? destination
        : opener?.isConnected
          ? opener
          : null;
      patchSecondary?.({ visibility: "collapsed" });
      // a covering frame returns focus to `returnFocus` as it closes.
      if (latest().presentation !== "Column") return;
      if (!chrome.skipReturnFocus) {
        const target = chrome.returnFocus;
        focusLater(() => target ?? findPaneChromeFocusTarget(paneId));
      }
      chrome.returnFocus = null;
    },
    /** The Inspector: closes the durable Companion shown open, else opens it. */
    toggleSecondaryPane(options?: {
      readonly returnFocusTo?: HTMLElement | null;
    }) {
      if (companionExpanded(chrome.get(), latest().secondary))
        controller.closeSecondaryPane();
      else controller.requestSecondarySurface(null, options);
    },
    /** A tab: over Find's results it ends them and opens that durable tab. */
    select(surfaceId: WorkspaceSecondarySurfaceId) {
      const { companion, results } = chrome.get();
      if (!published(companion, surfaceId)) return;
      if (results) open(surfaceId);
      else patchSecondary?.({ active_surface_id: surfaceId });
    },
    /** One width per pane: the durable record's once it exists. */
    resize(widthPx: number) {
      const { results } = chrome.get();
      if (patchSecondary) patchSecondary({ width_px: widthPx });
      else if (results) chrome.set({ results: { ...results, widthPx } });
    },
    showResults(opener: HTMLElement) {
      chrome.skipReturnFocus = false;
      const { results } = chrome.get();
      chrome.returnFocus = opener;
      chrome.set({
        results: {
          expanded: true,
          widthPx: results?.widthPx ?? companionWidthPx(null),
        },
      });
    },
    closeResults() {
      chrome.skipReturnFocus = false;
      if (latest().presentation !== "Column") {
        // Collapse before ending Find, so its former durable tab never flashes.
        patchSecondary?.({ visibility: "collapsed" });
        chrome.set({ results: null });
        return;
      }
      const opener = chrome.returnFocus;
      chrome.returnFocus = null;
      chrome.set({ results: null });
      focusLater(() => opener);
    },
    /** Revealing a source closes covering UI; a column keeps its place. */
    revealPrimary({ focusTarget }: { readonly focusTarget: HTMLElement }) {
      if (latest().presentation === "Column") focusLater(() => focusTarget);
      else controller.closeSecondaryPane({ focusAfterClose: focusTarget });
    },
    /** A preview hides covering results and yields attention to the primary pane. */
    previewed() {
      const { results } = chrome.get();
      if (!results || latest().presentation === "Column") return;
      chrome.skipReturnFocus = true;
      chrome.set({ results: { ...results, expanded: false } });
      focusLater(() => findPaneLandmarkFocusTarget(paneId));
    },
  };
  return controller;
}

/** The Inspector header action: shown iff the pane publishes a Companion. */
export function companionAction(
  controller: CompanionController,
  paneId: string,
  expanded: boolean,
): PaneCompanionAction {
  const menuLabels = {
    collapsed: "Show inspector",
    expanded: "Hide inspector",
  };
  return {
    kind: "command",
    id: "resource-inspector-companion",
    label: "Inspector",
    icon: <Icon.Inspector aria-hidden="true" />,
    // the controller owns focus return.
    restoreFocusOnClose: false,
    state: expanded
      ? {
          kind: "disclosure",
          expanded: true,
          controls: paneSecondaryRegionId(paneId),
          menuLabels,
        }
      : { kind: "disclosure", expanded: false, menuLabels },
    onSelect: ({ triggerEl }) =>
      controller.toggleSecondaryPane({ returnFocusTo: triggerEl }),
  };
}

/** Whether the durable Companion is shown open, not under Find's results. */
export function companionExpanded(
  { chrome, companion, results }: PaneChromeState,
  secondary: WorkspaceSecondaryPane | null,
): boolean {
  return (
    !(
      results !== null &&
      chrome?.query?.kind === "Find" &&
      chrome.query.session.controller !== null
    ) &&
    companion !== null &&
    secondary?.group_id === companion.groupId &&
    secondary.visibility === "visible"
  );
}

/** The destination contributes its real modal ancestry to the retained subtree. */
function CompanionSlot({
  presentation,
  mount,
}: {
  readonly presentation: CompanionPresentation;
  readonly mount: (
    slot: HTMLDivElement,
    parent: Layer | null,
    presentation: CompanionPresentation,
  ) => (() => void) | undefined;
}) {
  const slot = useRef<HTMLDivElement>(null);
  const parent = useContext(OverlayContext);
  useLayoutEffect(
    () => mount(slot.current!, parent, presentation),
    [mount, parent, presentation],
  );
  return <div ref={slot} className={styles.slot} />;
}

/** One inspector subtree moves between presentations without losing drafts. */
export default function Companion(props: {
  readonly paneId: string;
  readonly presentation: CompanionPresentation;
  readonly isVisible: boolean;
  readonly maxWidthPx: number;
  readonly chrome: PaneChromeStore;
  readonly controller: CompanionController;
  readonly secondary: WorkspaceSecondaryPane | null;
  readonly find: FindController | null;
  readonly resourceRef: CanonicalResourceRef | undefined;
  readonly headerMenu: Subject | undefined;
  readonly resourceTitle: string;
}): ReactNode {
  const { paneId, presentation, isVisible, chrome, controller, secondary, find } = props;
  const { companion, results } = usePaneChromeState(chrome);
  const baseId = useId();
  const regionId = paneSecondaryRegionId(paneId);
  const tabRefs = useRef(new Map<TabId, HTMLButtonElement>());
  const closeRef = useRef<HTMLButtonElement>(null);
  const asideRef = useRef<HTMLElement>(null);
  const [motion, setMotion] = useState<ScrollMotion>("still");
  const position = useRef<{input: number; settledTop: number | null}>({input: 0, settledTop: null});
  const scrollMotion = useMemo(() => ({motion, position}), [motion]);
  const observeBody = useCallback((port: HTMLDivElement | null) => {
    if (port === null) return;
    setMotion("still");
    const stop = observeScrollMotion(port, next => {
      position.current.settledTop = next === "still" ? port.scrollTop : null;
      setMotion(next);
    }, undefined, () => {
      position.current.input++;
      position.current.settledTop = null;
    });
    return () => {
      stop();
      position.current.input++;
      position.current.settledTop = null;
    };
  }, []);
  const [host] = useState(() => {
    if (typeof document === "undefined") return null;
    const element = document.createElement("div");
    element.className = styles.host;
    return element;
  });
  const slipContent = useRef(host);
  const runtime = usePaneRuntime();
  const source = runtime ? paneSourceKey(runtime) : paneId;
  const [portalParent, setPortalParent] = useState<Layer | null>(null);
  const focusAfterMove = useRef<HTMLElement | null>(null);
  const [admitted, setAdmitted] = useState(false);
  const blocked = useInteractionBlocked(regionId);
  const resultsShown = results !== null && find !== null;
  const durable =
    companion && secondary?.group_id === companion.groupId ? companion : null;
  const activeId: TabId | null = resultsShown
    ? "find-results"
    : durable && secondary
      ? shownSurface(durable, secondary)
      : null;
  const rulingRegion = JSON.stringify([source, activeId, props.resourceRef ?? null, companion?.groupId ?? null]);
  const open = resultsShown
    ? results.expanded
    : durable !== null && secondary?.visibility === "visible";
  const tabs: { readonly id: TabId; readonly body: ReactNode }[] = [
    ...(companion?.surfaces ?? []),
  ];
  if (resultsShown)
    tabs.push({
      id: "find-results",
      body: <FindResults find={find} onPreviewed={controller.previewed} />,
    });
  const close = resultsShown
    ? controller.closeResults
    : () => controller.closeSecondaryPane();
  const widthPx = Math.min(
    props.maxWidthPx,
    companionWidthPx(secondary ? secondary.width_px : results?.widthPx ?? null),
  );
  const latest = useRef({ activeId, isVisible, open, presentation });
  latest.current = { activeId, isVisible, open, presentation };
  const headerRef = useCallback((element: HTMLElement | null) => {
    if (!element) return;
    // Ref cleanup precedes DOM removal; the slot's cleanup can run afterward.
    return () => {
      const focused = document.activeElement;
      if (latest.current.open && focused instanceof HTMLElement && element.contains(focused))
        focusAfterMove.current = focused;
    };
  }, []);
  const mount = useCallback((
    slot: HTMLDivElement,
    parent: Layer | null,
    destination: CompanionPresentation,
  ) => {
    if (!host) return;
    slot.append(host);
    setPortalParent(parent);
    const from = document.activeElement;
    // The retained portal's replacement header refs commit after this slot.
    const frame = requestAnimationFrame(() => {
      if (destination !== "Column") return;
      const previous = focusAfterMove.current;
      focusAfterMove.current = null;
      if (!previous || !latest.current.isVisible || !latest.current.open ||
        (hasActiveInteractionOwner() && !isTopmostInteractionOwner(regionId)) ||
        (document.activeElement !== from && document.activeElement !== document.body)) return;
      const target = previous.isConnected && !previous.closest("[hidden], [inert]")
        ? previous
        : previous.matches('[data-companion-close="true"]')
          ? closeRef.current
          : (latest.current.activeId && tabRefs.current.get(latest.current.activeId)) ?? closeRef.current;
      target?.focus({ preventScroll: true });
    });
    return () => {
      cancelAnimationFrame(frame);
      const focused = document.activeElement;
      if (!latest.current.open) focusAfterMove.current = null;
      else if (focused instanceof HTMLElement &&
        (host.contains(focused) || parent?.element?.contains(focused)))
        focusAfterMove.current = focused;
      // The frame ref may already be detached while its header still has focus.
      else if (focused !== document.body && focused !== focusAfterMove.current)
        focusAfterMove.current = null;
      host.remove();
    };
  }, [host, regionId]);

  const wantsCover = presentation !== "Column" && isVisible && open;
  useLayoutEffect(() => {
    if (!wantsCover) {
      setAdmitted(false);
      return;
    }
    if (admitted || blocked ||
      (hasActiveInteractionOwner() && !isTopmostInteractionOwner(regionId))) return;
    // A promotion uses the live external opener; a focused inspector input
    // keeps the opener already recorded by the command that opened it.
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && focused !== document.body &&
      !host?.contains(focused) && !focused.closest("[hidden], [inert]")) {
      chrome.returnFocus = focused;
    }
    setAdmitted(true);
  }, [wantsCover, admitted, blocked, regionId, chrome, host]);
  const coveringActive = wantsCover && admitted;

  // a command opening the desktop column scrolls it into the canvas, so its ✕
  // is reachable. this follows what the commands wrote, not the column showing:
  // a mount, a late publication or a breakpoint round trip reveals nothing.
  const opened = results
    ? results.expanded && "find-results"
    : secondary?.visibility === "visible" && secondary.group_id;
  const wasOpened = useRef(opened);
  useLayoutEffect(() => {
    if (opened && opened !== wasOpened.current && presentation === "Column" && isVisible)
      asideRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
    wasOpened.current = opened;
  }, [opened, presentation, isVisible]);
  // reveal the active tab without moving focus or scrolling the pane's ancestors.
  useLayoutEffect(() => {
    const tab = activeId ? tabRefs.current.get(activeId) : undefined;
    const list = tab?.parentElement;
    if (!tab || !list) return;
    const reveal = () => {
      const t = tab.getBoundingClientRect();
      const l = list.getBoundingClientRect();
      if (t.left < l.left) list.scrollLeft += t.left - l.left;
      else if (t.right > l.right) list.scrollLeft += t.right - l.right;
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(list);
    observer.observe(tab);
    return () => observer.disconnect();
  }, [activeId, tabs.length, presentation, coveringActive, open]);

  const columnKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (presentation !== "Column" || !isVisible || event.key !== "Escape" ||
      event.defaultPrevented || event.nativeEvent.isComposing ||
      event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
      hasActiveInteractionOwner() || !event.currentTarget.contains(event.target as Node)) return;
    event.preventDefault();
    event.stopPropagation();
    close();
  };
  const select = (id: TabId) => {
    if (id !== "find-results") controller.select(id);
    // Every target tab already exists; deferred focus could reclaim a later editor.
    if (latest.current.isVisible &&
      (!hasActiveInteractionOwner() || isTopmostInteractionOwner(regionId))) {
      tabRefs.current.get(id)?.focus({ preventScroll: true });
    }
  };
  const hasTabs = tabs.length > 1;
  const tabList = hasTabs && activeId !== null ? (
    <TabList
      value={activeId}
      aria-label="Secondary surfaces"
      className={styles.tabs}
      onSelect={select}
      items={tabs.map(({ id }) => {
        return {
          value: id,
          id: `${baseId}-${id}-tab`,
          panelId: `${baseId}-${id}-panel`,
          label: title(id),
          ref: (element: HTMLButtonElement | null) => {
            if (element) tabRefs.current.set(id, element);
            else tabRefs.current.delete(id);
          },
        };
      })}
    />
  ) : null;
  const header = (requestDismiss: () => void) => {
    const resourceMenu = presentation === "Column" || !props.resourceRef ? null
      : props.headerMenu ? <HeaderMenuButton subject={props.headerMenu} returnFocus={() => closeRef.current} />
      : <ContextualActionMenu navigation={null}
        sections={[]}
        resourceRef={props.resourceRef}
        title={props.resourceTitle}
        subjectKey={`companion:${paneId}:${activeId}:${props.resourceRef}`}
      />;
    const closeButton = (
      <Button
        ref={closeRef}
        iconOnly
        aria-label={companion ? "close inspector" : "close search results"}
        data-companion-close="true"
        onClick={requestDismiss}
        icon={<Icon.Dismiss aria-hidden="true" />} />
    );
    return presentation === "FullScreen" ? (
      <header ref={headerRef} className={`${styles.fullScreenHeader} ${compact.compact}`}>
        <div className={styles.identity}>
          <h2 className={styles.identityTitle}>{props.resourceTitle}</h2>
          {resourceMenu}
          {closeButton}
        </div>
        {tabList}
      </header>
    ) : (
      <header ref={headerRef} className={`${styles.header} ${compact.compact}`}>
        {tabList ?? <span className={styles.soloTitle}>{activeId && title(activeId)}</span>}
        {resourceMenu}
        {closeButton}
      </header>
    );
  };
  const initialFocus = (container: HTMLElement) => {
    const previous = focusAfterMove.current;
    focusAfterMove.current = null;
    if (previous?.isConnected && container.contains(previous) && !previous.closest("[hidden], [inert]"))
      return previous;
    return container.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
      ?? container.querySelector<HTMLElement>('[data-companion-close="true"]');
  };
  const returnFocusTo = () => {
    const target = chrome.returnFocus;
    // The overlay owner releases inertness after frame cleanup.
    return target?.isConnected && !host?.contains(target) && !target.closest("[hidden]")
      ? { element: target, preventScroll: true as const }
      : null;
  };
  const returnFocusFallback = () => {
    const target = document.querySelector(`[data-pane-id="${CSS.escape(paneId)}"]`)
      ?.querySelector<HTMLElement>('[data-pane-focus-landmark="true"]');
    return target?.isConnected && !target.closest("[hidden]")
      ? { element: target, preventScroll: true as const }
      : null;
  };
  const skipReturnFocus = (retiring: CompanionPresentation) =>
    chrome.skipReturnFocus || !latest.current.isVisible || latest.current.presentation !== retiring;
  // every tab's panel stays in the dom; only the active one mounts its body.
  const panels = tabs.map(({ id, body }) => (
    <div
      key={id}
      id={`${baseId}-${id}-panel`}
      role={hasTabs ? "tabpanel" : undefined}
      aria-labelledby={hasTabs ? `${baseId}-${id}-tab` : undefined}
      className={styles.body}
      data-companion-scrollport=""
      ref={id === activeId ? observeBody : undefined}
      hidden={id !== activeId}
    >
      {id === activeId ? <CompanionScrollMotion value={scrollMotion}>
        <RulingRegion value={rulingRegion}>{body}</RulingRegion>
      </CompanionScrollMotion> : null}
    </div>
  ));

  return (
    <>
      {presentation === "Column" && open && activeId !== null ? (
        <aside
          ref={asideRef}
          id={regionId}
          className={styles.column}
          style={{ width: widthPx }}
          aria-label={title(activeId)}
          onKeyDown={columnKeyDown}
        >
          <CompanionSlot presentation="Column" mount={mount} />
          <ResizeHandle
            edge="leading"
            label={`Resize ${title(activeId)}`}
            controls={`${baseId}-${activeId}-panel`}
            widthPx={widthPx}
            minWidthPx={COMPANION_MIN_WIDTH_PX}
            maxWidthPx={props.maxWidthPx}
            onResize={controller.resize}
          />
        </aside>
      ) : null}
      {presentation === "Sheet" ? (
        <MobileSheet
          active={coveringActive}
          panelId={regionId}
          onDismiss={close}
          ariaLabel={activeId ? title(activeId) : "Inspector"}
          renderHeader={({ requestDismiss }) => header(requestDismiss)}
          scrim="soft"
          fillHeight
          initialFocus={initialFocus}
          returnFocusTo={returnFocusTo}
          returnFocusFallback={returnFocusFallback}
          skipReturnFocus={() => skipReturnFocus("Sheet")}
          focusKey={activeId}
        >
          <CompanionSlot presentation="Sheet" mount={mount} />
        </MobileSheet>
      ) : presentation === "FullScreen" ? (
        <MobileFullScreenTask
          slipContent={slipContent}
          active={coveringActive}
          panelId={regionId}
          onDismiss={close}
          ariaLabel={props.resourceTitle}
          initialFocus={initialFocus}
          returnFocusTo={returnFocusTo}
          returnFocusFallback={returnFocusFallback}
          skipReturnFocus={() => skipReturnFocus("FullScreen")}
          focusKey={activeId}
        >
          {(requestDismiss) => <div className={styles.fullScreen}>
            {header(requestDismiss)}
            <CompanionSlot presentation="FullScreen" mount={mount} />
          </div>}
        </MobileFullScreenTask>
      ) : null}
      {host && open && activeId !== null ? createPortal(
        <OverlayContext value={portalParent}>
          <div className={styles.contents} data-presentation={presentation} data-type-role={presentation === "FullScreen" ? undefined : "margin"} onKeyDown={columnKeyDown}>
            {presentation === "Column" ? header(close) : null}
            {panels}
          </div>
        </OverlayContext>,
        host,
      ) : null}
    </>
  );
}
