import type { LocalDate, ResourceProjection, WorkDesignation, WorkIndexItem } from "@nexus/authored/types";
import type { ActionId } from "@/lib/actions/command";
import { ACCOUNT_DAY_UNAVAILABLE } from "@/lib/notes/accountDay";
import type { WritingRuntime } from "@/lib/notes/runtime";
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
export const todoAction = { Status: "TodoStatus", DueDate: "TodoDueDate" } as const;
export function authoredWritePending({ error, error_refs }: ReturnType<WritingRuntime["snapshot"]>, ref: string): boolean {
  return error !== null && error_refs.includes(ref);
}

const workActions = {
  todo: { stop: ["StopTracking", "StopTask"], resume: ["ResumeTracking", "ResumeTask"], remove: "DeleteTodo" },
  habit: { stop: ["StopTracking", "StopDaily"], resume: ["ResumeTracking", "RepeatDaily"], remove: "DeleteHabit" },
  card: { stop: ["StopReviewing", "StopCard"], resume: ["ResumeReviewing", "ResumeCard"], remove: "DeleteCard" },
} as const;
const createWork = [["todo", "MakeTodo", "MakeTask"], ["habit", "MakeHabit", "RepeatDaily"]] as const;
type WorkActions = typeof workActions[keyof typeof workActions];
type DesignationVerb = WorkActions["stop" | "resume"][0] | typeof createWork[number][1];

export function authoredChoices(thing: AuthoredThing, title: string, device: Device, add: AddRow, block: BlockRow) {
  const { record, pending, today, history, onCommitted } = thing;
  const { ref, work } = record;
  const id = parseResourceRef(ref)?.id;
  if (id === undefined) return;
  const offer = (verb: VerbId, act: AuthoredAct, reason?: string) => add(verb, { kind: "Authored", ref, title, ...act }, reason);
  const blocked = (id: ActionId, reason?: string) => device.busy.has(id) ? "in progress." : pending ? authoredPending : reason;
  const resource = "kind" in record ? record : null;
  const href = resource ? localResourceHref(resource) : routeFor(ref);
  const edit = (verb: VerbId, entry: AuthoredEditor, destination = href) => {
    if (thing.editor?.kind === entry.kind) add(verb, { kind: "Here", run: thing.editor.open });
    else if (destination !== null) offer(verb, { act: "Edit", href: destination, entry });
  };
  const remove = (id: RemoveAction, verb: RemoveAction | WorkActions["remove"] = id) =>
    offer(verb, { act: "Remove", id, done: VERBS[verb].done, onCommitted }, blocked(id));
  if (resource?.kind === "highlight") {
    const source = highlightSourceHref(resource);
    edit(resource.body_pm_json === null ? "Annotate" : "EditAnnotation", { kind: "EditHighlightAnnotation", highlightId: id });
    if (source?.startsWith("/media/")) {
      edit("ChangeColour", { kind: "EditHighlight", highlightId: id }, source);
      edit("AdjustSelection", { kind: "EditHighlightBounds", highlightId: id }, source);
    }
    remove("DeleteHighlight");
    return;
  }
  add("Chat", { kind: "Resource", ref, title, act: "Chat" }, device.admissionReason);
  add("Share", { kind: "Resource", ref, title, act: "Share" }, device.admissionReason);
  if (resource?.kind === "page") {
    edit("EditTitle", { kind: "EditPageTitle", pageId: id });
    remove("DeletePage");
    return;
  }
  edit("EditNote", { kind: "EditNoteBody", noteBlockId: id });
  const designation = work?.designation;
  const lastHabit = work?.habit_dates.at(-1);
  const conversion = work?.lifecycle?.state === "done" || lastHabit !== undefined || work?.card?.first_on != null ? workConversion : undefined;
  const designate = (verb: DesignationVerb, id: ActionId, designation: WorkDesignation, reason?: string) =>
    offer(verb, { act: "Designate", id, history, designation, done: VERBS[verb].done, onCommitted }, blocked(id, reason));
  if (designation) {
    const { stop, resume, remove: removal } = workActions[designation.kind];
    const [verb, id] = designation.enabled ? stop : resume;
    designate(verb, id, { ...designation, enabled: !designation.enabled });
    remove("DeleteNote", removal);
  } else remove("DeleteNote");
  for (const [kind, verb, id] of createWork)
    if (designation?.kind !== kind) designate(verb, id, { kind, enabled: true }, conversion);
  if (work?.designation.kind === "todo" && work.designation.enabled) {
    const reason = device.busy.has(todoAction.DueDate) ? "in progress." : blocked(todoAction.Status);
    for (const value of [
      { kind: "Status", lifecycle: work.lifecycle ?? { state: "backlog", completed_on: null } },
      { kind: "DueDate", date: work.due_date },
    ] satisfies TodoChoice[]) {
      if (today === null) block(value.kind, reason ?? ACCOUNT_DAY_UNAVAILABLE);
      else offer(value.kind, { act: "Todo", history, today, value }, reason);
    }
  }
  if (history && (designation?.kind === "habit" || lastHabit !== undefined)) {
    const date = today ?? lastHabit;
    if (date) offer("HabitHistory", { act: "History", history, date });
    else block("HabitHistory", ACCOUNT_DAY_UNAVAILABLE);
  }
}
