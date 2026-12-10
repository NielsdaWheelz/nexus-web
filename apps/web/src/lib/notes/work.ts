"use client";

/** Work surfaces borrow the same visit history as their writing. No separate writer. */
import {createContext, useLayoutEffect, useContext, useState, type KeyboardEvent} from "react";
import type {Intent} from "@nexus/authored/commands";
import type {LocalDate, ResourceProjection, TodoLifecycle, TodoState, WorkView} from "@nexus/authored/types";
import {CommandTooLargeError, WorkConversionError, WorkUnavailableError} from "@nexus/authored/types";
import {useOutcome} from "@/components/feedback/Feedback";
import {useActionRuntime} from "@/lib/actions/ResourceActionsProvider";
import {useRenderEnvironment} from "@/lib/renderEnvironment/provider";
import {pluralize} from "@/lib/text/pluralize";
import {findPaneLandmarkFocusTarget} from "@/lib/workspace/paneDom";
import {ACCOUNT_DAY_UNAVAILABLE} from "./accountDay";
import {calendarDateAtUtcNoon, daysBetween, formatDay} from "@/lib/localDate";
import {useAuthoredQuery, useWritingRuntime} from "./hooks";
import {LocalCommitError, type LocalCommit} from "./runtime";
import {OutlineHistory, type WorkReplay} from "./structure";
import {OutlineHistoryAllowance} from "./outlineHistoryAllowance";
import {useWorkHistoryKeys, workHistoryKey} from "./useWorkHistoryKeys";

export type WorkIntent = Extract<Intent, {kind:"set_work_designation"|"set_todo"|"restore_todo_lifecycle"|"set_habit_completion"|"set_card_answer"|"review_card"}>;
type TodoStatus = Readonly<{kind: "Status"; lifecycle: TodoLifecycle}>;
type TodoDueDate = Readonly<{kind: "DueDate"; date: LocalDate | null}>;
export type TodoChoice = TodoStatus | TodoDueDate;
export type TodoChooser = Readonly<{today: LocalDate}> & (
  | (TodoStatus & {readonly choose: (choice: TodoStatus) => void})
  | (TodoDueDate & {readonly choose: (choice: TodoDueDate) => void})
);

export const WorkHistoryContext = createContext<OutlineHistory | null>(null);
export const WorkOverlayContext = createContext<string | null>(null);

export function cardsDueLabel(total: number): string {
  return `${pluralize(total, "card")} due`;
}

export type WorkSign = {kind: "todo"; state: TodoState} | {kind: "habit"; kept: boolean | null};
export type WorkWhen = {text: string; tone: "plain" | "today" | "late"};

export function workSign(work: WorkView | null, day: LocalDate | null): WorkSign | null {
  switch (work?.designation.kind) {
    case "todo": return {kind: "todo", state: work.lifecycle?.state ?? "backlog"};
    case "habit": return {kind: "habit", kept: day === null ? null : work.habit_dates.includes(day)};
    default: return null;
  }
}

const shortWeekday = new Intl.DateTimeFormat("en", {weekday: "short", timeZone: "UTC"});
const shortMonth = new Intl.DateTimeFormat("en", {month: "short", timeZone: "UTC"});

export function workWhen(work: WorkView, today: LocalDate | null): WorkWhen | null {
  const due = work.due_date;
  if (work.designation.kind !== "todo" || due === null || work.lifecycle?.state === "done" || work.lifecycle?.state === "cancelled") return null;
  const date = calendarDateAtUtcNoon(due);
  if (today !== null) {
    const days = daysBetween(today, due);
    if (days < 0) return {text: `${-days}d late`, tone: "late"};
    if (days === 0) return {text: "today", tone: "today"};
    if (days === 1) return {text: "tomorrow", tone: "plain"};
    if (days <= 6) return {text: shortWeekday.format(date).toLowerCase(), tone: "plain"};
  }
  const year = date.getUTCFullYear();
  const yearSuffix = today !== null && year === calendarDateAtUtcNoon(today).getUTCFullYear() ? "" : ` ${year}`;
  return {text: `${date.getUTCDate()} ${shortMonth.format(date).toLowerCase()}${yearSuffix}`, tone: "plain"};
}

