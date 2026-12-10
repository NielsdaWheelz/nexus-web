"use client";

// One destination owns resolution, positioning and paint. A visit remembers the
// intent before claiming its delivery, so mobile unmount cannot consume it.
// Acknowledgement retires replay, never the mounted inspection's signal. Failure
// occurrences stay out of the visit; current status separates waiting work from
// a settled refusal that reading input must preserve. Highlights and saved passages
// resolve their account-owned captures on the device, never the server. A ready
// note admits its own whole-resource arrival locally; other sources keep their
// existing resolution authority. a fresh mobile arrival clears covering UI;
// returning to a visit preserves its restored companion layout.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useOutcome } from "@/components/feedback/Feedback";
import type { PassageState } from "@nexus/authored/types";
import { useAuthoredAvailability } from "@/lib/authored/provider";
import { selectStates } from "@/lib/notes/runtime";
import { apiFetch, isApiError, isSameSystemApiDefect, type ApiError } from "@/lib/api/client";
import { remoteReady } from "@/lib/native/admission";
import { assertNever } from "@/lib/assertNever";
import { handleUnauthenticatedApiError } from "@/lib/auth/UnauthenticatedApiBoundary";
import type { ApiJson } from "@/lib/api/wire";
import { resolveWorkspaceActivationRouteId } from "@/lib/panes/paneRouteModel";
import { requirePaneRuntime, usePaneIsActive, usePaneRuntime } from "@/lib/panes/paneRuntime";
import type { MessageCitationArrival, SourceArrivalTarget, SourceTarget } from "@/lib/resources/sourceTarget";
import type { ReaderDestination } from "@/lib/documentReader/location";
import type { ReaderDocument, ReaderTarget } from "@/lib/documentReader/model";
import type { ReaderLink } from "@/lib/documentReader/runtime";
import { LINK_REPLACED } from "@/lib/documentReader/position";
import { getInteractionOwner, hasActiveInteractionOwner } from "@/lib/ui/overlay";
import { isNavigationAttention, NAVIGATION_ATTENTION_EVENTS } from "@/lib/ui/eventTarget";
import { useIsMobileViewport } from "@/lib/ui/useIsMobileViewport";
import { useLatestWorkspace } from "@/lib/workspace/store";
import { definePaneVisitDataKey, usePaneVisitData, usePaneVisitDataWriter } from "@/lib/workspace/paneReturnMemento";
import type { WorkspacePaneEntry } from "@/lib/workspace/targetActivation";

interface ArrivalIntent {
  readonly activationId: string;
  readonly target: SourceArrivalTarget;
  readonly purpose: Extract<WorkspacePaneEntry, {kind: "InspectSource"}>["purpose"];
  readonly phase: "Pending" | "PaintPending" | "Applied" | "Retired";
  readonly sourceIdentity: string | null;
}
const ARRIVAL = definePaneVisitDataKey<ArrivalIntent>("Source.Inspection");

export interface SourceArrivalContext {
  readonly activationId: string;
  readonly signal: AbortSignal;
  /** Requested visit intent; restored separately reports matching applied inspection. */
  readonly purpose: ArrivalIntent["purpose"];
  readonly restored: boolean;
  mayFocus(target?: HTMLElement): boolean;
}

export type SourceArrivalApplyTarget =
  | MessageCitationArrival
  | { readonly kind: "source"; readonly source: SourceTarget }
  | { readonly kind: "resource"; readonly resource_ref: string; readonly field: "annotation" | null }
  | { readonly kind: "highlight"; readonly highlight_id: string }
  | { readonly kind: "passage"; readonly passage: PassageState; readonly canonical_source_ref: string | null }
  | { readonly kind: "reader_destination"; readonly destination: ReaderDestination };

export type SourceArrivalOutcome = "Applied" | "Unavailable" | "Cancelled" | "FailureHandled";
export interface SourceArrivalFailure {
  readonly title: string;
  readonly error: ApiError | null;
}
interface ArrivalStatus {
  readonly visitId: string;
  readonly activationId: string;
  readonly sourceIdentity: string | null;
  readonly pending: boolean;
  readonly failure: SourceArrivalFailure | null;
}
type Resolved = { readonly kind: "Target"; readonly target: SourceArrivalApplyTarget | null }
  | { readonly kind: "Failure"; readonly error: unknown };
