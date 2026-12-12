"use client";

// The client workspace: one external store owns the state and every command
// applies synchronously, so the address, the return memento, the save and the
// next command all see the same state. React reads it with useSyncExternalStore.
import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useOutcome } from "@/components/feedback/Feedback";
import { ACCOUNT_DAY_UNAVAILABLE } from "@/lib/notes/accountDay";
import { getDestination } from "@/lib/navigation/destinations";
import { hello } from "@/lib/native/client";
import { installedApp } from "@/lib/native/admission";
import { useHostPolicy, type HostPolicy } from "@/lib/host/policy";
import { overlayOwnsHistoryTraversal } from "@/lib/ui/overlay";
import { useAuthenticatedAccount } from "@/lib/account/authenticatedAccount";
import { sourceTargetFromHref } from "@/lib/resources/sourceTarget";
import { createRandomId } from "@/lib/createRandomId";
import { useWorkGuard, type WorkGuard, type WorkScope } from "@/lib/unsavedWork";
import { recentValueForHref, resolvePaneRouteModel } from "@/lib/panes/paneRouteModel";
import { useRecent } from "@/lib/recent/store";
import { recentTargetKey, type RecentEntry, type RecentValue } from "@/lib/recent/model";
import { NEW_PAGE_IDENTITY, type NewPageIdentity } from "@/lib/panes/pageAuthoring";
import {
  getSecondaryGroupForSurface,
  companionWidthPx,
  type WorkspaceSecondarySurfaceId,
} from "@/lib/panes/paneSecondaryModel";
import { resized, settle, shown, slots, used, type Desk, type Resize } from "@/lib/workspace/desk";
import {
  moveTo,
  newPane,
  newVisit,
  normalizeVisitTitleHint,
  replaceVisit,
  type ClosedPane,
  type PaneVisit,
  type WorkspacePane,
  type WorkspaceSecondaryPane,
  type WorkspaceState,
} from "@/lib/workspace/model";
import {
  createPaneReturnMemento,
  PaneReturnMementoContext,
  type PaneReturnMemento,
} from "@/lib/workspace/paneReturnMemento";
import {
  planWorkspaceTarget,
  isFieldFocusDelivery,
  paneEntryWorkOwnerId,
  type PaneEntryDelivery,
  type WorkspacePaneEntry,
  type WorkspaceTargetActivationRequest,
  type WorkspaceTargetActivationResult,
  type WorkspaceTargetDisposition,
} from "@/lib/workspace/targetActivation";
import { useWorkspaceSession } from "@/lib/workspace/useWorkspaceSession";
import type { BrowserWorkspaceSession } from "@/lib/authored/binding";
import {
  WORKSPACE_DEFAULT_FALLBACK_HREF,
  normalizeWorkspaceHref,
  resolveTodayHref,
} from "@/lib/workspace/workspaceHref";

const PENDING_ENTRY = "Workspace.ComposeEntry";
const COMPANION_VISIT = "Workspace.Companion";
export type WorkspaceNavigationResult = "committed" | "unchanged" | "cancelled";
export interface PaneHistoryOptions {
  disposition: WorkspaceTargetDisposition;
  discardOwnerIds?: readonly string[];
  entry?: WorkspacePaneEntry;
}

const MAX_PANE_HISTORY = 12;
const MAX_TOTAL_HISTORY = 48;
const MAX_RECENTLY_CLOSED = 5;

export type WorkspaceAdjacentPaneDirection = "Previous" | "Next";
export interface WorkspaceSelection {
  paneId: string;
  visitId: string;
}
export type SecondaryPanePatch = Partial<
  Pick<WorkspaceSecondaryPane, "visibility" | "active_surface_id" | "width_px">
>;
interface Data {
  state: WorkspaceState;
  readonly desk: Desk | null;
  readonly lastUsed: readonly string[];
  readonly shown: readonly string[];
  readonly slots: ReadonlyMap<string, number>;
  /** Session-local: leaving a foreground source permanently revokes its async opening. */
  readonly foregroundGeneration: number;
  /** Menu lifetimes follow real navigation, including query and fragment changes. */
  readonly navigationKeys: { shell: number; panes: ReadonlyMap<string, number> };
  readonly columnWidthPx: number;
  recentlyClosedPanes: readonly ClosedPane[];
  pendingPaneEntryDeliveryByPaneId: ReadonlyMap<string, PaneEntryDelivery>;
  /** A destination owns focus after its initiating overlay has closed.
   * A field focus delivery shares this request so either claim retires both. */
  pendingPaneFocus: WorkspaceSelection | null;
}
export type WorkspaceStore = ReturnType<typeof createWorkspaceStore>;
export type WorkspaceStoreValue = Data & WorkspaceStore["commands"];

const routeKeyOf = (pane: WorkspacePane) =>
  resolvePaneRouteModel(pane.current_visit.href).routeKey;

function foregroundKey(state: WorkspaceState): string {
  const pane = state.panes.find((p) => p.id === state.active_primary_pane_id)!;
  const route = resolvePaneRouteModel(pane.current_visit.href);
  return `${pane.id}:${pane.current_visit.id}:${route.id}:${route.pathname}`;
}

function updatePane(
  state: WorkspaceState,
  paneId: string,
  change: (pane: WorkspacePane) => WorkspacePane,
): WorkspaceState {
  const panes = state.panes.map((p) => (p.id === paneId ? change(p) : p));
  return { ...state, panes };
}

/** I4: all panes' history <= 48, dropping oldest first, inactive panes first. */
function trimHistory(state: WorkspaceState): WorkspaceState {
  const size = (p: WorkspacePane) =>
    p.history.back.length + p.history.forward.length;
  let excess = state.panes.reduce((n, p) => n + size(p), 0) - MAX_TOTAL_HISTORY;
  if (excess <= 0) return state;
  const isActive = (p: WorkspacePane) => p.id === state.active_primary_pane_id;
  const trimmed = new Map<string, WorkspacePane>();
  for (const pane of [
    ...state.panes.filter((p) => !isActive(p)),
    ...state.panes.filter(isActive),
  ]) {
    const drop = Math.min(excess, size(pane));
    if (drop === 0) continue;
    excess -= drop;
    const { back, forward } = pane.history;
    const fromBack = Math.min(drop, back.length);
    const history = {
      back: back.slice(fromBack),
      forward: forward.slice(0, forward.length - (drop - fromBack)),
    };
    trimmed.set(pane.id, { ...pane, history });
  }
  return { ...state, panes: state.panes.map((p) => trimmed.get(p.id) ?? p) };
}

