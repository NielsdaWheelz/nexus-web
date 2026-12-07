/** Work facts merge independently of the note and of each other. */
import type { CardReview, CardRow, Grade, HabitCheck, LocalDate, Register, ResourceRef, Stamp, TodoLifecycle, TodoRow, WorkDesignation, WorkRows, WorkSelection, WorkView } from "./types.ts";
import { WorkConversionError, WorkUnavailableError } from "./types.ts";
import { counter } from "./merge.ts";
import { validateLocalDate } from "./identity.ts";
import { validateCardAnswer, validateTodoLifecycle } from "./validate.ts";

import { cardSchedule } from "./cards.ts";

export type WorkIntent =
  | { kind: "set_work_designation"; ref: string; designation: WorkDesignation; answer?: ResourceRef; imported_created_at?: string; imported_updated_at?: string }
  | { kind: "set_todo"; ref: string; lifecycle: TodoLifecycle | null; due_date?: LocalDate | null; today: LocalDate }
  | { kind: "set_habit_completion"; ref: string; local_date: LocalDate; completed: boolean; today: LocalDate }
  | { kind: "clear_work_day"; ref: string; local_date: LocalDate }
  | { kind: "set_card_answer"; ref: ResourceRef; answer: ResourceRef }
  | { kind: "review_card"; ref: ResourceRef; review_id: string; local_date: LocalDate; at_ms: number; grade: Grade; today: LocalDate }
  | { kind: "restore_card_answer"; ref: ResourceRef; expected: Stamp; answer: ResourceRef }
  | { kind: "restore_card_review"; ref: ResourceRef; review_id: string; expected: Stamp; grade: Grade | null }
  | { kind: "restore_work_designation"; ref: string; expected: Stamp; designation: WorkDesignation }
  | { kind: "restore_todo_lifecycle"; ref: string; expected: Stamp; lifecycle: TodoLifecycle }
  | { kind: "restore_todo_due_date"; ref: string; expected: Stamp; due_date: LocalDate | null }
  | { kind: "restore_habit_completion"; ref: string; expected: Stamp; local_date: LocalDate; completed: boolean };

export const BACKLOG: TodoLifecycle = {state: "backlog", completed_on: null};

export function firstCapture(first: Stamp, second: Stamp): Stamp {
  const a = counter(first.lamport), b = counter(second.lamport);
  return a < b || (a === b && first.replica_id < second.replica_id) ? first : second;
}

export function projectWork(selection: WorkSelection, todo: TodoRow | undefined, checks: HabitCheck[], card: CardRow | undefined, reviews: CardReview[]): WorkView {
  return {
    captured: selection.captured,
    designation: selection.designation.value,
    lifecycle: todo === undefined ? null : todo.lifecycle?.value ?? BACKLOG,
    due_date: todo?.due_date?.value ?? null,
    habit_dates: checks.filter(check => check.checked.value).map(check => check.local_date).sort(),
    card: selection.designation.value.kind === "card" && card ? {answer: card.answer.value, ...cardSchedule(reviews)} : null,
  };
}

function sameStamp(current: Stamp | undefined, expected: Stamp): boolean {
  return current?.lamport === expected.lamport && current.replica_id === expected.replica_id;
}