export function workChecked(sign: WorkSign): boolean | "mixed" {
  return sign.kind === "todo" ? sign.state === "done" : sign.kept ?? "mixed";
}

export function workSignLabel(sign: WorkSign, label: string, due: LocalDate | null, day: LocalDate | null, today: LocalDate | null, enabled: boolean): string {
  if (sign.kind === "todo") {
    const facts = `${label}, ${sign.state.replaceAll("_", " ")}${due === null ? "" : `, due ${formatDay(due, today).replace(",", "").toLowerCase()}`}`;
    if (!enabled) return facts;
    if (today === null) return `${ACCOUNT_DAY_UNAVAILABLE} ${facts}`;
    return `${sign.state === "done" || sign.state === "cancelled" ? "reopen" : "complete today"}: ${facts}`;
  }
  if (today === null || day === null) return `${ACCOUNT_DAY_UNAVAILABLE} ${label}`;
  const when = day === today ? "today" : formatDay(day, today).toLowerCase();
  if (!enabled || day > today) return `${label}, ${when}, ${sign.kept ? "kept" : "not kept"}`;
  return `${sign.kept ? `clear check for ${when}` : `mark done ${when}`}: ${label}`;
}

export function useLocalWorkHistory(suppliedAllowance?: OutlineHistoryAllowance): {history: OutlineHistory | null; error: unknown | null} {
  const runtime = useWritingRuntime(), {say} = useOutcome();
  const [ownAllowance] = useState(() => new OutlineHistoryAllowance());
  const allowance = suppliedAllowance ?? ownAllowance;
  const [history, setHistory] = useState<OutlineHistory | null>(null);
  const [error, setError] = useState<unknown | null>(null);
  const [, changed] = useState(0);
  useLayoutEffect(() => {
    if (runtime === null) return;
    const owner = new OutlineHistory(runtime, error => {
      if (error instanceof WorkConversionError) say({fact:"use a new note to change work type while completion history exists."});
      else if (error instanceof WorkUnavailableError) say({fact:error.message});
      else if (!(error instanceof LocalCommitError || error instanceof CommandTooLargeError)) setError(error);
    }, allowance, () => changed(value => value + 1));
    setHistory(owner);
    return () => {owner.close(); setHistory(current => current === owner ? null : current);};
  }, [runtime, allowance, say]);
  return {history,error};
}

export function useCardNotice(): (undo: () => boolean) => void {
  const {say} = useOutcome();
  return undo => {
    say({fact: "card added."}, [{label: "undo", commandKey: "UndoCardCapture", run: () => {
      if (!undo()) say({fact: "this undo is no longer available."});
    }}], "card-added");
  };
}

export function useWorkHistory(suppliedAllowance?: OutlineHistoryAllowance) {
  const owner = useLocalWorkHistory(suppliedAllowance);
  useWorkHistoryKeys(owner.history);
  return owner;
}

/** Runs one work command; resolves with its local commit once it is durable on this device. */
export async function workCommand(history: OutlineHistory, intent: WorkIntent | readonly WorkIntent[], onReplay?: WorkReplay): Promise<LocalCommit> {
  try {return await history.work(intent, null, onReplay).result;}
  catch (error) {if (error instanceof LocalCommitError) return await error.completion; throw error;}
}

/** Runs one work command for its owner: resolves with the durable commit, or null once a refusal has been said.
 * Anything else is a defect and rejects; the owner throws it from its own render. */
export async function tryWorkCommand(history: OutlineHistory, intent: WorkIntent, say: ReturnType<typeof useOutcome>["say"], onReplay?: WorkReplay): Promise<LocalCommit | null> {
  try {return await workCommand(history, intent, onReplay);}
  catch (error) {
    if (!(error instanceof WorkConversionError || error instanceof WorkUnavailableError)) throw error;
    say({fact: error.message});
    return null;
  }
}