interface ArrivalWork {
  readonly visitId: string;
  readonly activationId: string;
  readonly controller: AbortController;
  resolution: { readonly kind: "Resolving"; readonly reply: Promise<Resolved> } | Resolved | null;
  application: { readonly sourceIdentity: string | null } | null;
}

/** Says an arrival that couldn't land, once: its transport says why where the server refused it.
 * The slip retracts when a later arrival retires the failure. */
export function useArrivalFailure(failure: SourceArrivalFailure | null): void {
  const { say, fail } = useOutcome();
  useEffect(() => failure === null ? undefined : failure.error !== null
    ? fail(failure.error, failure.title) : say({ fact: failure.title }), [failure, fail, say]);
}

export function useSourceArrival(input: {
  readonly ready: boolean;
  readonly sourceIdentity: string | null;
  /** Only the destination reader can decide whether its copied view was restored. */
  readonly restoreVisit?: {
    readonly visitId: string;
    readonly sourceIdentity: string | null;
    readonly outcome: "Pending" | "Restored" | "Absent" | "Failed";
  };
  readonly resolveLocally?: (target: SourceArrivalTarget, signal: AbortSignal) => Promise<SourceArrivalApplyTarget | null>;
  readonly reader?: {
    readonly waitForLocalSource: boolean;
    readonly locate: (target: SourceArrivalApplyTarget, doc: ReaderDocument) => ReaderTarget | null;
  };
  readonly apply: (target: SourceArrivalApplyTarget, context: SourceArrivalContext) => Promise<SourceArrivalOutcome>;
  readonly onAttempt?: (signal: AbortSignal, target: SourceArrivalTarget) => void;
}) {
  const runtime = requirePaneRuntime(usePaneRuntime(), "useSourceArrival");
  const active = usePaneIsActive();
  const availability = useAuthoredAvailability();
  const mobile = useIsMobileViewport();
  const workspace = useLatestWorkspace();
  const captured = useRef<ArrivalIntent | null>(null);
  const saved = usePaneVisitData(ARRIVAL, () => captured.current);
  const write = usePaneVisitDataWriter(ARRIVAL);
  const [owned, setOwned] = useState({ visitId: runtime.visitId, intent: saved });
  const intent = owned.visitId === runtime.visitId ? owned.intent : saved;
  captured.current = intent;
  const [status, setStatus] = useState<ArrivalStatus | null>(null);
  const currentStatus = useRef<ArrivalStatus | null>(null);
  const [defect, setDefect] = useState<{ error: unknown } | null>(null);
  const latest = useRef({ runtime, input });
  latest.current = { runtime, input };
  const work = useRef<ArrivalWork | null>(null);
  const focusLease = useRef<{ activationId: string; owned: boolean } | null>(null);
  const freshFocus = useRef<string | null>(null);

  const publishStatus = useCallback((next: ArrivalStatus | null) => {
    currentStatus.current = next;
    setStatus(next);
  }, []);
  const remember = useCallback((next: ArrivalIntent | null) => {
    captured.current = next;
    write(next);
    setOwned({ visitId: latest.current.runtime.visitId, intent: next });
  }, [write]);
  const spend = useCallback((intent: ArrivalIntent | null) => {
    if (intent?.purpose === "Open") workspace().spendSource(intent.activationId);
  }, [workspace]);
  const clear = useCallback(() => {
    work.current?.controller.abort();
    work.current = null;
    spend(captured.current);
    remember(null);
    publishStatus(null);
  }, [publishStatus, remember, spend]);
  const supersede = useCallback(({ preserveSignal, retireFailure }: {
    preserveSignal: AbortSignal | null;
    retireFailure: boolean;
  }) => {
    if (preserveSignal !== null && work.current?.controller.signal === preserveSignal) return;
    const intent = captured.current;
    const status = currentStatus.current;
    if (!intent) return;
    const matching = status?.visitId === latest.current.runtime.visitId && status.activationId === intent.activationId;
    if (!retireFailure && latest.current.input.reader && intent.purpose === "Open") {
      if (intent.phase === "Pending" && (!matching || status.pending)) {
        spend(intent);
        remember({ ...intent, phase: "PaintPending" });
      }
      return;
    }
    if (intent.phase === "Pending" && (!matching || status.pending)) {
      work.current?.controller.abort();
      spend(intent);
      remember({ ...intent, phase: "Retired" });
      publishStatus(null);
    } else if (retireFailure && (intent.phase === "Applied" || intent.phase === "PaintPending" || matching && status.failure !== null)) {
      work.current?.controller.abort();
      spend(intent);
      remember({ ...intent, phase: "Retired" });
      publishStatus(null);
    }
  }, [publishStatus, remember, spend]);

  useLayoutEffect(() => {
    const delivery = runtime.paneEntryDelivery;
    if (delivery?.entry.kind !== "InspectSource") return;
    const entry = delivery.entry;
    const next: ArrivalIntent = { activationId: delivery.activationId,
      target: entry.target,
      purpose: entry.purpose,
      phase: "Pending", sourceIdentity: null };
    write(next);
    if (!runtime.claimPaneEntryDelivery(delivery)) return;
    if (mobile && next.purpose === "Open" && !(next.target.kind === "reader_destination" && next.target.destination.target.kind === "evidence_item")) runtime.closeSecondaryPane({ restoreFocus: false });
    const previous = work.current;
    previous?.controller.abort(previous.visitId === runtime.visitId ? LINK_REPLACED : undefined);
    work.current = { visitId: runtime.visitId, activationId: next.activationId, controller: new AbortController(), resolution: null, application: null };
    spend(captured.current);
    freshFocus.current = next.purpose === "PaintAddress" ? null : next.activationId;
    captured.current = next;
    setOwned({ visitId: runtime.visitId, intent: next });
  }, [mobile, runtime, spend, write]);

  const activationId = intent?.activationId ?? null;
  const { ready, sourceIdentity } = input;
  const resolveBeforeReady = input.reader?.waitForLocalSource === false ||
    input.reader !== undefined && input.resolveLocally !== undefined;
  const restoreOutcome = input.restoreVisit?.outcome ?? null;
  const route = runtime.routeId;
  const anchor = intent?.target.kind === "resource" && intent.target.resource_ref.startsWith("passage_anchor:") &&
    (route === "media" || route === "xCapture" || route === "note" || route === "highlight")
    ? intent.target.resource_ref.slice("passage_anchor:".length) : null;
  const authored = anchor !== null && availability.kind === "ready" ? availability.store : null;
  const waitingForPassage = anchor !== null && (availability.kind === "opening" || availability.kind === "preparing");
  useLayoutEffect(() => () => {
    work.current?.controller.abort();
    work.current = null;
  }, [runtime.visitId]);
  useLayoutEffect(() => {
    if (!activationId) { focusLease.current = null; return; }
    const lease = { activationId, owned: freshFocus.current === activationId };
    freshFocus.current = null;
    focusLease.current = lease;
    const release = (event?: Event) => {
      if (event && !isNavigationAttention(event)) return;
      lease.owned = false;
      for (const event of NAVIGATION_ATTENTION_EVENTS) window.removeEventListener(event, release, true);
    };
    for (const event of NAVIGATION_ATTENTION_EVENTS) window.addEventListener(event, release, { capture: true, passive: true });
    return () => {
      release();
    };
  }, [activationId, runtime.visitId]);
  useEffect(() => {
    const intent = captured.current;
    if (!intent || intent.activationId !== activationId || intent.phase === "Retired") return;
    const visitId = runtime.visitId;
    const previous = currentStatus.current;
    const admitted = previous?.visitId === visitId && previous.activationId === intent.activationId;
    const post = intent.target.kind === "x_post";
    if (admitted && previous.failure !== null && previous.sourceIdentity === sourceIdentity) return;
    // The post resolver names the primary of the currently mounted publication.
    if (post && sourceIdentity === null) return;
    const primaryChanged = post && admitted && previous.sourceIdentity !== sourceIdentity;
    if (intent.purpose === "RestoreVisit") {
      if (!ready) return;
      const decision = latest.current.input.restoreVisit;
      if (decision && (decision.visitId !== visitId || decision.sourceIdentity !== sourceIdentity || decision.outcome === "Pending")) return;
      if (decision?.outcome === "Restored" || decision?.outcome === "Failed") {
        remember({ ...intent, sourceIdentity, phase: decision.outcome === "Restored" ? "Applied" : "Retired" });
        publishStatus({ visitId, activationId: intent.activationId, sourceIdentity, pending: false,
          // A failed copied-view attempt remains with the reader's navigation failure.
          failure: null });
        return;
      }
    }
    if (primaryChanged && previous.failure !== null) remember({ ...intent, phase: "PaintPending" });
    if (primaryChanged || !work.current || work.current.visitId !== visitId || work.current.activationId !== activationId ||
        work.current.controller.signal.aborted) {
      work.current?.controller.abort();
      work.current = { visitId, activationId, controller: new AbortController(), resolution: null, application: null };
    }
    const attempt = work.current;
    const { controller } = attempt;
    const { signal } = controller;
    const pending: ArrivalStatus = { visitId, activationId: intent.activationId, sourceIdentity, pending: true, failure: null };
    const paintOnly = () => intent.purpose === "PaintAddress" || captured.current?.phase === "PaintPending" ||
      intent.phase === "Applied" && (post || intent.sourceIdentity === sourceIdentity);
    const refuse = (failure: NonNullable<ArrivalStatus["failure"]>) => {
      spend(intent);
      if (paintOnly()) {
        remember({ ...intent, sourceIdentity, phase: "Retired" });
        publishStatus(null);
      } else publishStatus({ ...pending, pending: false, failure });
    };
    if (!admitted) {
      publishStatus(pending);
      if (intent.purpose !== "PaintAddress") latest.current.input.onAttempt?.(signal, intent.target);
    }
    if (signal.aborted || captured.current?.phase === "Retired") return;
    if (waitingForPassage || !ready && !resolveBeforeReady && intent.target.kind !== "invalid_destination") return;
    if (intent.target.kind === "invalid_destination") {
      refuse({ title: intent.target.reason === "location_too_long" ? "this link is too long to open." : "this link is broken.", error: null });
      return;
    }
    if (ready && intent.target.kind === "reader_destination" && intent.target.destination.source_identity !== sourceIdentity) {
      const target = intent.target.destination.target;
      const title = target.kind === "range" || target.kind === "pdf_find"
        ? sourceIdentity === null ? "couldn’t find that match here." : "that match is from another version of this document."
        : sourceIdentity === null ? "couldn’t open that location." : "that location is from another version of this document.";
      controller.abort();
      refuse({ title, error: null });
      return;
    }
    if (!post && intent.sourceIdentity !== null && intent.sourceIdentity !== sourceIdentity) {
      controller.abort();
      refuse({ title: sourceIdentity === null ? "couldn’t open that location." : "that location is from another version of this document.", error: null });
      return;
    }
    if (attempt.application?.sourceIdentity === sourceIdentity) return;
    const ownsWork = () => {
      const now = workspace();
      const pane = now.state.panes.find((pane) => pane.id === runtime.paneId);
      const newer = now.pendingPaneEntryDeliveryByPaneId.get(runtime.paneId);
      return !signal.aborted && pane?.current_visit.id === visitId &&
        (!newer || newer.activationId === intent.activationId) &&
        captured.current?.activationId === intent.activationId && captured.current.phase !== "Retired";
    };
    const current = () => ownsWork() && latest.current.input.sourceIdentity === sourceIdentity;
    publishStatus(pending);
    const resolve = async (): Promise<SourceArrivalApplyTarget | null> => {
      const local = intent.target.kind === "resource" && (latest.current.runtime.routeId === "media" || latest.current.runtime.routeId === "xCapture") &&
        intent.target.resource_ref.startsWith("highlight:") ? intent.target.resource_ref.slice("highlight:".length) : null;
      if (intent.target.kind === "reader_destination") return intent.target;
      if (ready && intent.target.kind === "resource" && (latest.current.runtime.routeId === "note" || latest.current.runtime.routeId === "highlight") &&
          intent.target.resource_ref === latest.current.runtime.resourceRef) return intent.target;
      if (local !== null) return { kind: "highlight", highlight_id: local };
      if (anchor !== null) {
        const states = await authored?.readStates(selectStates({ anchor_ids: [anchor] }));
        if (!ownsWork()) return null;
        const passage = states?.passages.find(passage => passage.anchor_id === anchor);
        let canonical_source_ref: string | null = null;
        if (authored && passage?.capture.value.locator === null && passage.source_ref.startsWith("media:") &&
            latest.current.runtime.routeId === "media" && passage.source_ref !== latest.current.runtime.resourceRef) {
          canonical_source_ref = (await authored.query({ kind: "source_alias", ref: passage.source_ref })).canonical_source_ref;
          if (!ownsWork()) return null;
        }
        return passage ? { kind: "passage", passage, canonical_source_ref } : null;
      }
      const resolveLocally = latest.current.input.resolveLocally;
      const localTarget = resolveLocally ? await resolveLocally(intent.target, signal) : null;
      if (!ownsWork() || localTarget !== null || resolveLocally && !(remoteReady() && navigator.onLine)) return localTarget;
      const destination = latest.current.runtime;
      const readingMediaId = destination.routeId === "media" && destination.resourceRef?.startsWith("media:")
        ? destination.resourceRef.slice("media:".length) : null;
      const citation = intent.target.kind === "message_citation" ? intent.target : null;
      const resolveTarget = citation ? { kind: "citation", edge_id: citation.edge_id, side: "source" } : intent.target;
      const { data } = await apiFetch<ApiJson<"/resource-items/source-targets/resolve", "post">>(
        "/api/resource-items/source-targets/resolve",
        { method: "POST", body: JSON.stringify({ target: resolveTarget, reading_media_id: readingMediaId }), signal },
      );
      if (!ownsWork()) return null;
      const source = data.source_activation;
      if (citation) {
        return data.location.kind === "resource" && source?.resource_ref === `message:${citation.message_id}` ? citation : null;
      }
      // Endpoint queries never change the source ownership.
      const sameOwner = source?.resource_ref && destination.resourceRef
        ? source.resource_ref === destination.resourceRef
        : (data.location.kind === "resource" || destination.routeId === "xCapture" || destination.routeId === "librarian") && source?.kind === "route" && source.href !== null && resolveWorkspaceActivationRouteId(source.href) === resolveWorkspaceActivationRouteId(destination.href);
      return data.location.kind === "unavailable" || !sameOwner ? null : { kind: "source", source: data };
    };
    const resolution = attempt.resolution ??= {
      kind: "Resolving",
      reply: resolve().then(
        (target): Resolved => attempt.resolution = { kind: "Target", target },
        (error: unknown): Resolved => attempt.resolution = { kind: "Failure", error },
      ),
    };
    const run = async () => {
      try {
        const result = resolution.kind === "Resolving" ? await resolution.reply : resolution;
        const currentIntent = captured.current;
        if (!current() || !ready || !currentIntent || attempt.application?.sourceIdentity === sourceIdentity) return;
        attempt.application = { sourceIdentity };
        if (result.kind === "Failure") throw result.error;
        const target = result.target?.kind === "source" && sourceIdentity === null &&
          (result.target.source.location.kind === "located" || result.target.source.location.kind === "point")
          ? null : result.target;
        const pinnedIntent = { ...currentIntent, sourceIdentity };
        remember(pinnedIntent);
        const apply = async (restored: boolean) => target === null ? "Unavailable" : latest.current.input.apply(target, {
          activationId: intent.activationId,
          signal,
          purpose: intent.purpose,
          get restored() { return restored || paintOnly(); },
          mayFocus: (element) => {
            const owner = getInteractionOwner();
            const destinationModal = element && owner?.options.current.kind === "modal" && owner.element?.contains(element);
            return current() && !paintOnly() && focusLease.current?.activationId === intent.activationId && focusLease.current.owned && workspace().state.active_primary_pane_id === runtime.paneId && (owner === null || Boolean(destinationModal));
          },
        });
        const restoring = paintOnly();
        let outcome = await apply(restoring);
        if (!restoring && current() && outcome === "Cancelled" && paintOnly()) outcome = await apply(true);
        if (!current()) return;
        if (outcome !== "Unavailable") spend(intent);
        if (outcome === "Applied" && (target?.kind === "resource" || target?.kind === "source" && target.source.location.kind === "resource")) {
          remember(null);
          publishStatus(null);
          return;
        }
        switch (outcome) {
          case "Applied":
            remember({ ...pinnedIntent, phase: "Applied" });
            publishStatus({ ...pending, pending: false });
            break;
          case "Unavailable":
            controller.abort();
            refuse({ title: latest.current.input.resolveLocally ? "couldn’t locate this passage in this version."
              : intent.target.kind === "reader_destination" && (intent.target.destination.target.kind === "range" || intent.target.destination.target.kind === "pdf_find")
                ? "couldn’t find that match here." : "couldn’t open that location.", error: null });
            break;
          case "Cancelled":
          case "FailureHandled":
            controller.abort();
            remember({ ...pinnedIntent, phase: "Retired" });
            publishStatus({ ...pending, pending: false });
            break;
          default: assertNever(outcome);
        }
      } catch (error) {
        if (!current() || handleUnauthenticatedApiError(error)) return;
        if (!isApiError(error) || isSameSystemApiDefect(error)) { setDefect({ error }); return; }
        controller.abort();
        refuse({
          title: "couldn’t open that location.",
          error: intent.target.kind === "message_citation" && error.code === "E_NOT_FOUND" ? null : error,
        });
      }
    };
    void run();
    // The stable activation id owns one operation. apply reads current host
    // callbacks; acknowledging the same intent does not create another arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- justify-eslint-override: activation, visit and source identity own the operation
  }, [activationId, ready, resolveBeforeReady, restoreOutcome, runtime.visitId, sourceIdentity, workspace, publishStatus, remember, spend, anchor, authored, waitingForPassage]);

  useEffect(() => {
    if (!active || intent?.phase !== "Applied") return;
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.shiftKey && !event.defaultPrevented && !hasActiveInteractionOwner()) { event.preventDefault(); clear(); }
    };
    document.addEventListener("keydown", dismiss);
    return () => document.removeEventListener("keydown", dismiss);
  }, [active, clear, intent?.phase]);

  if (defect) throw defect.error;
  return {
    pending: status?.visitId === runtime.visitId && status.activationId === activationId && status.pending,
    failure: status?.visitId === runtime.visitId && status.activationId === activationId ? status.failure : null,
    clear,
    supersede,
    initialLink(doc: ReaderDocument): ReaderLink | null {
      const intent = captured.current;
      const attempt = work.current;
      if (intent?.purpose !== "Open" || intent.phase !== "Pending" || !attempt ||
          attempt.visitId !== runtime.visitId || attempt.activationId !== intent.activationId || attempt.controller.signal.aborted) return null;
      const newer = workspace().pendingPaneEntryDeliveryByPaneId.get(runtime.paneId);
      if (newer && newer.activationId !== intent.activationId) return null;
      const candidate = intent.target.kind === "reader_destination" ? intent.target
        : attempt.resolution?.kind === "Target" ? attempt.resolution.target : null;
      const target = candidate && latest.current.input.reader?.locate(candidate, doc);
      return target ? { kind: "Workspace", id: intent.activationId, target, signal: attempt.controller.signal } : null;
    },
  };
}
