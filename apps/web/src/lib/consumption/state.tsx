"use client";

/**
 * Read-state writes: finish (with its exact untimed inverse), mark unread, reset progress and
 * natural-end settlement. State writes are absolute; undo replays its exact acknowledged receipt.
 * A mounted reader or player
 * holding unsaved progress of the media flushes and pauses it first (`prepare`), and reads the
 * server's answer after (`reconcile`), so its own stale save never contradicts the write (Q7).
 * Each write publishes `Consumption` (and `Lectern` when a row moves).
 */

import { UNKNOWN_OUTCOME_REASON } from "@/lib/api/failure";
import { useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useOutcome, useResendFeedback, type Outcome } from "@/components/feedback/Feedback";
import type { Verbs } from "@/components/feedback/stage";
import {
  admissionRefusal,
  apiFetch,
  outcomeUnknown,
  requestWithDeadline,
  isApiError,
  isSameSystemApiDefect,
} from "@/lib/api/client";
import { useAuthenticatedAccount } from "@/lib/account/authenticatedAccount";
import { useWorkGuard, type WorkGuard } from "@/lib/unsavedWork";
import { createCollectionCommands, type HeldWrite } from "./collectionCommands";
import { ProgressPreparationError, PROGRESS_PREPARATION_FACT } from "@/lib/consumption/progressFence";
import { invalidateReads, publishChange } from "@/lib/api/changes";
import type { ApiJson } from "@/lib/api/wire";
import { remoteReady } from "@/lib/native/admission";
import type { CollectionTarget } from "./api";
import { observeConsumption, type EpisodeConsumptionObservation } from "./listening";
import { handleUnauthenticatedApiError } from "@/lib/auth/UnauthenticatedApiBoundary";

export interface ProgressHolder {
  prepare(mediaId: string): Promise<void>;
  reconcile(mediaId: string, observation?: EpisodeConsumptionObservation): Promise<void>;
}

const holders = new Set<ProgressHolder>();

/** Register a mounted reader or player; returns its unregister. */
export function holdProgress(holder: ProgressHolder): () => void {
  holders.add(holder);
  return () => holders.delete(holder);
}

/** Await all preparations; reconcile only holder/id pairs that prepared successfully. */
export async function withProgressFence<T>(mediaIds: readonly string[], write: () => Promise<T>): Promise<T> {
  const prepared: { holder: ProgressHolder; mediaId: string }[] = [];
  try {
    const results = await Promise.allSettled([...holders].flatMap(holder =>
      mediaIds.map(async mediaId => {
        await holder.prepare(mediaId);
        prepared.push({ holder, mediaId });
      }),
    ));
    for (const result of results) if (result.status === "rejected") throw result.reason;
    return await write();
  } finally {
    await Promise.allSettled(prepared.map(({ holder, mediaId }) => holder.reconcile(mediaId)));
  }
}

export interface ConsumptionUndo {
  readonly commandKey: string;
  readonly target: { kind: "Media"; mediaId: string } | CollectionTarget;
  readonly title: string;
  readonly actionLabel: string;
  readonly appliedState: "finished" | "unread";
  readonly scopeLabel: string | null;
  readonly changedCount: number;
  readonly phase: "Available" | "Sending" | "Unconfirmed";
}

interface UndoEntry {
  commandKey: string;
  mediaId: string;
  title: string;
  receipt: ApiJson<"/media/{media_id}/finish", "post">["data"];
  status: "Offered" | "Sending" | "Unconfirmed";
  /** Attempts that left its outcome unconfirmed; past zero it holds until it lands or retires. */
  unconfirmed: number;
  observed: number | null;
  unregister(): void;
}

/** Exact finish receipts stay in this account owner; prior uncertainty survives later refusal.
 * The subject's menu offers the inverse while it is offered; an unknown undo holds at the
 * account; each refused undo speaks once. */
