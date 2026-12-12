"use client";

/** Account-memory feed commands freeze ids, scope and guards before sending.
 * Accepted retires a command. Refused retires it and says its fact as a slip, unless its sender
 * passed `shown`, still stands, and a reread can answer the refusal: then it stays `Refused`,
 * its `refusal` the sender's to show, until the sender's `check` reviews it or the sender goes
 * (`release`). Sign-in, a stale build and a busy server are always the slip's, with their verb.
 * Unanswered, it stays `Unknown`, a held line in `feedback` until it is settled or `stop tracking`
 * forgets it. A check can observe the desired All placement or an import's result. A replay sends
 * the same body and ids. Under a stale build reload stands alone where it can work. Current
 * admission recovery outranks a replay's domain refusal.
 * So when `submit` resolves false, `pending(subject)` names
 * the outcome's one home: `Refused` is the sender's, `Unknown` is the held line's, and null was
 * said as a slip. Mount `feedback` once. Dismissal changes presentation only.
 */
import { useLayoutEffect, useMemo, useSyncExternalStore } from "react";
import { Hold, useResendFeedback, type Outcome } from "@/components/feedback/Feedback";
import { type Line } from "@/components/feedback/stage";
import { assertNever } from "@/lib/assertNever";
import { isApiError, isRefusal, isSameSystemApiDefect, outcomeUnknown, requestWithDeadline, type ApiError } from "@/lib/api/client";
import { invalidateReads, publishChange } from "@/lib/api/changes";
import { UNKNOWN_OUTCOME_REASON, transportOf } from "@/lib/api/failure";
import type { Schema } from "@/lib/api/wire";
import { handleUnauthenticatedApiError } from "@/lib/auth/UnauthenticatedApiBoundary";
import { isAbortError } from "@/lib/errors";
import { admitFeed, changeFeedImport, getFeedImport, stopFeed, createOpmlImport, changeOpmlImport, removeFeedEntry } from "./api";
import { feedRefusalReason } from "./paneState";
import { placements, setPlacement } from "@/lib/libraries/api";
import { useWorkGuard, type WorkGuard } from "@/lib/unsavedWork";

export type FeedCommand =
  | { kind: "OpmlCreate"; body: Schema<"OpmlImportCreateRequest"> }
  | { kind: "OpmlChange"; importId: string; action: "cancel" | "retry"; body: Schema<"OpmlImportMutationRequest"> }
  | { kind: "EpisodeSave"; mediaId: string; libraryId: string; body: Schema<"PlaceItemRequest"> & { included: true } }
  | { kind: "EntryRemove"; mediaId: string; body: Schema<"FeedEntryRemovalRequest"> }
  | { kind: "Admission"; libraryId: string; mode: "follow"; body: Schema<"FeedSubscriptionCreateRequest"> }
  | { kind: "Admission"; libraryId: string; mode: "current_items"; body: Schema<"FeedImportCreateRequest"> }
  | { kind: "Stop"; feedId: string; body: Schema<"FeedStopRequest"> }
  | { kind: "Import"; libraryId: string; importId: string; action: "cancel"; body: Schema<"FeedImportCancelRequest"> }
  | { kind: "Import"; libraryId: string; importId: string; action: "retry"; body: Schema<"FeedImportRetryRequest"> };
interface Entry {
  readonly key: string;
  readonly subject: string;
  /** The source's or entry's own title. */
  readonly title: string;
  /** The destination's name, or null for the default library, which goes unnamed. */
  readonly library: string | null;
  readonly command: FeedCommand;
  readonly outcome: Outcome;
  readonly body: string;
  readonly shown: (() => boolean) | null;
  unregister: () => void;
  readonly onAccepted: (() => void) | null;
  phase: "Sending" | "Unknown" | "Refused";
  /** Sent without an answer: a check can settle it, and `stop tracking` can forget it. */
  uncertain: boolean;
  /** The server refused a replay of the unanswered command on its merits, not for sign-in, a
   * stale build or load, so `retry` cannot help. */
  replayRefused: boolean;
  /** Bumps per failed replay or check, so the held line speaks again. */
  attempt: number;
  /** What a standing surface shows while `Refused`. */
  refusal: Line | null;
}
const EMPTY: readonly Entry[] = [];

