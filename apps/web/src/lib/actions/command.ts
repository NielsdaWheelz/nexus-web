import type { Line } from "@/components/feedback/stage";
import { outcomeUnknown, type ApiError } from "@/lib/api/client";
import { admissionReason as currentAdmissionReason } from "@/lib/api/failure";

/** Command identities also index busy state across glyphs, menus and retained writes. */
export type ActionId =
  | "MakeTask" | "TodoStatus" | "TodoDueDate" | "StopTask" | "ResumeTask" | "RepeatDaily" | "StopDaily" | "StopCard" | "ResumeCard" | "HabitHistory"
  | "Dismiss" | "OpenSource" | "OpenFeed" | "Metadata" | "Playback" | "PlayNext" | "AddToQueue" | "Consumption" | "MarkCollectionFinished" | "MarkCollectionUnread"
  | "ResetProgress" | "Transcript" | "TranscribePodcastEpisodes" | "Download" | "AddEpisodeToAll" | "RemoveFeedEntry" | "LibraryPlacement"
  | "LecternMembership" | "AddUnfinishedToLectern" | "FeedLibraries" | "SubscribeFeed" | "UnsubscribeFeed" | "Chat" | "Share"
  | "EditHighlight" | "EditHighlightAnnotation" | "EditHighlightBounds" | "EditPageTitle" | "EditNoteBody" | "RetryTurn" | "DeleteTurn"
  | "DownloadOriginal" | "RetrySource" | "RepairSource" | "RepairSearch" | "RefreshSource" | "RetryUpload" | "RetryMetadata"
  | "LeaveLibrary" | "LibrarySettings" | "PodcastSettings" | "RefreshFeed" | "RemoveFeedItems" | "RemoveUpload" | "RemoveMedia"
  | "DeleteLibrary" | "DeleteHighlight" | "DeletePage" | "DeleteNote";

export const BLOCKED_COPY = {
  TemporarilyUnavailable: "unavailable right now.",
  RequiresOnline: "needs a connection.",
  Busy: "in progress.",
} as const;

export function admissionReason(): string {
  return currentAdmissionReason() ?? BLOCKED_COPY.RequiresOnline;
}

/** One chosen verb. The account owner tracks its execution and reports failure. */
export interface ActionCommand {
  readonly ref: string;
  readonly id: ActionId;
  /** Lowercase product prose for feedback; interpolated user text keeps its case. */
  readonly feedbackLabel: string;
  /** Opening an overlay, navigating or handing a pane an entry is untracked. */
  readonly tracked: boolean;
  /** A raw, repeatable remote write whose outcome this execution owner retains. */
  readonly rawWrite?: true;
  /** Only an accepted raw write calls this, before later reads or navigation. Void proves nothing. */
  readonly execute: (acknowledged: () => void) => unknown;
  /** Passively refresh the admitting reader after each admitted attempt settles. */
  readonly revalidate?: () => void;
}

/** A modeled local refusal, in its owner's words; the runtime says it where the verb was invoked. */
export class ResourceActionFailure extends Error {
  constructor(readonly line: Line) { super(line.fact); }
}

/** The native command left without a receipt; only its surviving account owner holds it. */
export class ResourceActionUnknown extends Error {
  constructor(readonly line: Line) { super(line.fact); }
}

/** What a failed verb tells. `Domain` is the verb's own line, translated from a domain code ahead
 * of the transport; `Transport` leaves the reason and verb to the transport; `Unknown` is a write
 * that may have gone through, held until the verb runs again. `retry` resends the same verb. */
export type ActionOutcome =
  | { readonly kind: "Domain"; readonly line: Line; readonly retry: boolean }
  | { readonly kind: "Transport"; readonly fact: string; readonly retry: boolean }
  | { readonly kind: "Unknown"; readonly line: Line };

export function actionOutcome(id: ActionId, feedbackLabel: string, error: ApiError, rawWrite: boolean): ActionOutcome {
  const named = `“${feedbackLabel.replace(/…$/, "")}”`;
  const fact = `couldn’t complete ${named}.`;
  const domain = (line: Line, retry = false): ActionOutcome => ({ kind: "Domain", line, retry });
  if (id === "LecternMembership" && error.code === "E_RESOURCE_CONFLICT")
    return domain({ fact: "couldn’t change the lectern." });
  if ((id === "RetrySource" || id === "RepairSource" || id === "RepairSearch") && error.code === "E_RESOURCE_CONFLICT")
    return domain({ fact });
  if (rawWrite && outcomeUnknown(error)) return { kind: "Unknown", line: { fact: `not sure ${named} worked.` } };
  switch (error.code) {
    case "E_FORBIDDEN":
    case "E_OWNER_REQUIRED": return domain({ fact, reason: "you don’t have permission." });
    case "E_NOT_FOUND":
    case "E_MEDIA_NOT_FOUND": return domain({ fact, reason: "this item is gone." });
    case "E_LIMIT": return domain({ fact, reason: "the destination is full." });
  }
  return { kind: "Transport", fact, retry: id === "Playback" };
}
