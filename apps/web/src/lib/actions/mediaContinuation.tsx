"use client";

/**
 * One account's external-media intention, retained independently of its row or
 * picker. URL admission files the item and retains exact guards through response
 * loss. Nothing survives a reload. A refusal reports once; a save
 * that may have gone through stands until it is retried or resolved. Either way the
 * subject's own lectern or library control then carries its recovery.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Hold, useResendFeedback, useOutcome } from "@/components/feedback/Feedback";
import type { CommandVerb, Line } from "@/components/feedback/stage";
import type { ActionContext } from "@/lib/actions/ResourceActionsProvider";
import { useActionRuntime } from "@/lib/actions/ResourceActionsProvider";
import { isApiError, isSameSystemApiDefect, outcomeUnknown, requestWithDeadline, type ApiError } from "@/lib/api/client";
import { UNKNOWN_OUTCOME_REASON } from "@/lib/api/failure";
import { publishChange } from "@/lib/api/changes";
import { usePaneFreeServerValue } from "@/lib/api/serverState";
import { handleUnauthenticatedApiError } from "@/lib/auth/UnauthenticatedApiBoundary";
import { fetchBrowsePreview } from "@/lib/browse/api";
import { isAbortError } from "@/lib/errors";
import { publishImportsInvalidation } from "@/lib/imports/api";
import { useImports } from "@/lib/imports/ImportsProvider";
import { acceptUrl, fetchAcceptedSource } from "@/lib/imports/ingest";
import { placements, readAcquisitionGuard, type AcquisitionGuard, type LibraryDestination } from "@/lib/libraries/api";
import { useLibraryPlacementController, type LibraryPlacementOpenOptions } from "@/lib/libraries/placementController";
import type { MediaSubject } from "@/lib/media/mediaSummary";
import { useWorkGuard } from "@/lib/unsavedWork";
import { findPaneLandmarkFocusTarget } from "@/lib/workspace/paneDom";

type MediaDestination = { readonly kind: "Lectern" } | { readonly kind: "Library"; readonly library: LibraryDestination };
interface MediaContinuation {
  readonly intentId: string;
  readonly subject: Extract<MediaSubject, { kind: "External" }>;
  readonly destination: MediaDestination;
  readonly pickerKey: number | null;
  /** Complete means canonical handoff; a domain command owns any remaining placement. */
  readonly phase: "acquiring" | "resolving" | "applying" | "complete" | "unavailable";
  readonly sourceAttemptId: string | null;
  readonly url: string | null;
  readonly guard: AcquisitionGuard | null;
  readonly finalMediaId: string | null;
  readonly failure: ContinuationFailure | null;
  readonly retryRevision: number;
}
/** `unknown`: the save may have gone through. `review`: the next press chooses again rather
 * than resends. `error`: a transport failure, whose reason is the transport's. */
type ContinuationFailure = { readonly line: Line; readonly error: ApiError | null } & (
  | { readonly unknown: false; readonly review: boolean }
  | { readonly unknown: true; readonly review: false; readonly busy: boolean }
);
type Context = Pick<ActionContext, "sessionSignal" | "isActive" | "lectern" | "reportDefect" | "workspace">;
type External = Extract<MediaSubject, { kind: "External" }>;
export function admittedExternalMediaId(operation: MediaContinuation | null): string | null {
  return operation?.phase === "complete" ? operation.finalMediaId : null;
}
const destinationLabel = (destination: MediaDestination) => destination.kind === "Lectern" ? "lectern" : destination.library.name;
const addLine = (operation: MediaContinuation, reason?: string): Line =>
  ({ fact: `couldn’t add “${operation.subject.title}” to ${destinationLabel(operation.destination)}.`, reason });
const UNAVAILABLE = (operation: MediaContinuation): ContinuationFailure =>
  ({ line: { fact: `couldn’t save “${operation.subject.title}”.`, reason: "it’s no longer available." }, unknown: false, review: true, error: null });

/** The one recovery a failed continuation offers, wherever it is shown: a library's review
 * opens the picker; anything else sends again. */
export function continuationRecovery(operation: MediaContinuation, failure: ContinuationFailure): { readonly label: string; readonly retry: boolean } {
  const review = failure.review && operation.destination.kind === "Library";
  return { label: review ? "choose libraries" : "retry", retry: !review };
}