const to = (library: string | null) => library === null ? "" : ` to ${library}`;

/** What a refused command says, before its reason. */
function refusedFact({ command, title, library }: Entry): string {
  switch (command.kind) {
    case "OpmlCreate": return "couldn’t import these subscriptions.";
    case "OpmlChange": return `couldn’t ${command.action} this subscription import.`;
    case "Admission": return command.mode === "follow" ? `couldn’t subscribe to “${title}”.` : `couldn’t add “${title}”${to(library)}.`;
    case "Stop": return command.body.items === "remove" ? `couldn’t remove items from “${title}”.` : `couldn’t unsubscribe from “${title}”.`;
    case "EpisodeSave": return `couldn’t add “${title}”${to(library)}.`;
    case "EntryRemove": return `couldn’t remove “${title}” from all libraries.`;
    case "Import": return command.action === "cancel" ? `couldn’t cancel adding “${title}”.` : `couldn’t retry adding “${title}”.`;
    default: return assertNever(command);
  }
}

/** The change an unanswered command may have made. */
function unsettledThing({ command, title, library }: Entry): string {
  switch (command.kind) {
    case "OpmlCreate": return "these subscription imports";
    case "OpmlChange": return `the ${command.action} of this subscription import`;
    case "Admission": return command.mode === "follow" ? `the subscription to “${title}”` : `the addition of “${title}”`;
    case "Stop": return command.body.items === "remove" ? `the removal of “${title}” items` : `the unsubscribe from “${title}”`;
    case "EpisodeSave": return `the addition of “${title}”${to(library)}`;
    case "EntryRemove": return `the removal of “${title}”`;
    case "Import": return command.action === "cancel" ? `cancelling the addition of “${title}”` : `restarting the addition of “${title}”`;
    default: return assertNever(command);
  }
}