function reachableVisits(state: WorkspaceState): Map<string, string> {
  return new Map(state.panes.flatMap(pane =>
    [pane.current_visit, ...pane.history.back, ...pane.history.forward].map(visit =>
      [visit.id, resolvePaneRouteModel(visit.href).routeKey] as const)));
}

/** Closing navigation retains no authored memory, including on a later reopen. */
function withoutPane(state: WorkspaceState, paneId: string, shown: readonly string[]): WorkspaceState {
  const index = state.panes.findIndex(pane => pane.id === paneId);
  if (index < 0) return state;
  let panes = state.panes.filter(pane => pane.id !== paneId);
  let active = state.active_primary_pane_id;
  if (panes.length === 0) {
    panes = [newPane(WORKSPACE_DEFAULT_FALLBACK_HREF)];
    active = panes[0]!.id;
  } else if (active === paneId) {
    active = shown.find(id => panes.some(pane => pane.id === id)) ?? panes[Math.min(index, panes.length - 1)]!.id;
    panes = panes.map(pane => pane.id === active && pane.visibility !== "visible"
      ? { ...pane, visibility: "visible" } : pane);
  }
  return { active_primary_pane_id: active, panes };
}

function createWorkspaceStore(
  initial: WorkspaceState,
  bootHref: string | null,
  columnWidthPx: number,
  memento: PaneReturnMemento,
  guard: WorkGuard,
  timeZone: () => string,
  browser: Pick<HostPolicy, "project" | "hasSourceOffer" | "offerSource" | "spendSource">,
  recordUse: (value: RecentValue) => Promise<RecentEntry | null>,
  rekey: (from: RecentValue, to: RecentValue, pending: Promise<RecentEntry | null> | null) => void,
  recordInitialUse: (value: RecentValue | null) => Promise<RecentEntry | null>,
  calendarUnavailable: () => void,
) {
  const listeners = new Set<() => void>();
  let mounted = false;
  let lastNativeSequence = 0;
  let initialRequested = false;
  const pendingUses = new Map<string, Promise<RecentEntry | null>>();
  function record(pane: WorkspacePane | undefined, previous?: WorkspacePane, initial = false): void {
    if (!mounted || !pane) return;
    const value = recentValueForHref(pane.current_visit.href, pane.current_visit.title_hint);
    const before = previous && recentValueForHref(previous.current_visit.href, previous.current_visit.title_hint);
    if (value && (!before || recentTargetKey(value.target) !== recentTargetKey(before.target))) {
      const key = recentTargetKey(value.target);
      const pending = initial ? recordInitialUse(value) : recordUse(value);
      pendingUses.delete(key);
      pendingUses.set(key, pending);
      if (pendingUses.size > 100) pendingUses.delete(pendingUses.keys().next().value!);
    }
  }
  function recordInitial(): void {
    if (initialRequested || document.visibilityState !== "visible") return;
    initialRequested = true;
    const pane = find(data.state.active_primary_pane_id);
    if (pane && recentValueForHref(pane.current_visit.href, pane.current_visit.title_hint)) record(pane, undefined, true);
    else void recordInitialUse(null);
  }
  const lastUsed = used(initial, []);
  let data: Data = {
    state: initial,
    desk: null,
    lastUsed,
    shown: shown(initial, lastUsed, null),
    slots: new Map(),
    foregroundGeneration: 0,
    navigationKeys: { shell: 0, panes: new Map(initial.panes.map(pane => [pane.id, 0])) },
    columnWidthPx,
    recentlyClosedPanes: [],
    pendingPaneFocus: null,
    pendingPaneEntryDeliveryByPaneId: new Map(initial.panes.flatMap((pane) => {
      const { href } = pane.current_visit;
      const active = pane.id === initial.active_primary_pane_id;
      const incoming = bootHref !== null && active;
      const reader = readerRoute(href);
      const target = active || !reader ? sourceTargetFromHref(href) : null;
      const entry: WorkspacePaneEntry | null = resolvePaneRouteModel(href).id === "dailyDate"
        ? {kind: "RevealDailyDate"} : target ? {kind: "InspectSource", target,
          purpose: reader && (!incoming || browser.hasSourceOffer(bootHref)) ? "PaintAddress" : incoming ? "Open" : "RestoreVisit"} : null;
      return entry ? [[pane.id, {
        activationId: crypto.randomUUID(), paneId: pane.id, visitId: pane.current_visit.id, entry,
      }]] : [];
    })),
  };
  let value: Data & typeof commands;

  function set(patch: Partial<Data>): void {
    const next = { ...data, ...patch };
    if (next.state !== data.state || next.desk !== data.desk) {
      const visible = shown(next.state, next.lastUsed, next.desk);
      data = { ...next, shown: visible, slots: next.desk ? slots(next.state, visible, next.desk, columnWidthPx) : new Map() };
    } else data = next;
    value = { ...data, ...commands };
    for (const listener of listeners) listener();
  }

  function project(replace = false): void {
    const pane = find(data.state.active_primary_pane_id);
    const href = pane?.current_visit.href ?? WORKSPACE_DEFAULT_FALLBACK_HREF;
    if (href !== `${window.location.pathname}${window.location.search}${window.location.hash}`) browser.project(href, replace);
    const delivery = pane && data.pendingPaneEntryDeliveryByPaneId.get(pane.id);
    if (pane && delivery) offerSource(pane, delivery);
  }

  function readerRoute(href: string): boolean {
    const route = resolvePaneRouteModel(href).id;
    return route === "media" || route === "xCapture";
  }

  function offerSource(pane: WorkspacePane, delivery: PaneEntryDelivery): void {
    const { href, id } = pane.current_visit;
    if (pane.id === data.state.active_primary_pane_id && id === delivery.visitId && readerRoute(href) &&
      delivery.entry.kind === "InspectSource" && delivery.entry.purpose === "Open" &&
      href === `${window.location.pathname}${window.location.search}${window.location.hash}`) {
      browser.offerSource(href, delivery.activationId);
    }
  }

  function admit(next: WorkspaceState, ownerIds: readonly string[] = []): boolean {
    const reachable = reachableVisits(next);
    const scopes: WorkScope[] = data.state.panes
      .filter(pane => !next.panes.some(current => current.id === pane.id))
      .map(pane => ({ kind: "pane", paneId: pane.id }));
    for (const [visitId, routeKey] of reachableVisits(data.state)) {
      if (reachable.get(visitId) !== routeKey) scopes.push({ kind: "visit", visitId, routeKey });
    }
    return guard.confirmLoss({ scopes, ownerIds });
  }

  function retainedEntry(visit: PaneVisit): PaneEntryDelivery | null {
    // justify-type-assertion: only this store writes this private visit-data key.
    return memento.read(visit.id, resolvePaneRouteModel(visit.href).routeKey, PENDING_ENTRY) as PaneEntryDelivery | null;
  }

  /** After admission, replace a delivery while retaining authored seeds with their existing owner. */
  function preparePaneEntry(paneId: string, visit: PaneVisit, entry: WorkspacePaneEntry): PaneEntryDelivery {
    const delivery = { activationId: crypto.randomUUID(), paneId, visitId: visit.id, entry };
    const previous = retainedEntry(visit);
    const scope = { kind: "visit" as const, visitId: visit.id, routeKey: resolvePaneRouteModel(visit.href).routeKey };
    if (entry.kind === "ComposeChat") {
      memento.write(visit.id, scope.routeKey, PENDING_ENTRY, delivery);
      memento.retainWorkOwner({
        id: paneEntryWorkOwnerId(delivery), scope,
        read: () => ({ changed: entry.text !== "", unconfirmed: false, stopsBrowserWork: false }),
        subscribe: () => () => {},
      });
    } else if (previous) {
      memento.write(visit.id, scope.routeKey, PENDING_ENTRY, null);
    }
    if (previous) memento.forgetWorkOwner(paneEntryWorkOwnerId(previous));
    return delivery;
  }

  /** Admission has succeeded: capture, retire, arrive, then publish synchronously. */
  function commit(proposal: WorkspaceState, patch: Partial<Data> = {}, sourceArrival: string | null = null,
    materializedPage: { visitId: string; previousRoute: string; routeKey: string } | null = null): void {
    const next = settle(data.state, proposal, data.lastUsed, data.desk);
    if (next === data.state && Object.keys(patch).length === 0) return;
    for (const pane of data.state.panes) {
      const current = next.panes.find(value => value.id === pane.id);
      const departed = current && (current.current_visit.id !== pane.current_visit.id ||
        routeKeyOf(current) !== routeKeyOf(pane) && pane.current_visit.id !== materializedPage?.visitId);
      if ((pane.id === data.state.active_primary_pane_id && next.active_primary_pane_id !== pane.id) ||
        departed) {
        memento.captureDeparture(pane.id);
      }
      if (departed) memento.write(pane.current_visit.id, routeKeyOf(pane), COMPANION_VISIT, { secondary: pane.secondary });
    }
    if (materializedPage) memento.rekeyVisit(materializedPage.visitId, materializedPage.previousRoute, materializedPage.routeKey);
    const visitOf = new Map(next.panes.map((p) => [p.id, p.current_visit.id]));
    const deliveries = new Map(
      patch.pendingPaneEntryDeliveryByPaneId ??
        data.pendingPaneEntryDeliveryByPaneId,
    );
    for (const [paneId, delivery] of deliveries) {
      if (visitOf.get(paneId) !== delivery.visitId) deliveries.delete(paneId);
    }
    memento.forget(reachableVisits(next));
    if (sourceArrival !== null) memento.prepareSourceArrival(sourceArrival);
    for (const pane of next.panes) {
      const entry = retainedEntry(pane.current_visit);
      if (entry) deliveries.set(pane.id, entry);
    }
    const foregroundGeneration = data.foregroundGeneration +
      (!materializedPage && foregroundKey(data.state) !== foregroundKey(next) ? 1 : 0);
    let navigationKeys = data.navigationKeys;
    if (!materializedPage && next !== data.state) {
      const panes = new Map<string, number>();
      for (const pane of next.panes) {
        const previous = find(pane.id)?.current_visit;
        const changed = previous && (previous.id !== pane.current_visit.id || previous.href !== pane.current_visit.href);
        panes.set(pane.id, (navigationKeys.panes.get(pane.id) ?? 0) + (changed ? 1 : 0));
      }
      const oldHref = find(data.state.active_primary_pane_id)!.current_visit.href;
      const newHref = next.panes.find(pane => pane.id === next.active_primary_pane_id)!.current_visit.href;
      navigationKeys = { shell: navigationKeys.shell + (oldHref !== newHref ? 1 : 0), panes };
    }
    let focus = patch.pendingPaneFocus === undefined ? data.pendingPaneFocus : patch.pendingPaneFocus;
    if (focus && (visitOf.get(focus.paneId) !== focus.visitId || next.active_primary_pane_id !== focus.paneId ||
      (patch.pendingPaneFocus === undefined && foregroundGeneration !== data.foregroundGeneration))) focus = null;
    if (focus) {
      const previous = data.pendingPaneEntryDeliveryByPaneId.get(focus.paneId);
      if (isFieldFocusDelivery(previous) && focus === previous && deliveries.get(focus.paneId) !== previous) focus = null;
    }
    for (const [paneId, delivery] of deliveries) {
      if (isFieldFocusDelivery(delivery) && focus !== delivery) deliveries.delete(paneId);
    }
    const replaceBrowserEntry = next.active_primary_pane_id === data.state.active_primary_pane_id &&
      visitOf.get(next.active_primary_pane_id) === find(next.active_primary_pane_id)!.current_visit.id;
    set({
      ...patch,
      state: next,
      lastUsed: next === data.state ? data.lastUsed : used(next, data.lastUsed),
      foregroundGeneration,
      navigationKeys,
      pendingPaneEntryDeliveryByPaneId: deliveries,
      pendingPaneFocus: focus,
    });
    if (mounted) project(replaceBrowserEntry);
  }

  function find(paneId: string): WorkspacePane | undefined {
    return data.state.panes.find((p) => p.id === paneId);
  }

  function selection(state: WorkspaceState = data.state): WorkspaceSelection {
    const pane = state.panes.find(pane => pane.id === state.active_primary_pane_id)!;
    return { paneId: pane.id, visitId: pane.current_visit.id };
  }

  function activated(state: WorkspaceState, paneId: string): WorkspaceState {
    const pane = find(paneId);
    if (state.active_primary_pane_id === paneId && pane?.visibility === "visible") {
      return state;
    }
    const next = updatePane(state, paneId, (p) => ({
      ...p,
      visibility: "visible",
    }));
    return { ...next, active_primary_pane_id: paneId };
  }

  /** Push (a new visit), replace (the pane's own visit id) or traverse (`history`). */
  function moved(
    state: WorkspaceState,
    paneId: string,
    visit: PaneVisit,
    activate: boolean,
    history?: WorkspacePane["history"],
  ): WorkspaceState {
    const push = visit.id !== find(paneId)!.current_visit.id;
    const next = updatePane(state, paneId, (p) => ({
      ...moveTo(p, visit),
      visibility: activate ? "visible" : p.visibility,
      history:
        history ??
        (push
          ? {
              back: [...p.history.back, p.current_visit].slice(-MAX_PANE_HISTORY),
              forward: [],
            }
          : p.history),
    }));
    return activate ? { ...next, active_primary_pane_id: paneId } : next;
  }

  function withSecondary(
    state: WorkspaceState,
    paneId: string,
    surfaceId: WorkspaceSecondarySurfaceId,
  ): WorkspaceState {
    const groupId = getSecondaryGroupForSurface(surfaceId);
    return updatePane(state, paneId, (pane) => {
      const route = resolvePaneRouteModel(pane.current_visit.href);
      if (!route.groups.includes(groupId)) return pane;
      const kept = pane.secondary?.group_id === groupId ? pane.secondary : null;
      const secondary: WorkspaceSecondaryPane = {
        id: kept?.id ?? createRandomId("secondary-pane"),
        group_id: groupId,
        active_surface_id: surfaceId,
        width_px: companionWidthPx(kept?.width_px ?? null),
        visibility: "visible",
      };
      return { ...pane, secondary };
    });
  }

  /** Also opens a shelved pane. */
  function activatePane(paneId: string): void {
    const pane = find(paneId);
    const previous = find(data.state.active_primary_pane_id);
    if (pane) { commit(activated(data.state, paneId)); record(pane, previous); }
  }

  function withResizedPanes(state: WorkspaceState, change: Resize): WorkspaceState {
    const drawn = resized(data.slots, state, change);
    const panes = state.panes.map(pane => {
      const width = drawn.get(pane.id);
      if (!width || width.primaryPx <= 0) return pane;
      const secondary = pane.secondary && width.companionPx !== null && pane.secondary.width_px !== width.companionPx
        ? { ...pane.secondary, width_px: width.companionPx }
        : pane.secondary;
      return pane.primary_width_px === width.primaryPx && secondary === pane.secondary
        ? pane : { ...pane, primary_width_px: width.primaryPx, secondary };
    });
    return panes.every((pane, index) => pane === state.panes[index]) ? state : { ...state, panes };
  }

  const commands = {
    activatePane,
    setDesk(desk: Desk | null): void {
      const previous = data.desk;
      if (desk === previous || (desk && previous && desk.widthPx === previous.widthPx &&
        desk.spinePx === previous.spinePx && desk.shortPx === previous.shortPx)) return;
      set({ desk });
    },
    /** Select this exact pane, or fork its current visit after it, without href matching. */
    activateWorkspacePane(input: {
      paneId: string;
      disposition: WorkspaceTargetDisposition;
      discardOwnerIds?: readonly string[];
    }): WorkspaceTargetActivationResult | null {
      const pane = find(input.paneId);
      if (!pane) return null;
      if (input.disposition.kind === "Fork") return forkVisit(pane, pane.current_visit, input.discardOwnerIds ?? [], null);
      const state = activated(data.state, pane.id);
      if (!admit(state, input.discardOwnerIds)) return { kind: "Cancelled" };
      const kind = state === data.state ? "Unchanged" : "ActivatedExisting";
      const previous = find(data.state.active_primary_pane_id);
      commit(state, { pendingPaneFocus: { paneId: pane.id, visitId: pane.current_visit.id } });
      record(pane, previous);
      return { kind, paneId: pane.id };
    },
    openPaneAlone(paneId: string): WorkspaceSelection | null {
      if (!data.desk || !find(paneId)) return null;
      const previous = find(data.state.active_primary_pane_id);
      const panes = data.state.panes.map((pane): WorkspacePane => {
        const visibility = pane.id === paneId ? "visible" : "minimized";
        return pane.visibility === visibility ? pane : { ...pane, visibility };
      });
      const next = panes.every((pane, index) => pane === data.state.panes[index])
        ? data.state : { panes, active_primary_pane_id: paneId };
      const focus = selection(next);
      commit(next, { pendingPaneFocus: focus });
      record(find(paneId), previous);
      return focus;
    },
    activateAdjacentPane(input: { direction: WorkspaceAdjacentPaneDirection }) {
      const { panes } = data.state;
      const index = panes.findIndex(
        (p) => p.id === data.state.active_primary_pane_id,
      );
      const pane = panes[index + (input.direction === "Next" ? 1 : -1)];
      if (!pane) return { kind: "Unchanged" } as const;
      const previous = find(data.state.active_primary_pane_id);
      commit(activated(data.state, pane.id));
      record(pane, previous);
      return { kind: "Activated", paneId: pane.id } as const;
    },
    activateWorkspaceTarget(
      input: WorkspaceTargetActivationRequest,
    ): WorkspaceTargetActivationResult {
      const href = resolveTodayHref(input.target.href, timeZone());
      if (href === null) { calendarUnavailable(); return { kind: "Cancelled" }; }
      const request = { ...input, target: { ...input.target, href } };
      const plan = planWorkspaceTarget(data.state, request);
      let paneId = plan.paneId;
      let state: WorkspaceState;
      if (plan.kind === "CreatedPane") {
        const pane = newPane(plan.href);
        const panes = [...data.state.panes];
        panes.splice(panes.findIndex((p) => p.id === paneId) + 1, 0, pane);
        state = { active_primary_pane_id: pane.id, panes };
        paneId = pane.id;
      } else if (plan.kind === "NavigatedOrigin" || plan.kind === "NavigatedExisting") {
        const visit = plan.kind === "NavigatedOrigin" && request.originHistory === "replace"
          ? replaceVisit(find(paneId)!.current_visit, plan.href)
          : newVisit(plan.href);
        state = moved(data.state, paneId, visit, true);
      } else {
        state = activated(data.state, paneId);
      }
      const hint = request.target.labelHint;
      if (hint !== undefined) {
        const pane = state.panes.find(current => current.id === paneId)!;
        const visit = replaceVisit(pane.current_visit, pane.current_visit.href, hint);
        if (visit.title_hint !== pane.current_visit.title_hint) {
          state = updatePane(state, paneId, current => ({ ...current, current_visit: visit }));
        }
      }
      const surface = request.target.secondaryActivation?.surfaceId;
      if (surface) state = withSecondary(state, paneId, surface);
      const deliveries = new Map(data.pendingPaneEntryDeliveryByPaneId);
      const target = sourceTargetFromHref(plan.href, true);
      const entry = request.entry ?? (resolvePaneRouteModel(plan.href).id === "dailyDate" ? {kind: "RevealDailyDate" as const}
        : target ? {kind: "InspectSource" as const, target, purpose: "Open" as const} : null);
      state = trimHistory(state);
      const visit = state.panes.find(current => current.id === paneId)!.current_visit;
      const previous = retainedEntry(visit);
      const ownerIds = [...(request.discardOwnerIds ?? []), ...(entry && previous ? [paneEntryWorkOwnerId(previous)] : [])];
      if (!admit(state, ownerIds)) return { kind: "Cancelled" };
      let focus: WorkspaceSelection = { paneId, visitId: visit.id };
      if (entry) {
        const delivery = preparePaneEntry(paneId, visit, entry);
        if (isFieldFocusDelivery(delivery)) focus = delivery;
        deliveries.set(paneId, delivery);
      }
      const previousForeground = find(data.state.active_primary_pane_id);
      commit(state, {
        pendingPaneEntryDeliveryByPaneId: deliveries,
        pendingPaneFocus: focus,
      }, entry?.kind === "InspectSource" && entry.purpose === "Open" ? visit.id : null);
      record(state.panes.find(current => current.id === paneId), previousForeground);
      return { kind: plan.kind, paneId };
    },
    claimPaneFocus(expected: WorkspaceSelection): boolean {
      if (data.pendingPaneFocus !== expected) return false;
      const delivery = data.pendingPaneEntryDeliveryByPaneId.get(expected.paneId);
      if (delivery === expected && isFieldFocusDelivery(delivery)) {
        const deliveries = new Map(data.pendingPaneEntryDeliveryByPaneId);
        deliveries.delete(delivery.paneId);
        set({ pendingPaneFocus: null, pendingPaneEntryDeliveryByPaneId: deliveries });
      } else set({ pendingPaneFocus: null });
      return true;
    },
    /** The first local save assigns this authoring visit its address without leaving it. */
    materializePage({ paneId, visitId, page }: { paneId: string; visitId: string; page: NewPageIdentity }): void {
      const pane = find(paneId);
      if (!pane || pane.current_visit.id !== visitId) return;
      const previousRoute = resolvePaneRouteModel(pane.current_visit.href);
      if (previousRoute.id !== "pageNew") return;
      // justify-type-assertion: PageAccount alone writes this closed visit-data key.
      const retained = memento.read(visitId, previousRoute.routeKey, NEW_PAGE_IDENTITY.name) as NewPageIdentity | null;
      if (retained?.accountId !== page.accountId || retained.id !== page.id) return;
      const visit = replaceVisit(pane.current_visit, `/pages/${page.id}`);
      const updated = { ...pane, current_visit: visit };
      const state = updatePane(data.state, paneId, () => updated);
      commit(state, {}, null, { visitId, previousRoute: previousRoute.routeKey, routeKey: resolvePaneRouteModel(visit.href).routeKey });
      if (state.active_primary_pane_id === paneId) record(updated, pane);
    },
    navigatePane(
      paneId: string,
      href: string,
      options: { replace?: boolean; activate?: boolean; labelHint?: string; discardOwnerIds?: readonly string[]; entry?: WorkspacePaneEntry | null; newVisit?: true } = {},
    ): WorkspaceNavigationResult {
      const resolved = resolveTodayHref(href, timeZone());
      if (resolved === null) { calendarUnavailable(); return "cancelled"; }
      const target = normalizeWorkspaceHref(resolved);
      const pane = find(paneId);
      if (!target || !pane) return "unchanged";
      if (pane.current_visit.href === target && options.newVisit !== true) {
        if (!guard.confirmLoss({scopes: [], ownerIds: options.discardOwnerIds ?? []})) return "cancelled";
        const entry = options.entry ?? (resolvePaneRouteModel(target).id === "dailyDate" ? { kind: "RevealDailyDate" as const } : null);
        if (entry === null) {
          const previous = data.pendingPaneEntryDeliveryByPaneId.get(paneId);
          if (previous && isFieldFocusDelivery(previous)) commands.claimPaneFocus(previous);
          return "unchanged";
        }
        const deliveries = new Map(data.pendingPaneEntryDeliveryByPaneId);
        const delivery = {activationId: crypto.randomUUID(), paneId, visitId: pane.current_visit.id, entry};
        deliveries.set(paneId, delivery);
        commit(data.state, {pendingPaneEntryDeliveryByPaneId: deliveries,
          ...(isFieldFocusDelivery(delivery) ? {pendingPaneFocus: delivery} : {})});
        return "committed";
      }
      const visit = options.replace
        ? replaceVisit(pane.current_visit, target, options.labelHint)
        : newVisit(target, options.labelHint);
      const state = trimHistory(moved(data.state, paneId, visit, options.activate ?? true));
      if (!admit(state, options.discardOwnerIds)) return "cancelled";
      const deliveries = new Map(data.pendingPaneEntryDeliveryByPaneId);
      const arrival = sourceTargetFromHref(target, true);
      const entry: WorkspacePaneEntry | null = options.entry !== undefined ? options.entry : (resolvePaneRouteModel(target).id === "dailyDate" ? {kind: "RevealDailyDate"}
        : arrival ? {kind: "InspectSource", target: arrival, purpose: "Open"} : null);
      const delivery = entry === null ? null : {activationId: crypto.randomUUID(), paneId, visitId: visit.id, entry};
      if (delivery) deliveries.set(paneId, delivery);
      else deliveries.delete(paneId);
      const previousForeground = find(data.state.active_primary_pane_id);
      commit(state, { pendingPaneEntryDeliveryByPaneId: deliveries,
        ...(isFieldFocusDelivery(delivery) ? {pendingPaneFocus: delivery} : {}) }, entry?.kind === "InspectSource" && entry.purpose === "Open" ? visit.id : null);
      if (options.activate !== false) record(find(paneId), previousForeground);
      else if (options.replace) {
        const from = recentValueForHref(pane.current_visit.href, pane.current_visit.title_hint);
        const to = recentValueForHref(target, options.labelHint ?? null);
        if (from?.target.kind === "preview" && to && to.target.kind !== "preview") rekey(from, to, pendingUses.get(recentTargetKey(from.target)) ?? null);
      }
      return "committed";
    },
    goBackPane(paneId: string, options: PaneHistoryOptions): WorkspaceNavigationResult {
      return traverse(paneId, true, options);
    },
    goForwardPane(paneId: string, options: PaneHistoryOptions): WorkspaceNavigationResult {
      return traverse(paneId, false, options);
    },
    movePane(input: { paneId: string; beforePaneId: string | null }): boolean {
      const { panes } = data.state;
      const index = panes.findIndex((pane) => pane.id === input.paneId);
      if (index < 0 || input.beforePaneId === input.paneId) return false;
      const before = input.beforePaneId === null
        ? panes.length
        : panes.findIndex((pane) => pane.id === input.beforePaneId);
      if (before < 0) return false;
      const destination = before > index ? before - 1 : before;
      if (destination === index) return false;
      const next = [...panes];
      const [pane] = next.splice(index, 1);
      next.splice(destination, 0, pane!);
      commit({ ...data.state, panes: next });
      return true;
    },
    closePane(paneId: string, options: { discardOwnerIds?: readonly string[] } = {}): WorkspaceSelection | null {
      const index = data.state.panes.findIndex((p) => p.id === paneId);
      if (index < 0) return selection();
      const recentlyClosedPanes = [
        { pane: data.state.panes[index]!, index },
        ...data.recentlyClosedPanes,
      ].slice(0, MAX_RECENTLY_CLOSED);
      const state = withoutPane(data.state, paneId, data.shown);
      if (!admit(state, options.discardOwnerIds)) return null;
      const focus = selection(state);
      commit(state, { recentlyClosedPanes, ...(data.shown.includes(paneId) ? { pendingPaneFocus: focus } : {}) });
      return focus;
    },
    /** A deletion's display cleanup is one loss decision over every affected pane. */
    settleDeletedPanes(input: {
      paneIds: readonly string[];
      fallbackPaneId: string | null;
      fallbackHref: string;
    }): WorkspaceNavigationResult {
      const href = normalizeWorkspaceHref(input.fallbackHref);
      if (!href) return "unchanged";
      let next = data.state;
      for (const paneId of input.paneIds) {
        const pane = next.panes.find(current => current.id === paneId);
        if (!pane) continue;
        next = paneId === input.fallbackPaneId
          ? moved(next, paneId, replaceVisit(pane.current_visit, href), true)
          : withoutPane(next, paneId, data.shown);
      }
      next = trimHistory(next);
      if (!admit(next)) return "cancelled";
      // A deleted resource has nothing to reopen: no recently closed entry.
      commit(next);
      return "committed";
    },
    restoreClosedPane(paneId: string): WorkspaceNavigationResult {
      const closed = data.recentlyClosedPanes.find((c) => c.pane.id === paneId);
      if (!closed) {
        // justify-defect: the command comes from a projected recently-closed row.
        throw new Error(`Recently closed pane not found: ${paneId}`);
      }
      const pane = moveTo(closed.pane, closed.pane.current_visit, true);
      const panes = [...data.state.panes];
      panes.splice(closed.index, 0, { ...pane, visibility: "visible" });
      const state = trimHistory({ active_primary_pane_id: paneId, panes });
      if (!admit(state)) return "cancelled";
      commit(state, { recentlyClosedPanes: data.recentlyClosedPanes.filter(current => current !== closed) });
      record(find(paneId));
      return "committed";
    },
    shelvePane(paneId: string): "Shelved" | "OnlyShownPane" | "NotShown" {
      if (!data.desk || !data.shown.includes(paneId)) return "NotShown";
      const active = data.shown.find(id => id !== paneId);
      if (!active) return "OnlyShownPane";
      const next = updatePane({ ...data.state, active_primary_pane_id: active }, paneId, pane => ({
        ...pane, visibility: "minimized",
      }));
      commit(next, { pendingPaneFocus: selection(next) });
      return "Shelved";
    },
    resizePanes(change: Resize): void {
      commit(withResizedPanes(data.state, change));
    },
    requestSecondarySurface(
      paneId: string,
      surfaceId: WorkspaceSecondarySurfaceId,
    ): void {
      commit(withSecondary(data.state, paneId, surfaceId));
    },
    /** Apply a control's patch only while its pane still owns that Inspector. */
    updateSecondaryPane(paneId: string, secondaryPaneId: string, patch: SecondaryPanePatch): void {
      const pane = find(paneId);
      if (pane?.secondary?.id !== secondaryPaneId) return;
      const next = { ...pane.secondary, ...patch };
      if (getSecondaryGroupForSurface(next.active_surface_id) !== next.group_id) return;
      const secondary = { ...next, width_px: companionWidthPx(next.width_px) };
      const state = updatePane(data.state, paneId, (p) => ({ ...p, secondary }));
      commit(patch.width_px !== undefined
        ? withResizedPanes(state, { kind: "Companion", paneId, companionPx: secondary.width_px })
        : state);
    },
    setVisitTitleHint(input: {
      paneId: string;
      visitId: string;
      titleKey: string;
      title: string | null;
    }): void {
      const pane = find(input.paneId);
      if (!pane || pane.current_visit.id !== input.visitId ||
        resolvePaneRouteModel(pane.current_visit.href).titleKey !== input.titleKey) return;
      const title_hint = normalizeVisitTitleHint(input.title);
      if (pane.current_visit.title_hint === title_hint) return;
      commit(updatePane(data.state, pane.id, (current) => ({
        ...current,
        current_visit: { ...current.current_visit, title_hint },
      })));
    },
    /** Removes a pending delivery; true only for the one call that removed it. */
    claimPaneEntryDelivery(delivery: PaneEntryDelivery): boolean {
      const deliveries = data.pendingPaneEntryDeliveryByPaneId;
      const pending = deliveries.get(delivery.paneId);
      if (pending?.activationId !== delivery.activationId) return false;
      if (isFieldFocusDelivery(pending) &&
        (data.pendingPaneFocus !== pending || data.state.active_primary_pane_id !== pending.paneId ||
          find(pending.paneId)?.current_visit.id !== pending.visitId)) return false;
      const next = new Map(deliveries);
      next.delete(delivery.paneId);
      const pane = find(delivery.paneId);
      if (pane) offerSource(pane, pending);
      if (pane && retainedEntry(pane.current_visit)?.activationId === delivery.activationId) {
        memento.write(delivery.visitId, routeKeyOf(pane), PENDING_ENTRY, null);
        memento.forgetWorkOwner(paneEntryWorkOwnerId(delivery));
      }
      set({ pendingPaneEntryDeliveryByPaneId: next,
        ...(isFieldFocusDelivery(pending) ? {pendingPaneFocus: null} : {}) });
      return true;
    },
    spendSource(activation: string) {
      browser.spendSource(activation);
    },
  };

  /** Fork one exact visit. Admission precedes every capture, copy and delivery. */
  function forkVisit(pane: WorkspacePane, visit: PaneVisit, ownerIds: readonly string[], requestedEntry: WorkspacePaneEntry | null): WorkspaceTargetActivationResult {
    const destination = newPane(visit.href, visit.title_hint ?? undefined);
    const panes = [...data.state.panes];
    panes.splice(panes.findIndex(current => current.id === pane.id) + 1, 0, destination);
    const state = { active_primary_pane_id: destination.id, panes };
    if (!admit(state, ownerIds)) return { kind: "Cancelled" };
    if (visit === pane.current_visit) memento.capture(pane.id);
    const routeKey = resolvePaneRouteModel(visit.href).routeKey;
    memento.forkVisitPresentation(visit.id, routeKey, destination.current_visit.id, routeKey);
    const deliveries = new Map(data.pendingPaneEntryDeliveryByPaneId);
    const target = readerRoute(visit.href) ? null : sourceTargetFromHref(visit.href, true);
    const entry = requestedEntry ?? (target ? { kind: "InspectSource" as const, target, purpose: "RestoreVisit" as const } : null);
    const delivery = entry === null ? null : preparePaneEntry(destination.id, destination.current_visit, entry);
    if (delivery) deliveries.set(destination.id, delivery);
    commit(state, {
      pendingPaneEntryDeliveryByPaneId: deliveries,
      pendingPaneFocus: isFieldFocusDelivery(delivery) ? delivery : { paneId: destination.id, visitId: destination.current_visit.id },
    }, entry?.kind === "InspectSource" && entry.purpose === "Open" ? destination.current_visit.id : null);
    record(find(destination.id));
    return { kind: "CreatedPane", paneId: destination.id };
  }

  function traverse(paneId: string, back: boolean, options: PaneHistoryOptions): WorkspaceNavigationResult {
    const pane = find(paneId);
    const { back: b, forward: f } = pane?.history ?? { back: [], forward: [] };
    const visit = back ? b.at(-1) : f[0];
    if (!pane || !visit) return "unchanged";
    if (options.disposition.kind === "Fork") {
      return forkVisit(pane, visit, options.discardOwnerIds ?? [], options.entry ?? null).kind === "Cancelled" ? "cancelled" : "committed";
    }
    const history = back
      ? { back: b.slice(0, -1), forward: [pane.current_visit, ...f] }
      : { back: [...b, pane.current_visit], forward: f.slice(1) };
    const route = resolvePaneRouteModel(visit.href);
    // justify-type-assertion: only this store writes this private visit-data key.
    const remembered = memento.read(visit.id, route.routeKey, COMPANION_VISIT) as { secondary: WorkspaceSecondaryPane | null } | null;
    const movedState = moved(data.state, paneId, visit, true, history);
    const next = trimHistory(remembered === null ? movedState : updatePane(movedState, paneId, current => ({
      ...current,
      secondary: remembered.secondary && route.groups.includes(remembered.secondary.group_id) ? remembered.secondary : null,
    })));
    const previous = options.entry ? retainedEntry(visit) : null;
    const ownerIds = [...(options.discardOwnerIds ?? []), ...(previous ? [paneEntryWorkOwnerId(previous)] : [])];
    if (!admit(next, ownerIds)) return "cancelled";
    const deliveries = new Map(data.pendingPaneEntryDeliveryByPaneId);
    const target = readerRoute(visit.href) ? null : sourceTargetFromHref(visit.href, true);
    const delivery = options.entry ? preparePaneEntry(pane.id, visit, options.entry) : target ? {
      activationId: crypto.randomUUID(), paneId: pane.id, visitId: visit.id,
      entry: { kind: "InspectSource" as const, target, purpose: "RestoreVisit" as const },
    } : null;
    if (delivery) deliveries.set(pane.id, delivery);
    else deliveries.delete(pane.id);
    const previousForeground = find(data.state.active_primary_pane_id);
    commit(next, {
      pendingPaneEntryDeliveryByPaneId: deliveries,
      pendingPaneFocus: isFieldFocusDelivery(delivery) ? delivery : { paneId: pane.id, visitId: visit.id },
    }, delivery?.entry.kind === "InspectSource" && delivery.entry.purpose === "Open" ? visit.id : null);
    record(find(pane.id), previousForeground);
    return "committed";
  }

  value = { ...data, ...commands };
  return {
    commands,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    value: () => value,
    /** After hydration: fold the location hash into the active pane, then own the address. */
    mount(): () => void {
      // Another path's entry never moves the active pane; the address goes
      // back to naming it. The same path folds its hash, even an empty one.
      const foldHash = (event?: Event) => {
        if (event && overlayOwnsHistoryTraversal()) return;
        const pane = find(data.state.active_primary_pane_id);
        const { pathname, search, hash } = window.location;
        const href = `${pathname}${search}${hash}`;
        const options = readerRoute(href) ? { replace: true, entry: null } : { replace: true };
        if (installedApp && pane && mounted) {
          const result = commands.navigatePane(pane.id, href, options);
          if (result === "cancelled") project(true);
          return;
        }
        const [path] = pane?.current_visit.href.split("#") ?? [];
        if (path !== `${pathname}${search}`) {
          if (mounted) project();
        } else if (pane && href !== pane.current_visit.href) {
          commands.navigatePane(pane.id, href, options);
        }
      };
      if (!installedApp) foldHash();
      mounted = true;
      recordInitial();
      document.addEventListener("visibilitychange", recordInitial);
      project(true);
      const navigate = (event: Event) => {
        event.preventDefault();
        const request = (event as CustomEvent<{ href: string; nativeSequence?: number }>).detail;
        if (request.nativeSequence !== undefined) {
          if (request.nativeSequence <= lastNativeSequence) return;
          lastNativeSequence = request.nativeSequence;
        }
        const href = normalizeWorkspaceHref(request.href);
        if (href) commands.activateWorkspaceTarget({ originPaneId: data.state.active_primary_pane_id, target: { href }, disposition: { kind: "Follow" } });
      };
      window.addEventListener("nexus:navigate", navigate);
      window.addEventListener("hashchange", foldHash);
      // Observe ownership before the overlay's bubble listener settles it.
      window.addEventListener("popstate", foldHash, true);
      // Entry hello subscribes before binding; this hello accepts retained native
      // navigation only after the workspace command owner is mounted.
      if (installedApp) void hello().catch(error => reportError(error));
      return () => {
        mounted = false;
        document.removeEventListener("visibilitychange", recordInitial);
        window.removeEventListener("nexus:navigate", navigate);
        window.removeEventListener("hashchange", foldHash);
        window.removeEventListener("popstate", foldHash, true);
      };
    },
  };
}