export function useMediaContinuationOwner(ctx: Context) {
  const placement = useLibraryPlacementController();
  const latest = useRef({ ctx, placement });
  latest.current = { ctx, placement };
  const [operations, setOperations] = useState<readonly MediaContinuation[]>([]);
  const current = useRef(operations);
  const listeners = useRef(new Set<() => void>());
  const guard = useWorkGuard();
  const update = (id: string, change: (operation: MediaContinuation) => MediaContinuation) => {
    current.current = current.current.map(operation => operation.intentId === id ? change(operation) : operation);
    setOperations(current.current);
    for (const listener of listeners.current) listener();
  };
  const get = (id: string) => current.current.find(operation => operation.intentId === id) ?? null;
  const readSubject = (target: string) => current.current.find(operation => operation.subject.target === target) ?? null;
  const creationState = (target: string) => {
    const { placement } = latest.current;
    return placement.hasFailedExternalCreation(target) ? "Unknown"
      : placement.hasPendingExternalCreation(target) ? "Pending" : "None";
  };
  const fail = (id: string, error: unknown, write = false) => {
    const { ctx } = latest.current;
    if (!ctx.isActive() || isAbortError(error)) return;
    if (!isApiError(error) || isSameSystemApiDefect(error)) {
      ctx.reportDefect({ error });
      return;
    }
    const operation = get(id);
    if (!operation) return;
    const code = error.code;
    const unavailable = code === "E_NOT_FOUND" || code === "E_IMPORT_NOT_FOUND";
    const failure: ContinuationFailure = write && (operation.failure?.unknown || outcomeUnknown(error))
      ? { line: { fact: `not sure “${operation.subject.title}” was saved.`, reason: UNKNOWN_OUTCOME_REASON }, unknown: true, review: false,
        busy: false, error: outcomeUnknown(error) ? null : error }
      : unavailable ? UNAVAILABLE(operation)
      : code === "E_RESOURCE_CONFLICT" ? { line: addLine(operation), unknown: false, review: true, error: null }
      : code === "E_FORBIDDEN" || code === "E_LIBRARY_FORBIDDEN" ? { line: addLine(operation, `you can’t add to ${destinationLabel(operation.destination)}.`), unknown: false, review: true, error: null }
      : { line: operation.sourceAttemptId === null ? { fact: `couldn’t import “${operation.subject.title}”.` } : addLine(operation), unknown: false, review: false, error };
    update(id, value => ({ ...value, phase: unavailable && !failure.unknown ? "unavailable" : value.phase, failure }));
    handleUnauthenticatedApiError(error);
  };
  const complete = (id: string, mediaId: string, options?: LibraryPlacementOpenOptions) => {
    const operation = get(id);
    if (operation === null || !latest.current.ctx.isActive()) return;
    update(id, value => ({ ...value, finalMediaId: mediaId, phase: "complete", failure: null }));
    const target = { kind: "Media", id: mediaId } as const;
    if (options) latest.current.placement.openLibraryPlacement([target], options);
    else latest.current.placement.retargetLibraryPlacement(operation.subject.target, target, operation.pickerKey);
  };
  const apply = async (id: string, mediaId: string) => {
    const operation = get(id);
    if (!operation || operation.phase === "complete" || operation.phase === "applying" || !latest.current.ctx.isActive()) return;
    update(id, value => ({ ...value, finalMediaId: mediaId, phase: "applying", failure: null }));
    const { ctx } = latest.current;
    const signal = ctx.sessionSignal();
    try {
      if (operation.destination.kind === "Library") {
        // Admission filed the item. A later removal must survive source deduplication.
        const library = operation.destination.library;
        const snapshot = await placements({ kind: "Media", id: mediaId }, signal);
        if (signal.aborted) return;
        if (!snapshot.placements.some(cell => cell.library_id === library.id && cell.relation !== "Absent")) {
          update(id, value => ({ ...value, failure: { line: addLine(value, `${library.name} changed since you chose it.`),
            unknown: false, review: true, error: null } }));
          return;
        }
      } else {
        await ctx.lectern.ensure({ mediaId, title: operation.subject.title });
        if (signal.aborted || !ctx.isActive()) return;
      }
      complete(id, mediaId);
    } catch (error) {
      if (signal.aborted || !ctx.isActive()) return;
      // A refresh can redirect even after a settled read. The attempt distinguishes
      // a new canonical owner from genuine loss of access.
      if (isApiError(error) && (error.code === "E_MEDIA_NOT_FOUND" || error.code === "E_NOT_FOUND")) {
        update(id, value => ({ ...value, phase: "resolving", finalMediaId: null, retryRevision: value.retryRevision + 1 }));
      } else fail(id, error);
    }
  };
  const acquire = async (id: string) => {
    const operation = get(id);
    if (!operation || operation.sourceAttemptId !== null) throw new Error("media acquisition is no longer pending");
    const signal = latest.current.ctx.sessionSignal();
    update(id, value => ({ ...value, phase: "acquiring", failure: value.failure?.unknown ? { ...value.failure, busy: true } : null,
      retryRevision: value.retryRevision + 1 }));
    try {
      const accepted = await requestWithDeadline({ signal, timeoutMs: 30_000, request: async requestSignal => {
        const guard = operation.guard ?? await readAcquisitionGuard(
          operation.destination.kind === "Library" ? [operation.destination.library] : [], requestSignal);
        requestSignal.throwIfAborted();
        update(id, value => ({ ...value, guard }));
        let url = operation.url;
        if (url === null) {
          const preview = await fetchBrowsePreview(operation.subject.target, requestSignal);
          requestSignal.throwIfAborted();
          if (preview.kind === "Podcast" || preview.kind === "Episode") throw new Error("external media target resolved to a podcast");
          url = preview.kind === "Epub" ? preview.kind_facts.import_href : preview.source_href;
          update(id, value => ({ ...value, url }));
        }
        return acceptUrl({ url, guard, id: operation.intentId, signal: requestSignal });
      } });
      if (!latest.current.ctx.isActive()) return;
      update(id, value => ({ ...value, sourceAttemptId: accepted.source_attempt_id, phase: "resolving", failure: null }));
      publishChange("Entries");
      publishImportsInvalidation();
    } catch (error) {
      const current = get(id);
      fail(id, error, current !== null && current.sourceAttemptId === null && current.guard !== null && current.url !== null);
    }
  };
  const start = (subject: External, destination: MediaDestination, pickerKey: number | null) => {
    if (readSubject(subject.target) || latest.current.placement.hasPendingExternalCreation(subject.target) || !latest.current.ctx.isActive()) return;
    const operation: MediaContinuation = { intentId: crypto.randomUUID(), subject, destination, pickerKey,
      phase: "acquiring", sourceAttemptId: null, url: null, guard: null,
      finalMediaId: null, failure: null, retryRevision: 0 };
    current.current = [...current.current, operation];
    setOperations(current.current);
    for (const listener of listeners.current) listener();
    void acquire(operation.intentId);
  };
  const openExternal = (subject: External, options: LibraryPlacementOpenOptions) =>
    latest.current.placement.openExternalLibraryPlacement({ target: subject.target,
      canChoose: () => readSubject(subject.target) === null && latest.current.ctx.isActive(),
      choose: (library, key) => start(subject, { kind: "Library", library }, key),
    }, options);
  const openLibraries = (subject: External, options: LibraryPlacementOpenOptions, capturedId: string | null) => {
    if (!latest.current.ctx.isActive()) return;
    const operation = readSubject(subject.target);
    const id = admittedExternalMediaId(operation);
    if (capturedId !== null && id !== capturedId) return;
    if (id !== null) {
      latest.current.placement.openLibraryPlacement([{ kind: "Media", id }], options);
      return;
    }
    const creation = creationState(subject.target);
    if (creation === "Unknown" || creation === "None" && operation === null) openExternal(subject, options);
  };
  useLayoutEffect(() => guard.register({ id: "media-continuations", scope: { kind: "account" },
    subscribe(listener) { listeners.current.add(listener); return () => { listeners.current.delete(listener); }; },
    read: () => ({ changed: false,
      unconfirmed: current.current.some(operation => operation.phase === "acquiring" && (operation.failure === null || operation.failure.unknown)),
      stopsBrowserWork: current.current.some(operation => operation.phase !== "complete"),
    }),
  }), [guard]);
  const api = {
    operations, start, readSubject, creationState, openLibraries,
    forSubject: (target: string) => operations.find(operation => operation.subject.target === target) ?? null,
    forgetDeletedMedia(mediaId: string) {
      current.current = current.current.filter(operation => operation.phase !== "complete" || operation.finalMediaId !== mediaId);
      setOperations(current.current);
      for (const listener of listeners.current) listener();
    },
    fail,
    resolve(id: string, source: Awaited<ReturnType<typeof fetchAcceptedSource>>) {
      const operation = get(id);
      if (operation?.phase === "resolving" && operation.failure === null && source.settled) void apply(id, source.media_id);
    },
    review(id: string, options?: LibraryPlacementOpenOptions) {
      const operation = get(id);
      if (!operation?.failure?.review || operation.failure.unknown) return;
      if (!options) {
        const paneId = latest.current.ctx.workspace().state.active_primary_pane_id;
        const anchor = () => findPaneLandmarkFocusTarget(paneId);
        options = { anchor, returnFocusFallback: anchor };
      }
      if (operation.finalMediaId !== null && operation.phase !== "unavailable" && operation.destination.kind === "Library") {
        complete(id, operation.finalMediaId, options);
        return;
      }
      current.current = current.current.filter(item => item.intentId !== id);
      setOperations(current.current);
      for (const listener of listeners.current) listener();
      if (operation.destination.kind === "Library") openExternal(operation.subject, options);
      else start(operation.subject, operation.destination, null);
    },
    retry(id: string) {
      const operation = get(id);
      if (!operation || operation.failure === null || operation.failure.review || operation.failure.unknown && operation.failure.busy) return;
      if (operation.sourceAttemptId === null) void acquire(id);
      else update(id, value => ({ ...value, phase: "resolving", finalMediaId: null, failure: null, retryRevision: value.retryRevision + 1 }));
    },
  };
  return {
    ...api,
    /** Imports refresh first, so a retry never reads the failure it recovers from. */
    recover(id: string, options?: LibraryPlacementOpenOptions) {
      const failure = get(id)?.failure;
      if (!failure) return;
      publishImportsInvalidation();
      if (failure.review) api.review(id, options); else api.retry(id);
    },
  };
}