function createOwner(accountId: string, guard: WorkGuard, defect: (input: { error: unknown }) => void) {
  let lifetime: AbortController | null = null;
  const entries = new Map<string, Entry>();
  const listeners = new Set<() => void>();
  let snapshot = EMPTY;
  const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
  const emit = () => { snapshot = [...entries.values()]; for (const listener of listeners) listener(); };
  const retire = (entry: Entry) => { entries.delete(entry.subject); entry.unregister(); emit(); };
  const current = (entry: Entry, scope: AbortController) => lifetime === scope && !scope.signal.aborted && entries.get(entry.subject) === entry;
  /** A standing sender keeps a refusal its `check` can act on: the domain's, or one the server
   * gave no reason for. Sign-in, a stale build and a busy server are the transport's to say, with
   * its verb, since a reread cannot answer them. */
  const refuse = (entry: Entry, error: ApiError) => {
    const fact = refusedFact(entry);
    const reason = feedRefusalReason(error);
    const reviewable = reason !== undefined || transportOf(error) === "Refused";
    if (reviewable && entry.shown?.()) {
      entry.phase = "Refused";
      entry.refusal = { fact, reason };
      emit();
      return;
    }
    retire(entry);
    if (reason === undefined) entry.outcome.fail(error, fact);
    else entry.outcome.say({ fact, reason });
  };
  async function send(entry: Entry): Promise<boolean> {
    const scope = lifetime;
    if (scope === null || scope.signal.aborted || entries.get(entry.subject) !== entry) return false;
    entry.phase = "Sending";
    emit();
    const command = entry.command;
    let readingMembership = false;
    try {
      await requestWithDeadline({ signal: scope.signal, timeoutMs: 30_000, request: async signal => {
        switch (command.kind) {
          case "OpmlCreate": await createOpmlImport(entry.body, signal); break;
          case "OpmlChange": await changeOpmlImport(command.importId, command.action, entry.body, signal); break;
          case "EpisodeSave": {
            const target = { kind: "Media", id: command.mediaId } as const;
            if (entry.uncertain) {
              readingMembership = true;
              const { all_membership: all } = await placements(target, signal);
              readingMembership = false;
              if (!current(entry, scope) || (all.library_id === command.libraryId && all.included)) break;
            }
            await setPlacement(target, command.libraryId, command.body, signal);
            break;
          }
          case "EntryRemove": await removeFeedEntry(command.mediaId, entry.body, signal); break;
          case "Admission": await admitFeed(command.libraryId, command.mode, entry.body, signal); break;
          case "Stop": await stopFeed(command.feedId, entry.body, signal); break;
          case "Import": await changeFeedImport(command.libraryId, command.importId, command.action, entry.body, signal); break;
          default: assertNever(command);
        }
      } });
    } catch (error) {
      if (!current(entry, scope)) return false;
      invalidateReads("Feeds", "Entries");
      if (isRefusal(error) && !entry.uncertain) refuse(entry, error);
      else if (entry.uncertain || outcomeUnknown(error)) {
        if (entry.uncertain) entry.attempt += 1;
        entry.uncertain = true;
        entry.replayRefused ||= !readingMembership && isRefusal(error) && transportOf(error) === "Refused";
        entry.phase = "Unknown";
        handleUnauthenticatedApiError(error);
        if ((!isApiError(error) && !isAbortError(error)) || isSameSystemApiDefect(error)) defect({ error });
        emit();
      } else {
        retire(entry);
        if (!isAbortError(error)) defect({ error });
      }
      return false;
    }
    if (!current(entry, scope)) return false;
    retire(entry);
    publishChange("Feeds", "Entries", "Lectern", "Metadata");
    entry.onAccepted?.();
    return true;
  }
  const commands = {
    /** One absolute save. Name the existing holding as an acknowledgement, and let the
     * feed command lane keep any unanswered write with its original guard. */
    async saveEpisodeInAll(mediaId: string, title: string, outcome: Outcome, signal: AbortSignal,
      isActive: () => boolean, onAccepted?: () => void): Promise<boolean> {
      const subject = `episode-save:${mediaId}`;
      if (entries.has(subject)) return false;
      const { all_membership: all, removal_revision } = await placements({ kind: "Media", id: mediaId }, signal);
      if (!isActive()) return false;
      if (all.included) { onAccepted?.(); return true; }
      return commands.submit({ subject, title, outcome, onAccepted, command: {
        kind: "EpisodeSave", mediaId, libraryId: all.library_id,
        body: { included: true, expected_order_revision: all.order_revision, expected_removal_revision: removal_revision },
      } });
    },
    /** `title` is the subject's own, never a composite; `library` names a non-default destination
     * and is absent for the default one, which goes unnamed. `shown` is true while the sender
     * stands to show a refusal and review it, and the sender calls `release` when it goes. */
    submit(input: { subject: string; title: string; library?: string | null; command: FeedCommand; outcome: Outcome; onAccepted?: () => void; shown?: () => boolean }): Promise<boolean> {
      if (lifetime === null || lifetime.signal.aborted || entries.has(input.subject)) return Promise.resolve(false);
      const key = `feed-command:${accountId}:${crypto.randomUUID()}`;
      const entry: Entry = { key, subject: input.subject, title: input.title, library: input.library ?? null, command: input.command,
        body: JSON.stringify(input.command.body), outcome: input.outcome, shown: input.shown ?? null, onAccepted: input.onAccepted ?? null,
        phase: "Sending", uncertain: false, replayRefused: false, attempt: 0, refusal: null, unregister: () => {} };
      entry.unregister = guard.register({ id: key, scope: { kind: "account" }, subscribe, read: () => ({ changed: false, unconfirmed: entry.phase !== "Refused", stopsBrowserWork: false }) });
      entries.set(input.subject, entry); emit(); return send(entry);
    },
    pending(subject: string) { return entries.get(subject) ?? null; },
    /** Check the outcome of a kept command, replaying the original request when appropriate. */
    async check(key: string) {
      const entry = snapshot.find(value => value.key === key), scope = lifetime;
      if (entry === undefined || entry.phase !== "Unknown" || scope === null) return;
      const command = entry.command;
      if (command.kind !== "Import") { await send(entry); return; }
      entry.phase = "Sending"; emit();
      try {
        const operation = await requestWithDeadline({ signal: scope.signal, timeoutMs: 30_000, request: signal => getFeedImport(command.libraryId, command.importId, signal) });
        if (!current(entry, scope)) return;
        const confirmed = command.action === "cancel"
          ? operation.state === "cancelled" || operation.state === "complete"
          : operation.attempt_version === command.body.expected_attempt_version + 1;
        if (confirmed) { retire(entry); publishChange("Feeds", "Entries"); }
        else { entry.phase = "Unknown"; entry.attempt += 1; emit(); }
      } catch (error) {
        if (!current(entry, scope)) return;
        entry.phase = "Unknown";
        entry.attempt += 1;
        if (!isApiError(error) && !isAbortError(error)) defect({ error });
        emit();
      }
      invalidateReads("Feeds", "Entries");
    },
    /** The sender's surface is gone: a refusal it showed was said there, so it retires. */
    release(subject: string) {
      const entry = entries.get(subject);
      if (entry?.phase === "Refused") retire(entry);
    },
    /** A refused command's `check`, or an unanswered one's `stop tracking`: it forgets the
     * command after the loss prompt, and never undoes it. */
    review(key: string) {
      const entry = snapshot.find(value => value.key === key);
      if (entry === undefined || entry.phase === "Sending" && !entry.uncertain) return;
      if (entry.uncertain && !guard.confirmLoss({ scopes: [], ownerIds: [entry.key] })) return;
      invalidateReads("Feeds", "Entries"); retire(entry);
    },
  };
  return {
    subscribe, snapshot: () => snapshot, commands,
    start() {
      const scope = new AbortController(); lifetime = scope;
      return () => { scope.abort(); if (lifetime !== scope) return; lifetime = null; for (const entry of entries.values()) entry.unregister(); entries.clear(); emit(); };
    },
  };
}