function createConsumptionCommands(
  outcome: Pick<Outcome, "say" | "fail">,
  accountId: string,
  guard: WorkGuard,
  fail: (input: { error: unknown }) => void,
) {
  let lifetime: AbortController | null = null;
  const entries = new Map<string, UndoEntry>();
  const listeners = new Set<() => void>();
  const finishes = new Set<{ mediaId: string; observed: number | null }>();
  const uncertainEpisodeResets = new Set<string>();
  let snapshot: { undoItems: readonly ConsumptionUndo[]; holds: readonly HeldWrite[] } = { undoItems: [], holds: [] };
  const retry = (entry: UndoEntry): Verbs => [{ label: "retry", commandKey: entry.commandKey, run: () => void undo(entry) }];
  const publish = () => {
    snapshot = {
      undoItems: [...entries.values()].map<ConsumptionUndo>(entry => ({ commandKey: entry.commandKey,
        target: { kind: "Media", mediaId: entry.mediaId }, title: entry.title, actionLabel: "Undo finish", appliedState: "finished",
        scopeLabel: null, changedCount: 1, phase: entry.status === "Offered" ? "Available" : entry.status })),
      holds: [...entries.values()].flatMap((entry): HeldWrite[] => entry.unconfirmed === 0 ? [] : [{
        key: entry.commandKey, occurrence: entry, attempt: entry.unconfirmed - 1,
        line: { fact: `not sure undoing “${entry.title}” saved.`, reason: UNKNOWN_OUTCOME_REASON },
        resend: { label: "retry", commandKey: entry.commandKey, busy: entry.status === "Sending", run: () => void undo(entry) },
      }]),
    };
    for (const listener of listeners) listener();
  };
  const retire = (entry: UndoEntry) => {
    entry.unregister(); entries.delete(entry.commandKey); publish();
  };
  const invalidate = (revisions: ReadonlyMap<string, number>) => {
    for (const entry of [...entries.values()]) {
      const revision = revisions.get(entry.mediaId);
      if (revision === undefined) continue;
      if (entry.status === "Offered" && revision > entry.receipt.revision) retire(entry);
      else entry.observed = Math.max(entry.observed ?? 0, revision);
    }
    for (const pending of finishes) {
      const revision = revisions.get(pending.mediaId);
      if (revision !== undefined) pending.observed = Math.max(pending.observed ?? 0, revision);
    }
  };
  const collections = createCollectionCommands({ accountId, guard, outcome, fail, supersedeSingle: invalidate, fence: withProgressFence });
  async function undo(entry: UndoEntry): Promise<void> {
    const scope = lifetime;
    if (scope === null || scope.signal.aborted || entries.get(entry.commandKey) !== entry || entry.status === "Sending" || !remoteReady()) return;
    entry.status = "Sending"; publish();
    let restoredRevision: number;
    try {
      const response = await withProgressFence([entry.mediaId], () => {
        // The progress flush can outlive its account or native admission.
        if (lifetime !== scope || scope.signal.aborted || entries.get(entry.commandKey) !== entry) return Promise.resolve(null);
        if (!remoteReady()) throw admissionRefusal();
        return requestWithDeadline<ApiJson<"/media/{media_id}/finish/undo", "post">>({ signal: scope.signal, timeoutMs: 30_000,
          request: signal => apiFetch<ApiJson<"/media/{media_id}/finish/undo", "post">>(`/api/media/${entry.mediaId}/finish/undo`, {
            method: "POST", body: JSON.stringify(entry.receipt), signal,
          }),
        });
      });
      if (response === null) return;
      restoredRevision = response.data.override_revision;
    } catch (error) {
      if (lifetime !== scope || scope.signal.aborted || entries.get(entry.commandKey) !== entry) return;
      const defect = !(error instanceof ProgressPreparationError) && (!isApiError(error) || isSameSystemApiDefect(error));
      if (defect) { fail({ error }); return; }
      handleUnauthenticatedApiError(error);
      const fact = `couldn’t undo finishing “${entry.title}”.`;
      const gone = `can’t undo finishing “${entry.title}”.`;
      if (outcomeUnknown(error) || entry.unconfirmed > 0) {
        entry.unconfirmed += 1;
        entry.status = "Unconfirmed";
        publish();
      } else if (entry.observed !== null && entry.observed > entry.receipt.revision) {
        retire(entry);
        outcome.say({ fact: gone, reason: "its state changed since." });
      } else if (isApiError(error) && error.status === 404) {
        retire(entry);
        outcome.say({ fact: gone, reason: "it’s no longer available." });
      } else {
        entry.status = "Offered";
        publish();
        if (error instanceof ProgressPreparationError) outcome.say({ fact: PROGRESS_PREPARATION_FACT }, retry(entry));
        else if (isApiError(error) && error.code === "E_LIMIT") outcome.say({ fact, reason: "the lectern is full." }, retry(entry));
        else outcome.fail(error, fact, retry(entry)[0]);
      }
      return;
    }
    if (lifetime !== scope || scope.signal.aborted || entries.get(entry.commandKey) !== entry) return;
    retire(entry);
    collections.supersede([{ mediaId: entry.mediaId, revision: restoredRevision }]);
    publishChange("Consumption", "Feeds", "Lectern");
  }
  return {
    collections,
    commands: {
      ...collections.commands,
      undo(commandKey: string) { const entry = entries.get(commandKey); if (entry !== undefined) void undo(entry); else collections.commands.undo(commandKey); },
      async finish(mediaId: string, { title, leaveLectern }: { title: string; leaveLectern: boolean }): Promise<void> {
        const scope = lifetime;
        if (scope === null) return;
        const pending: { mediaId: string; observed: number | null } = { mediaId, observed: null };
        finishes.add(pending);
        let receipt: UndoEntry["receipt"] | null;
        try {
          const response = await withProgressFence([mediaId], () => lifetime !== scope || scope.signal.aborted ? Promise.resolve(null) :
            apiFetch<ApiJson<"/media/{media_id}/finish", "post">>(`/api/media/${mediaId}/finish`, {
              method: "POST", body: JSON.stringify({ leave_lectern: leaveLectern }), signal: scope.signal,
            }));
          receipt = response?.data ?? null;
        } finally { finishes.delete(pending); }
        if (lifetime !== scope || scope.signal.aborted || receipt === null) return;
        collections.supersede([{ mediaId, revision: receipt.revision }]);
        publishChange("Consumption", "Feeds", "Lectern");
        if (receipt.prior_status === "finished" && receipt.removed === null) return;
        if (pending.observed !== null && pending.observed > receipt.revision) return;
        const commandKey = `${mediaId}:${receipt.revision}:${crypto.randomUUID()}`;
        const entry: UndoEntry = { mediaId, title, receipt, commandKey, status: "Offered", unconfirmed: 0,
          observed: null, unregister: () => {} };
        entries.set(commandKey, entry);
        entry.unregister = guard.register({ id: `completion-undo:${commandKey}`, scope: { kind: "account" }, subscribe: listener => { listeners.add(listener); return () => { listeners.delete(listener); }; }, read: () => ({ changed: false, unconfirmed: entry.status !== "Offered", stopsBrowserWork: false }) });
        publish();
      },
      async markUnread(mediaId: string): Promise<void> {
        const scope = lifetime;
        if (scope === null) return;
        const response = await withProgressFence([mediaId], () => lifetime !== scope || scope.signal.aborted ? Promise.resolve(null) : apiFetch<ApiJson<"/media/{media_id}/unread", "post">>(`/api/media/${mediaId}/unread`, { method: "POST", signal: scope.signal }));
        if (lifetime !== scope || scope.signal.aborted || response === null) return;
        // null: the media has no register, so unread wrote nothing to supersede.
        const revision = response.data.override_revision;
        if (revision !== null) collections.supersede([{ mediaId, revision }]);
        publishChange("Consumption", "Feeds");
      },
      async resetProgress(mediaId: string, episode: { title: string; playable: boolean } | null): Promise<void> {
        const scope = lifetime;
        if (scope === null) return;
        const checkPlace = async () => {
          if (episode?.playable) {
            const { data } = await apiFetch<ApiJson<"/media/{media_id}/player", "get">>(
              `/api/media/${mediaId}/player`, { signal: scope.signal });
            if (lifetime !== scope || scope.signal.aborted) return;
            if (data.observation.media_id !== mediaId) throw new Error("reset readback changed episode");
            observeConsumption([data.observation]);
            await Promise.all([...holders].map(holder => holder.reconcile(mediaId, data.observation)));
          } else {
            await apiFetch<ApiJson<"/media/{media_id}", "get">>(
              `/api/media/${mediaId}`, { signal: scope.signal });
          }
          if (lifetime !== scope || scope.signal.aborted) return;
          uncertainEpisodeResets.delete(mediaId);
          invalidateReads("Consumption", "Feeds");
        };
        if (uncertainEpisodeResets.has(mediaId)) return checkPlace();
        let response: ApiJson<"/media/{media_id}/progress/reset", "post"> | null;
        try {
          response = await withProgressFence([mediaId], () => lifetime !== scope || scope.signal.aborted
            ? Promise.resolve(null)
            : apiFetch<ApiJson<"/media/{media_id}/progress/reset", "post">>(
              `/api/media/${mediaId}/progress/reset`, { method: "POST", signal: scope.signal }));
        } catch (error) {
          if (episode === null || !outcomeUnknown(error)) throw error;
          if (lifetime !== scope || scope.signal.aborted) return;
          uncertainEpisodeResets.add(mediaId);
          invalidateReads("Consumption", "Feeds");
          const retract = outcome.say({ fact: `couldn’t confirm resetting “${episode.title}”.` }, [{
            label: "check your place",
            commandKey: `check-reset:${mediaId}`,
            run: () => {
              retract();
              void checkPlace().catch((error: unknown) => {
                if (lifetime !== scope || scope.signal.aborted || handleUnauthenticatedApiError(error)) return;
                if (!isApiError(error) || isSameSystemApiDefect(error)) return fail({ error });
                outcome.fail(error, `couldn’t load your place in “${episode.title}”.`);
              });
            },
          }]);
          return;
        }
        if (lifetime !== scope || scope.signal.aborted || response === null) return;
        collections.supersede([{ mediaId, revision: response.data.override_revision }]);
        publishChange("Consumption", "Feeds");
      },
    },
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    snapshot: () => snapshot,
    attach() {
      const scope = new AbortController(); lifetime = scope;
      const stopCollections = collections.start();
      return () => {
        scope.abort(); if (lifetime !== scope) return; lifetime = null;
        stopCollections();
        for (const entry of entries.values()) entry.unregister();
        entries.clear(); finishes.clear(); uncertainEpisodeResets.clear(); publish();
      };
    },
  };
}