/** Lower one gesture against the observed state. Subsequent merges use frozen rows. */
export function lowerWork(rows: WorkRows, action: WorkIntent, stamp: Stamp, change: WorkRows): boolean | null {
  const ref = action.ref;
  const selection = rows.work_selections.find(row => row.ref === ref);
  const todo = rows.todos.find(row => row.ref === ref);
  const checks = rows.habit_checks.filter(row => row.ref === ref);
  const card = rows.cards.find(row => row.ref === ref);
  const reviews = rows.card_reviews.filter(row => row.ref === ref);
  const register = <T>(value: T): Register<T> => ({value, stamp});
  const designation = selection?.designation.value;
  if (action.kind === "set_work_designation" || action.kind === "restore_work_designation") {
    const value = action.designation;
    if (action.kind === "restore_work_designation" && !sameStamp(selection?.designation.stamp, action.expected)) return null;
    // A concurrent first grade can land after a conversion. Returning to its
    // original card recovers that history when no todo or habit was completed.
    if (designation !== undefined && designation.kind !== value.kind &&
      (todo?.lifecycle?.value.state === "done" || checks.some(check => check.checked.value) ||
        value.kind !== "card" && reviews.some(review => review.grade.value !== null))) {
      if (action.kind === "restore_work_designation") return null;
      throw new WorkConversionError();
    }
    if (value.kind === designation?.kind && value.enabled === designation.enabled || !selection && !value.enabled) return null;
    const imported_created_at = action.kind === "set_work_designation" ? action.imported_created_at : undefined;
    const imported_updated_at = action.kind === "set_work_designation" ? action.imported_updated_at : undefined;
    if ((imported_created_at === undefined) !== (imported_updated_at === undefined) || selection && imported_created_at !== undefined)
      throw new TypeError("Import times belong to a new work item");
    if (value.kind === "card" && !card) {
      const answer = action.kind === "set_work_designation" ? action.answer : undefined;
      if (answer === undefined) throw new TypeError("New card requires an answer");
      validateCardAnswer(ref, answer);
      change.cards.push({ref, answer: register(answer)});
    }
    change.work_selections.push({ref, captured: selection?.captured ?? stamp, designation: register(value),
      imported_created_at: imported_created_at ?? selection?.imported_created_at ?? null,
      imported_updated_at: imported_updated_at ?? selection?.imported_updated_at ?? null});
    if (value.kind === "habit" && !rows.habits.some(row => row.ref === ref)) change.habits.push({ref});
    if (value.kind === "todo" && !todo) change.todos.push({ref, lifecycle:null, due_date:null});
    return designation !== undefined && (value.kind !== designation.kind || designation.enabled && !value.enabled);
  }
  const current = todo?.lifecycle?.value ?? BACKLOG;
  switch (action.kind) {
    case "set_todo": {
      if (!designation?.enabled || designation.kind !== "todo" || !todo) throw new WorkUnavailableError();
      validateLocalDate(action.today);
      let lifecycle: TodoRow["lifecycle"] = null, due_date: TodoRow["due_date"] = null;
      if (action.lifecycle !== null) {
        validateTodoLifecycle(action.lifecycle);
        if (action.lifecycle.completed_on !== null && action.lifecycle.completed_on > action.today) throw new TypeError("choose today or an earlier date");
        if (action.lifecycle.state !== current.state || action.lifecycle.completed_on !== current.completed_on) lifecycle = register(action.lifecycle);
      }
      if (action.due_date !== undefined) {
        if (action.due_date !== null) validateLocalDate(action.due_date);
        if (action.due_date !== (todo.due_date?.value ?? null)) due_date = register(action.due_date);
      }
      if (lifecycle === null && due_date === null) return null;
      change.todos.push({ref, lifecycle, due_date});
      return lifecycle?.value.state !== current.state && (lifecycle?.value.state === "done" || lifecycle?.value.state === "cancelled");
    }
    case "set_habit_completion": {
      if (!designation?.enabled || designation.kind !== "habit") throw new WorkUnavailableError();
      validateLocalDate(action.local_date); validateLocalDate(action.today);
      if (action.local_date > action.today) throw new TypeError("choose today or an earlier date");
      const before = checks.find(check => check.local_date === action.local_date)?.checked.value;
      if (before === action.completed) return null;
      change.habit_checks.push({ref, local_date: action.local_date, checked: register(action.completed)});
      return false;
    }
    case "clear_work_day": {
      validateLocalDate(action.local_date);
      const completed = current.completed_on === action.local_date;
      const checked = checks.some(check => check.local_date === action.local_date && check.checked.value);
      if (!completed && !checked) return null;
      if (completed) change.todos.push({ref, lifecycle: register(BACKLOG), due_date: null});
      if (checked) change.habit_checks.push({ref, local_date: action.local_date, checked: register(false)});
      return false;
    }
    case "set_card_answer":
    case "restore_card_answer":
      if (action.kind === "restore_card_answer" && !sameStamp(card?.answer.stamp, action.expected)) return null;
      if (designation?.kind !== "card" || !card) {
        if (action.kind === "restore_card_answer") return null;
        throw new WorkUnavailableError();
      }
      validateCardAnswer(ref, action.answer);
      if (action.answer === card.answer.value) return null;
      change.cards.push({ref, answer: register(action.answer)});
      return false;
    case "review_card":
      if (!designation?.enabled || designation.kind !== "card" || !card) throw new WorkUnavailableError();
      validateLocalDate(action.local_date);
      validateLocalDate(action.today);
      if (action.local_date > action.today) throw new TypeError("choose today or an earlier date");
      if (reviews.some(row => row.id === action.review_id)) throw new TypeError("Review id already exists");
      if (action.grade === null) throw new TypeError("A new review requires a grade");
      change.card_reviews.push({ref, id: action.review_id, local_date: action.local_date, at_ms: action.at_ms, grade: register(action.grade)});
      return false;
    case "restore_card_review": {
      const prior = reviews.find(row => row.id === action.review_id);
      if (!prior || !sameStamp(prior.grade.stamp, action.expected) || prior.grade.value === action.grade) return null;
      change.card_reviews.push({...prior, grade: register(action.grade)});
      return false;
    }
    case "restore_todo_lifecycle":
      if (!sameStamp(todo?.lifecycle?.stamp, action.expected)) return null;
      validateTodoLifecycle(action.lifecycle);
      change.todos.push({ref, lifecycle: register(action.lifecycle), due_date: null});
      return current.state !== action.lifecycle.state && (action.lifecycle.state === "done" || action.lifecycle.state === "cancelled");
    case "restore_todo_due_date":
      if (!sameStamp(todo?.due_date?.stamp, action.expected)) return null;
      if (action.due_date !== null) validateLocalDate(action.due_date);
      change.todos.push({ref, lifecycle:null, due_date: register(action.due_date)});
      return false;
    case "restore_habit_completion":
      validateLocalDate(action.local_date);
      if (!sameStamp(checks.find(check => check.local_date === action.local_date)?.checked.stamp, action.expected)) return null;
      change.habit_checks.push({ref, local_date: action.local_date, checked: register(action.completed)});
      return false;
  }
}