export interface WorkCheck {
  sign: WorkSign;
  label: string;
  /** The account day is unknown: a press does nothing. */
  disabled: boolean;
  busy: boolean;
  /** What a press sends now; null when a press does nothing (the day unknown, or a press in flight). */
  intent: WorkIntent | null;
  /** Completes or reopens. Resolves with the local commit once that change is durable on this device, null
   * when it was refused or not attempted; a defect is thrown at the caller's next render. */
  toggle(): Promise<LocalCommit | null>;
  /** A checkbox ignores Enter; the work-history keys run from the sign. */
  onKeyDown(event: KeyboardEvent): void;
}

/** The one owner of what a press on a todo or habit sign does. */
export function useWorkCheck({ref, work, label}: {ref: string; work: ResourceProjection["work"]; label: string}, today: string | null, history: OutlineHistory, date: string | null = today): WorkCheck | null {
  type Press = {key: string; sign: WorkSign; expected: string | null};
  const key = JSON.stringify([ref, today, date]);
  const [last, setLast] = useState<Press | null>(null);
  const press = last?.key === key ? last : null;
  const point = useAuthoredQuery(press === null ? null : {kind:"work_row", ref, local_date:date});
  const answer = point.data?.work_index;
  const pending = press !== null && (press.expected === null || point.data === null ||
    BigInt(point.data.store_revision) < BigInt(press.expected));
  if (!pending && answer?.kind === "row") work = answer.item?.work ?? null;
  const [defect, setDefect] = useState<{error: unknown} | null>(null);
  const {say} = useOutcome();
  const {platform} = useRenderEnvironment();
  if (defect) throw defect.error;
  if (point.error) throw point.error;
  const saved = workSign(work, date);
  if (work === null || saved === null) return null;
  const sign = pending ? press.sign : saved;
  const enabled = work.designation.enabled;
  const disabled = !enabled || today === null || saved.kind === "habit" && (date === null || date > today);
  const next: WorkSign = saved.kind === "todo"
    ? {kind: "todo", state: saved.state === "done" || saved.state === "cancelled" ? "next_up" : "done"}
    : {kind: "habit", kept: !saved.kept};
  const intent: WorkIntent | null = pending || disabled || today === null ? null
    : next.kind === "todo" ? {kind: "set_todo", ref, lifecycle: {state: next.state, completed_on: next.state === "done" ? today : null}, today}
    : date !== null ? {kind: "set_habit_completion", ref, local_date: date, completed: next.kept === true, today} : null;
  return {
    sign, disabled, busy: pending, intent,
    label: workSignLabel(sign, label, work.due_date, date, today, enabled),
    toggle: async () => {
      if (intent === null) return null;
      const started = {key, sign:next, expected:null};
      setLast(started);
      try {
        const commit = await tryWorkCommand(history, intent, say);
        setLast(previous => previous !== started ? previous : commit === null ? press : {...started, expected:commit.store_revision});
        return commit;
      } catch (error) {
        setDefect({error});
        return null;
      }
    },
    onKeyDown: event => {
      if (event.key === "Enter") event.preventDefault();
      workHistoryKey(history, event.nativeEvent, platform);
    },
  };
}

export function useOpenHabitHistory(): (ref: string, local_date: string, history: OutlineHistory) => void {
  const {ctx} = useActionRuntime();
  return (ref, local_date, history) => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const year = opener?.matches('[data-date]') ? opener.closest('[role="group"]') : null;
    const row = opener?.closest('[data-collection-row-id]');
    const paneId = opener?.closest<HTMLElement>('[data-pane-id]')?.dataset.paneId ?? null;
    ctx.overlays.open({kind:"HabitHistory",ref,local_date,history}, {
      anchor: () => opener?.isConnected && !opener.matches(':disabled') ? opener : null,
      returnFocusFallback: () => year?.isConnected ? year.querySelector<HTMLElement>('button[tabindex="0"]:not(:disabled)')
        ?? row?.querySelector<HTMLElement>('[data-habit-history]:not(:disabled)') ?? findPaneLandmarkFocusTarget(paneId) : findPaneLandmarkFocusTarget(paneId),
    });
  };
}

export function useInvokingWorkHistory(): OutlineHistory | null {return useContext(WorkHistoryContext);}
