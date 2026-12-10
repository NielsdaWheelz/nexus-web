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
};
export type TurnFace = Shared & (
  | { kind: "Pending"; act: string | null; spoken: string; ruling: 1 | 3 | null;
      cancel: "Offered" | "Requested" | "None"; notices: readonly PendingNotice[] }
  | { kind: "Settled"; notices: readonly (Told | Reconcile)[] }
  | { kind: "Cut"; retry: boolean; notices: readonly CutNotice[] }
  | { kind: "Failed"; retry: boolean; notices: readonly FailedNotice[] }
);
export type TurnNotice = TurnFace["notices"][number];

const FAILURE_REASON = {
  cancelled: "the turn was cancelled.",
  incomplete: "the model stopped before finishing.",
  connection_uncertain: "the connection dropped and the librarian may have acted: check the recorded actions below.",
  assistant_unavailable: "the model wasn’t available.",
  context_too_large: "this turn exceeds the model’s context limit.",
  invalid_output: "the model’s reply was malformed.",
  operator_defect: "nexus hit a fault.",
} as const;

export function liveText(streamed: string): string {
  return streamed.replace(/\[(?:[1-9]\d*)?$/, "");
}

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

export function turnFace(turn: Turn, live: Live | null, stop: Stop, retried: boolean): TurnFace {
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
    const notices: PendingNotice[] = [];
    if (permission) {
      notices.push({ weight: "Held", line: { fact: permission.action, reason: permission.target ?? undefined },
        permit: { id: permission.id, options: permission.options } });
    } else if (execution?.phase === "Suspended") {
      notices.push({ weight: "Held", line: { fact: "this turn needs a repair." } });
    } else if (execution?.waiting_for_viewer) {
      notices.push({ weight: "Held", line: { fact: "held until you return." } });
    } else if (execution?.phase === "Recovering") {
      notices.push({ weight: "Held", line: { fact: "picking this turn back up." } });
    }
    if (live?.link.kind === "Failed") notices.push({ weight: "Held", failedRead: live.link.error });
    if (live?.link.kind === "Lost") notices.push({ weight: "Held", line: { fact: "live updates stopped." }, verbs: ["Check"] });
    notices.push(...reconcile);
    const text = live?.text || message.content;
    const running = notices.length === 0 ? actions.findLast(action => action.status === "running") : undefined;
    const act = notices.length ? null : running
      ? [running.activity.verb, running.activity.subject === null ? null : truncateText(running.activity.subject, 80)].filter(Boolean).join(" · ")
      : execution?.native_activity ?? null;
    const spoken = stopped ? "cancel requested." : execution?.phase === "Queued" ? "waiting to answer." : "answering.";
    return { ...shared, kind: "Pending", text, act, spoken, notices,
      ruling: notices.length ? null : liveText(text).trim() ? 1 : 3,
      cancel: !turn.can_cancel ? "None" : stopped || stop === "Sending" ? "Requested" : "Offered" };
  }

  if (message.status === "complete") {
    const warning: readonly Told[] = run?.publication_warning
      ? [{ weight: "Plain", line: { fact: "couldn’t attach citations.", reason: "the answer is complete." } }]
      : [];
    return { ...shared, kind: "Settled", notices: [...warning, ...reconcile] };
  }

  const retry = turn.can_retry;
  const canRetryHere = retry && !retried;
  const uncertain = run?.failure?.code === "connection_uncertain";
  const line = {
    fact: uncertain || message.content.trim() ? "this answer is incomplete." : message.status === "cancelled" ? "cancelled." : "couldn’t answer.",
    reason: [run?.failure ? FAILURE_REASON[run.failure.code] : null, !uncertain && run?.support_id ? `support id ${run.support_id}.` : null]
      .filter(Boolean).join(" ") || undefined,
  };
  if (message.status === "cancelled") {
    // The old cut caption stands until the time's menu takes over retry.
    const failure: CutNotice = retry ? { weight: "Held", line, verbs: ["Retry"] } : { weight: "Plain", line };
    return { ...shared, kind: "Cut", retry, notices: [failure, ...reconcile] };
  }

  const fresh = antigravity && !turn.needs_reconciliation;
  const verbs: FailedNotice["verbs"] = canRetryHere ? fresh ? ["Retry", "Fresh"] : ["Retry"]
    : fresh ? ["Fresh"] : undefined;
  const weight = uncertain ? "Risk" : "Held";
  const notice: FailedNotice = verbs ? { weight, line, verbs } : { weight: uncertain ? "Risk" : "Plain", line };
  return { ...shared, kind: "Failed", retry, notices: [notice, ...reconcile] };
}