const StoreContext = createContext<WorkspaceStore | null>(null);
const SessionNoticeContext = createContext<ReactNode>(null);

export function WorkspaceStoreProvider(props: {
  initialState: WorkspaceState;
  bootHref: string | null;
  columnWidthPx: number;
  browser?: BrowserWorkspaceSession;
  children: ReactNode;
}) {
  const guard = useWorkGuard();
  const { say } = useOutcome();
  const recent = useRecent();
  const recentRef = useRef(recent);
  recentRef.current = recent;
  const host = useHostPolicy();
  const { calendarTimeZone } = useAuthenticatedAccount();
  const zone = useRef(calendarTimeZone);
  const [memento] = useState(() => createPaneReturnMemento(guard));
  const [store] = useState(() =>
    createWorkspaceStore(props.initialState, props.bootHref, props.columnWidthPx, memento, guard, () => zone.current, host, recent.use, (from, to, pending) => {
      const current = recentRef.current;
      const entry = current.snapshot?.entries.find(item => recentTargetKey(item.target) === recentTargetKey(from.target));
      const apply = (source: RecentEntry | null) => {
        if (source) recentRef.current.reconcile({ target: source.target, expected_used_revision: source.used_revision, replacement: to });
      };
      if (pending) void pending.then(apply); else apply(entry ?? null);
    }, recent.useInitial, () => {
      const account = getDestination("account");
      say({ fact: ACCOUNT_DAY_UNAVAILABLE }, [{ label: account.label, href: account.href }]);
    }),
  );
  useLayoutEffect(() => { zone.current = calendarTimeZone; }, [calendarTimeZone]);
  // After every child's layout effect (the nexus url ingress runs first).
  useLayoutEffect(() => store.mount(), [store]);
  const sessionNotice = useWorkspaceSession(store, props.browser);
  return (
    <StoreContext value={store}>
      <PaneReturnMementoContext value={memento}>
        <SessionNoticeContext value={sessionNotice}>
          {props.children}
        </SessionNoticeContext>
      </PaneReturnMementoContext>
    </StoreContext>
  );
}

/** The session owner's own failure, placed by the workspace chrome. */
export function WorkspaceSessionNotice() {
  return useContext(SessionNoticeContext);
}

export function useWorkspaceStore(): WorkspaceStoreValue {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useWorkspaceStore requires WorkspaceStoreProvider");
  return useSyncExternalStore(store.subscribe, store.value, store.value);
}

/** The workspace as it is when called, without re-rendering on its changes: for code
 *  that acts on the workspace, not code that renders it. */
export function useLatestWorkspace(): () => WorkspaceStoreValue {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useLatestWorkspace requires WorkspaceStoreProvider");
  return store.value;
}

/** Observe workspace commits before a destination consumes its delivery. */
export function useSubscribeWorkspace(): WorkspaceStore["subscribe"] {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useSubscribeWorkspace requires WorkspaceStoreProvider");
  return store.subscribe;
}
