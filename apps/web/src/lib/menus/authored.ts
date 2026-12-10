import type { LocalDate, ResourceProjection, WorkDesignation, WorkIndexItem } from "@nexus/authored/types";
import type { ActionId } from "@/lib/actions/command";
import { ACCOUNT_DAY_UNAVAILABLE } from "@/lib/notes/accountDay";
import type { OutlineHistory } from "@/lib/notes/structure";
import type { TodoChoice } from "@/lib/notes/work";
import { parseResourceRef } from "@/lib/resourceGraph/resourceRef";
import { highlightSourceHref, localResourceHref, routeFor } from "@/lib/resources/localResource";
import type { WorkspacePaneEntry } from "@/lib/workspace/targetActivation";
import { VERBS, type VerbId } from "./catalog";
import type { HereChoice } from "./subject";
import type { AddRow, BlockRow, Device } from "./verbs";

export type AuthoredResource = ResourceProjection & { readonly kind: "note" | "page" | "highlight"; readonly authored_by_viewer: true; readonly visible: true };
export type AuthoredEditorBinding = Readonly<{ kind: "EditPageTitle" | "EditHighlightAnnotation"; open: HereChoice["run"] }>;
export type AuthoredThing = Readonly<{
  kind: "Authored";
  record: AuthoredResource | WorkIndexItem;
  pending: boolean;
  today: LocalDate | null;
  history: OutlineHistory | null;
  editor?: AuthoredEditorBinding;
  onCommitted?: (revision: string) => void;
}>;

type AuthoredEditor = Extract<WorkspacePaneEntry, { kind:
  "EditPageTitle" | "EditNoteBody" | "EditHighlight" | "EditHighlightAnnotation" | "EditHighlightBounds" }>;
type RemoveAction = "DeletePage" | "DeleteNote" | "DeleteHighlight";
type AuthoredAct =
  | { readonly act: "Edit"; readonly href: string; readonly entry: AuthoredEditor }
  | (Pick<AuthoredThing, "onCommitted"> & (
      | { readonly act: "Remove"; readonly id: RemoveAction; readonly done: string }
      | { readonly act: "Designate"; readonly id: ActionId; readonly designation: WorkDesignation; readonly history: OutlineHistory | null; readonly done: string }
    ))
  | { readonly act: "Todo"; readonly value: TodoChoice; readonly today: LocalDate; readonly history: OutlineHistory | null }
  | { readonly act: "History"; readonly history: OutlineHistory; readonly date: LocalDate };

export type AuthoredChoice = Readonly<{ kind: "Authored"; ref: string; title: string }> & AuthoredAct;
export const authoredPending = "an earlier change isn’t saved yet.";
export const workConversion = "use a new note to change work type while completion history exists.";
const tracking = {
  todo: ["StopTracking", "StopTask", "ResumeTracking", "ResumeTask"],
  habit: ["StopTracking", "StopDaily", "ResumeTracking", "RepeatDaily"],
  card: ["StopReviewing", "StopCard", "ResumeReviewing", "ResumeCard"],
} as const;
const deleteWork = { todo: "DeleteTodo", habit: "DeleteHabit", card: "DeleteCard" } as const;
type RemovalVerb = RemoveAction | typeof deleteWork[keyof typeof deleteWork];
type DesignationVerb = typeof tracking[keyof typeof tracking][0 | 2] | "MakeTodo" | "MakeHabit";

export function authoredChoices(thing: AuthoredThing, title: string, device: Device, add: AddRow, block: BlockRow) {
  const { record, pending, today, history, onCommitted } = thing;
  const { ref } = record;
  const parsed = parseResourceRef(ref);
  if (parsed === null) return;
  const { id } = parsed;
  const offer = (verb: VerbId, act: AuthoredAct, reason?: string) => add(verb, { kind: "Authored", ref, title, ...act }, reason);
  const blocked = (id: ActionId, reason?: string) => device.busy.has(id) ? "in progress." : pending ? authoredPending : reason;
  const href = "kind" in record ? localResourceHref(record) : routeFor(ref);
  const edit = (verb: VerbId, entry: AuthoredEditor, destination = href) => {
    if (thing.editor?.kind === entry.kind) add(verb, { kind: "Here", run: thing.editor.open });
    else if (destination !== null) offer(verb, { act: "Edit", href: destination, entry });
  };
  const remove = (id: RemoveAction, verb: RemovalVerb = id) => offer(verb, { act: "Remove", id, done: VERBS[verb].done, onCommitted }, blocked(id));
  if ("kind" in record && record.kind === "highlight") {
    const source = highlightSourceHref(record);
    edit(record.body_pm_json === null ? "Annotate" : "EditAnnotation", { kind: "EditHighlightAnnotation", highlightId: id });
    if (source?.startsWith("/media/")) {
      edit("ChangeColour", { kind: "EditHighlight", highlightId: id }, source);
      edit("AdjustSelection", { kind: "EditHighlightBounds", highlightId: id }, source);
    }
    remove("DeleteHighlight");
    return;
  }
  add("Chat", { kind: "Resource", ref, title, act: "Chat" }, device.admissionReason);
  add("Share", { kind: "Resource", ref, title, act: "Share" }, device.admissionReason);
  if ("kind" in record && record.kind === "page") {
    edit("EditTitle", { kind: "EditPageTitle", pageId: id });
    remove("DeletePage");
    return;
  }
  edit("EditNote", { kind: "EditNoteBody", noteBlockId: id });
  const work = record.work;
  const designation = work?.designation;
  const recorded = work !== null && (work.lifecycle?.state === "done" || work.habit_dates.length > 0 || work.card?.first_on != null);
  const designate = (verb: DesignationVerb, id: ActionId, designation: WorkDesignation, reason?: string) =>
    offer(verb, { act: "Designate", id, history, designation, done: VERBS[verb].done, onCommitted }, blocked(id, reason));
  if (designation) {
    const [stop, stopId, resume, resumeId] = tracking[designation.kind];
    designate(designation.enabled ? stop : resume, designation.enabled ? stopId : resumeId, { ...designation, enabled: !designation.enabled });
  }
  if (designation?.kind !== "todo") designate("MakeTodo", "MakeTask", { kind: "todo", enabled: true }, recorded ? workConversion : undefined);
  if (designation?.kind !== "habit") designate("MakeHabit", "RepeatDaily", { kind: "habit", enabled: true }, recorded ? workConversion : undefined);
  if (work?.designation.kind === "todo" && work.designation.enabled) {
    const reason = device.busy.has("TodoStatus") || device.busy.has("TodoDueDate") ? "in progress."
      : pending ? authoredPending : undefined;
    if (today === null) {
      block("Status", reason ?? ACCOUNT_DAY_UNAVAILABLE);
      block("DueDate", reason ?? ACCOUNT_DAY_UNAVAILABLE);
    } else {
      offer("Status", { act: "Todo", history, today, value: { kind: "Status", lifecycle: work.lifecycle ?? { state: "backlog", completed_on: null } } }, reason);
      offer("DueDate", { act: "Todo", history, today, value: { kind: "DueDate", date: work.due_date } }, reason);
    }
  }
  if (history && work && (designation?.kind === "habit" || work.habit_dates.length > 0)) {
    const date = today ?? work.habit_dates.at(-1);
    if (date) offer("HabitHistory", { act: "History", history, date });
    else block("HabitHistory", ACCOUNT_DAY_UNAVAILABLE);
  }
  remove("DeleteNote", designation ? deleteWork[designation.kind] : "DeleteNote");
}
