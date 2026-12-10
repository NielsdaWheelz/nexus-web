import type { Line, Weight } from "@/components/feedback/stage";
import type { ApiError } from "@/lib/api/client";
import { truncateText } from "@/lib/display/format";
import { messageActions, type Live, type MessageAction } from "./runTail";
import type { Turn } from "./wire";

export type Stop = "Idle" | "Sending" | "Sent";
type No = { verbs?: never; permit?: never; failedRead?: never };
type Told = { weight: Weight; line: Line } & No;
type Owed<W extends "Held" | "Risk", V> = { weight: W; line: Line; verbs: V; permit?: never; failedRead?: never };
type Reconcile = Owed<"Risk", readonly ["Release", "Discard"]>;
type PendingNotice = Told | Reconcile | Owed<"Held", readonly ["Check"]>
  | { weight: "Held"; line: Line; permit: { id: string; options: readonly { id: string; label: string }[] }; verbs?: never; failedRead?: never }
  | { weight: "Held"; failedRead: ApiError; line?: never; verbs?: never; permit?: never };
type FailedNotice = Told | Reconcile
  | Owed<"Held" | "Risk", readonly ["Retry"] | readonly ["Fresh"] | readonly ["Retry", "Fresh"]>;
type CutNotice = Told | Reconcile | Owed<"Held", readonly ["Retry"]>;

type Shared = {
  text: string;
  actions: readonly MessageAction[];
  antigravity: boolean;
  imprint: string;
  /** The original foot separates notices at this point with its receipts. */
  beforeReceipts: number;
};
export type TurnFace = Shared & (
  | { kind: "Pending"; act: string; spoken: string; running: boolean;
      cancel: "Offered" | "Requested" | "None"; notices: readonly PendingNotice[] }
  | { kind: "Settled"; notices: readonly (Told | Reconcile)[] }
  | { kind: "Cut"; retry: boolean; notices: readonly CutNotice[] }
  | { kind: "Failed"; retry: boolean; notices: readonly FailedNotice[] }
);
export type TurnNotice = TurnFace["notices"][number];

const FAILURE_REASON = {
  cancelled: "the turn was cancelled.",
  incomplete: "the model stopped before finishing.",
  connection_uncertain: "connection lost. agy may have acted. check the recorded actions below.",
  assistant_unavailable: "the model wasn’t available.",
  context_too_large: "this turn exceeds the model’s context limit.",
  invalid_output: "the model’s reply was malformed.",
  operator_defect: "nexus hit a fault.",
} as const;

export function imprintOf(turn: Turn): string {
  const shown = turn.assistant_message.trust_trail?.run.run_selection.display_at_dispatch;
  return shown ? `${shown.model_label} · ${shown.reasoning_label}` : "";
}

type Formats = Readonly<{ day(date: Date): string; time(date: Date): string }>;

export function retryLabel(turn: Turn, order: readonly { run_id: string; created_at: string }[], formats: Formats): string | null {
  if (!turn.retry_of_run_id) return null;
  const original = order.find(key => key.run_id === turn.retry_of_run_id);
  if (!original) return "retry of a deleted question";
  const then = new Date(original.created_at);
  const day = formats.day(then);
  const sameDay = day === formats.day(new Date(turn.user_message.created_at));
  return `retry of ${sameDay ? "" : `${day} `}${formats.time(then)}`;
}

export function turnFace(turn: Turn, live: Live | null, stop: Stop): TurnFace {
  const message = turn.assistant_message;
  const run = message.trust_trail?.run;
  const selection = run?.run_selection;
  const antigravity = selection?.selection.route === "AntigravityPersonal";
  const actions = messageActions(message, live);
  const shared = { text: message.content, actions, antigravity, imprint: imprintOf(turn) };
  const reconcile: readonly Reconcile[] = turn.needs_reconciliation
    ? [{ weight: "Risk", line: { fact: "check what happened before continuing." }, verbs: ["Release", "Discard"] }]
    : [];

  if (message.status === "pending") {
    const execution = live?.execution ?? turn.execution;
    const stopped = stop === "Sent" || turn.execution?.cancel_requested === true || live?.execution?.cancel_requested === true;
    const permission = stopped ? null : execution?.permission;
    const spoken = stopped ? "stopping this turn."
      : permission ? "waiting for approval"
      : execution?.phase === "Suspended" ? "this turn needs a repair."
      : execution?.waiting_for_viewer ? "queued until you return."
      : execution?.phase === "Queued" ? "queued"
      : execution?.phase === "Recovering" ? "recovering this turn."
      : "answering";
    const running = spoken === "answering" ? actions.findLast(action => action.status === "running") : undefined;
    const act = running
      ? [running.activity.verb, running.activity.subject === null ? null : truncateText(running.activity.subject, 80)].filter(Boolean).join(" · ")
      : spoken === "answering" ? execution?.native_activity ?? spoken : spoken;
    const notices: PendingNotice[] = [];
    if (live?.link.kind === "Failed") notices.push({ weight: "Held", failedRead: live.link.error });
    if (live?.link.kind === "Lost") notices.push({ weight: "Held", line: { fact: "live updates stopped." }, verbs: ["Check"] });
    const beforeReceipts = notices.length;
    if (permission) notices.push({ weight: "Held", line: { fact: permission.action, reason: permission.target ?? undefined },
      permit: { id: permission.id, options: permission.options } });
    return { ...shared, kind: "Pending", text: live?.text || message.content, act, spoken, notices: [...notices, ...reconcile], beforeReceipts,
      running: execution?.phase === "Running" && !stopped,
      cancel: !turn.can_cancel ? "None" : stopped || stop === "Sending" ? "Requested" : "Offered" };
  }

  if (message.status === "complete") {
    const warning: readonly Told[] = run?.publication_warning
      ? [{ weight: "Plain", line: { fact: "couldn’t attach citations.", reason: "the answer is complete." } }]
      : [];
    return { ...shared, kind: "Settled", notices: [...warning, ...reconcile], beforeReceipts: warning.length };
  }

  const retry = turn.can_retry;
  const line = {
    fact: message.content.trim() ? "this answer is incomplete." : message.status === "cancelled" ? "cancelled." : "couldn’t answer.",
    reason: [run?.failure ? FAILURE_REASON[run.failure.code] : null, run?.support_id ? `support id ${run.support_id}.` : null]
      .filter(Boolean).join(" ") || undefined,
  };
  const failure: CutNotice = retry ? { weight: "Held", line, verbs: ["Retry"] } : { weight: "Plain", line };
  if (message.status === "cancelled")
    return { ...shared, kind: "Cut", retry, notices: [failure, ...reconcile], beforeReceipts: 1 };

  const fresh = antigravity && !turn.needs_reconciliation;
  const notice: FailedNotice = fresh ? { weight: "Held", line, verbs: retry ? ["Retry", "Fresh"] : ["Fresh"] } : failure;
  return { ...shared, kind: "Failed", retry, notices: [notice, ...reconcile], beforeReceipts: 1 };
}