export function useFeedCommands(accountId: string, defect: (input: { error: unknown }) => void) {
  const guard = useWorkGuard();
  const owner = useMemo(() => createOwner(accountId, guard, defect), [accountId, guard, defect]);
  useLayoutEffect(() => owner.start(), [owner]);
  // A fresh command object per published change re-renders the subjects that read `pending`.
  const entries = useSyncExternalStore(owner.subscribe, owner.snapshot, () => EMPTY);
  const resendFeedback = useResendFeedback();
  const commands = { ...owner.commands };
  return { commands, feedback: entries.filter(entry => entry.uncertain).map(entry => {
    return <Hold key={entry.key} id={entry.key} attempt={entry.attempt} modal={entry.outcome.modal}
      {...resendFeedback({ line: { fact: `not sure ${unsettledThing(entry)} saved.`, reason: UNKNOWN_OUTCOME_REASON },
        resend: entry.replayRefused && entry.command.kind !== "Import" ? null : {
          label: entry.command.kind === "Import" ? "check" : "retry", commandKey: `check ${entry.key}`,
          run: () => void commands.check(entry.key), busy: entry.phase === "Sending" },
        secondary: { label: "stop tracking", commandKey: `forget ${entry.key}`, run: () => commands.review(entry.key) } })} />;
  }) };
}