/** The Imports observation clock is retained only while accepted identity needs it. */
export function MediaContinuationHost() {
  const { ctx } = useActionRuntime();
  const { retainObserver } = useImports();
  const owner = ctx.mediaContinuations;
  const resolving = owner.operations.some(operation => operation.phase === "resolving" && operation.failure === null);
  useEffect(() => resolving ? retainObserver() : undefined, [resolving, retainObserver]);
  return <>{owner.operations.map(operation => <ContinuationObservation key={operation.intentId} operation={operation} />)}</>;
}

function ContinuationObservation({ operation }: { readonly operation: MediaContinuation }) {
  const { ctx } = useActionRuntime();
  const imports = useImports();
  const { mediaContinuations: owner } = ctx;
  const attempt = operation.sourceAttemptId;
  const resolving = operation.phase === "resolving" && operation.failure === null && attempt !== null;
  const source = usePaneFreeServerValue({
    key: resolving ? `media-continuation:${operation.intentId}:${attempt}:${operation.retryRevision}` : null,
    stale: imports.observation,
    load: signal => {
      if (attempt === null) throw new Error("source continuation has no accepted attempt");
      return fetchAcceptedSource(attempt, signal);
    },
  });
  useEffect(() => {
    if (!resolving) return;
    if (source.status === "ready") {
      if (source.error !== null) owner.fail(operation.intentId, source.error);
      else if (source.fresh) owner.resolve(operation.intentId, source.data);
    } else if (source.status === "failed") owner.fail(operation.intentId, source.error);
    const error = imports.summary.status === "failed" && !imports.summary.retrying ? imports.summary.error
      : imports.summary.status === "ready" && !imports.summary.refreshing ? imports.summary.error : null;
    if (source.status === "ready" && !source.data.settled && error !== null) owner.fail(operation.intentId, error);
  }, [source, resolving, imports.summary, owner, operation.intentId]);
  const { say, fail } = useOutcome();
  const resendFeedback = useResendFeedback();
  const failure = operation.failure;
  const recover: CommandVerb | null = failure === null || operation.phase === "unavailable" ? null
    : { label: continuationRecovery(operation, failure).label, commandKey: `recover ${operation.intentId}`, busy: failure.unknown && failure.busy, run: () => owner.recover(operation.intentId) };
  useEffect(() => {
    if (failure === null || failure.unknown && (failure.busy || failure.error === null)) return;
    return failure.error !== null ? fail(failure.error, failure.unknown ? `couldn’t retry saving “${operation.subject.title}”.` : failure.line.fact, recover ?? undefined) : say(failure.line, recover ? [recover] : undefined);
    // One report per refusal the owner records, retracted once it resolves or retries.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- justify-eslint-override: keyed to the failure identity alone
  }, [failure]);
  return failure?.unknown ? <Hold id={operation.intentId} attempt={operation.retryRevision - (failure.busy ? 1 : 0)}
    {...resendFeedback({ line: failure.line, resend: recover })} /> : null;
}
