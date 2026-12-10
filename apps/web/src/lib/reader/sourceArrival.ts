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
  readonly phase: "Pending" | "Applied" | "Retired";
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
  const operation = useRef<AbortController | null>(null);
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
    operation.current?.abort();
    operation.current = null;
    spend(captured.current);
    remember(null);
    publishStatus(null);
  }, [publishStatus, remember, spend]);
  const supersede = useCallback(({ preserveSignal, retireFailure }: {
    preserveSignal: AbortSignal | null;
    retireFailure: boolean;
  }) => {
    if (preserveSignal !== null && operation.current?.signal === preserveSignal) return;
    const intent = captured.current;
    const status = currentStatus.current;
    if (!intent) return;
    const matching = status?.visitId === latest.current.runtime.visitId && status.activationId === intent.activationId;
    if (intent.phase === "Pending" && (!matching || status.pending)) {
      operation.current?.abort();
      spend(intent);
      remember({ ...intent, phase: "Retired" });
      publishStatus(null);
    } else if (retireFailure && (intent.phase === "Applied" || matching && status.failure !== null)) {
      operation.current?.abort();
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
    operation.current?.abort();
    operation.current = null;
    spend(captured.current);
    freshFocus.current = next.purpose === "PaintAddress" ? null : next.activationId;
    captured.current = next;
    setOwned({ visitId: runtime.visitId, intent: next });
  }, [mobile, runtime, spend, write]);

  const activationId = intent?.activationId ?? null;
  const { ready, sourceIdentity } = input;
  const restoreOutcome = input.restoreVisit?.outcome ?? null;
  const route = runtime.routeId;
  const anchor = intent?.target.kind === "resource" && intent.target.resource_ref.startsWith("passage_anchor:") &&
    (route === "media" || route === "xCapture" || route === "note" || route === "highlight")
    ? intent.target.resource_ref.slice("passage_anchor:".length) : null;
  const authored = anchor !== null && availability.kind === "ready" ? availability.store : null;
  const waitingForPassage = anchor !== null && (availability.kind === "opening" || availability.kind === "preparing");
  useLayoutEffect(() => () => {
    operation.current?.abort();
    operation.current = null;
  }, [activationId, runtime.visitId]);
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
    if (admitted && previous.failure !== null && previous.sourceIdentity === sourceIdentity) return;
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
    if (!admitted || !operation.current || operation.current.signal.aborted) {
      operation.current?.abort();
      operation.current = new AbortController();
    }
    const controller = operation.current;
    const { signal } = controller;
    const pending: ArrivalStatus = { visitId, activationId: intent.activationId, sourceIdentity, pending: true, failure: null };
    const refuse = (failure: NonNullable<ArrivalStatus["failure"]>) => {
      spend(intent);
      if (intent.purpose === "PaintAddress") {
        remember({ ...intent, phase: "Retired" });
        publishStatus(null);
      } else publishStatus({ ...pending, pending: false, failure });
    };
    if (!admitted) {
      publishStatus(pending);
      if (intent.purpose !== "PaintAddress") latest.current.input.onAttempt?.(signal, intent.target);
    }
    if (signal.aborted || captured.current?.phase === "Retired") return;
    // A post names its current primary, which can arrive after failed work is
    // retried. Until a document exists, its import owns the visible outcome.
    if (intent.target.kind === "x_post" && sourceIdentity === null) return;
    if (!ready && intent.target.kind !== "invalid_destination") return;
    if (intent.target.kind === "invalid_destination") {
      refuse({ title: intent.target.reason === "location_too_long" ? "this link is too long to open." : "this link is broken.", error: null });
      return;
    }
    if (intent.target.kind === "reader_destination" && intent.target.destination.source_identity !== sourceIdentity) {
      const target = intent.target.destination.target;
      const title = target.kind === "range" || target.kind === "pdf_find"
        ? sourceIdentity === null ? "couldn’t find that match here." : "that match is from another version of this document."
        : sourceIdentity === null ? "couldn’t open that location." : "that location is from another version of this document.";
      refuse({ title, error: null });
      return;
    }
    if (intent.target.kind !== "x_post" && intent.sourceIdentity !== null && intent.sourceIdentity !== sourceIdentity) {
      refuse({ title: sourceIdentity === null ? "couldn’t open that location." : "that location is from another version of this document.", error: null });
      return;
    }
    const pinnedIntent = { ...intent, sourceIdentity };
    if (sourceIdentity !== null && (intent.sourceIdentity === null || intent.target.kind === "x_post" && intent.sourceIdentity !== sourceIdentity)) {
      remember(pinnedIntent);
    }
    const current = () => {
      const now = workspace();
      const pane = now.state.panes.find((pane) => pane.id === runtime.paneId);
      const newer = now.pendingPaneEntryDeliveryByPaneId.get(runtime.paneId);
      return !signal.aborted && pane?.current_visit.id === visitId &&
        (!newer || newer.activationId === intent.activationId) &&
        captured.current?.activationId === intent.activationId && captured.current.phase !== "Retired" &&
        latest.current.input.sourceIdentity === sourceIdentity;
    };
    publishStatus(pending);
    const run = async () => {
      try {
        let target: SourceArrivalApplyTarget | null;
        const local = intent.target.kind === "resource" && (latest.current.runtime.routeId === "media" || latest.current.runtime.routeId === "xCapture") &&
          intent.target.resource_ref.startsWith("highlight:") ? intent.target.resource_ref.slice("highlight:".length) : null;
        if (intent.target.kind === "reader_destination") target = intent.target;
        else if (ready && intent.target.kind === "resource" && (latest.current.runtime.routeId === "note" || latest.current.runtime.routeId === "highlight") &&
            intent.target.resource_ref === latest.current.runtime.resourceRef) target = intent.target;
        else if (local !== null) target = { kind: "highlight", highlight_id: local };
        else if (anchor !== null) {
          if (waitingForPassage) return;
          const states = await authored?.readStates(selectStates({ anchor_ids: [anchor] }));
          if (!current()) return;
          const passage = states?.passages.find(passage => passage.anchor_id === anchor);
          let canonical_source_ref: string | null = null;
          if (authored && passage?.capture.value.locator === null && passage.source_ref.startsWith("media:") &&
              latest.current.runtime.routeId === "media" && passage.source_ref !== latest.current.runtime.resourceRef) {
            canonical_source_ref = (await authored.query({ kind: "source_alias", ref: passage.source_ref })).canonical_source_ref;
            if (!current()) return;
          }
          target = passage ? { kind: "passage", passage, canonical_source_ref } : null;
        }
        else {
          const resolveLocally = latest.current.input.resolveLocally;
          target = resolveLocally ? await resolveLocally(intent.target, signal) : null;
          if (!current()) return;
          if (target === null && (!resolveLocally || remoteReady() && navigator.onLine)) {
            const destination = latest.current.runtime;
            const readingMediaId = destination.routeId === "media" && destination.resourceRef?.startsWith("media:")
              ? destination.resourceRef.slice("media:".length) : null;
            const citation = intent.target.kind === "message_citation" ? intent.target : null;
            const resolveTarget = citation ? { kind: "citation", edge_id: citation.edge_id, side: "source" } : intent.target;
            const { data } = await apiFetch<ApiJson<"/resource-items/source-targets/resolve", "post">>(
              "/api/resource-items/source-targets/resolve",
              { method: "POST", body: JSON.stringify({ target: resolveTarget, reading_media_id: readingMediaId }), signal },
            );
            if (!current()) return;
            const source = data.source_activation;
            if (citation) {
              target = data.location.kind === "resource" && source?.resource_ref === `message:${citation.message_id}` ? citation : null;
            } else {
              // Endpoint queries never change the source ownership.
              const sameOwner = source?.resource_ref && destination.resourceRef
                ? source.resource_ref === destination.resourceRef
                : (data.location.kind === "resource" || destination.routeId === "xCapture" || destination.routeId === "librarian") && source?.kind === "route" && source.href !== null && resolveWorkspaceActivationRouteId(source.href) === resolveWorkspaceActivationRouteId(destination.href);
              // The destination validates its typed locator and publication identity;
              // current() separately fences the complete mounted view for this attempt.
              target = data.location.kind === "unavailable" || !sameOwner || ((data.location.kind === "located" || data.location.kind === "point") && sourceIdentity === null)
                ? null : { kind: "source", source: data };
            }
          }
        }
        const outcome = target === null ? "Unavailable" : await latest.current.input.apply(target, {
          activationId: intent.activationId,
          signal,
          purpose: intent.purpose,
          restored: intent.purpose === "PaintAddress" || intent.phase === "Applied" && intent.sourceIdentity === sourceIdentity,
          mayFocus: (element) => {
            const owner = getInteractionOwner();
            const destinationModal = element && owner?.options.current.kind === "modal" && owner.element?.contains(element);
            return current() && focusLease.current?.activationId === intent.activationId && focusLease.current.owned && workspace().state.active_primary_pane_id === runtime.paneId && (owner === null || Boolean(destinationModal));
          },
        });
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
            remember({ ...pinnedIntent, phase: "Pending" });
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
    return () => {
      controller.abort();
    };
    // The stable activation id owns one operation. apply reads current host
    // callbacks; acknowledging the same intent does not create another arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- justify-eslint-override: activation, visit and source identity own the operation
  }, [activationId, ready, restoreOutcome, runtime.visitId, sourceIdentity, workspace, publishStatus, remember, spend, anchor, authored, waitingForPassage]);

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
  };
}