/** `collectionFailures` is every unknown undo or mark this account holds, for one mount at the
 * workspace to render as `Hold`s from `line`, `verbs` and `attempt`. The stores retain the exact
 * resend; this render owner projects the current shell and admission remedy. */
export function useConsumptionCommands(reportDefect: (failure: { error: unknown }) => void) {
  const outcome = useOutcome();
  const resendFeedback = useResendFeedback();
  // The owner reads the latest outcome, so a new shell verb never rebuilds it: a rebuild drops
  // every held write and offered undo.
  const latestOutcome = useRef(outcome);
  latestOutcome.current = outcome;
  const { accountId } = useAuthenticatedAccount();
  const guard = useWorkGuard();
  const owner = useMemo(() => createConsumptionCommands({
    say: (line, verbs) => latestOutcome.current.say(line, verbs),
    fail: (error, title, verb) => latestOutcome.current.fail(error, title, verb),
  }, accountId, guard, reportDefect), [accountId, guard, reportDefect]);
  const bulk = useSyncExternalStore(owner.collections.subscribe, owner.collections.snapshot, owner.collections.snapshot);
  const single = useSyncExternalStore(owner.subscribe, owner.snapshot, owner.snapshot);
  const undoItems = useMemo(() => [...single.undoItems, ...bulk.undoItems], [single.undoItems, bulk.undoItems]);
  const collectionFailures = useMemo(() => [...single.holds, ...bulk.failures].map(({ resend, ...held }) => ({ ...held,
    ...resendFeedback({ line: held.line, resend, sends: remoteReady }),
  })), [single.holds, bulk.failures, resendFeedback]);
  useLayoutEffect(() => owner.attach(), [owner]);
  return { commands: owner.commands, undoItems, collectionFailures };
}
