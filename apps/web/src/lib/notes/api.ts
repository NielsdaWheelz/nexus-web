/** Local note gestures. Captures freeze their date/id/body and commit the page,
 * independent note and first relationship together. Retry uses LocalCommitError,
 * never a second create. Deletion observes only the addressed page's liveness. */
import { bodyText } from "@nexus/authored/body";
import { isVisible } from "@nexus/authored/merge";
import { dailyId } from "@nexus/authored/identity";
import { createNoteIntent, type Intent } from "@nexus/authored/commands";
import { formatLocalDateInTimeZone, isLocalDate } from "@/lib/localDate";
import { prepareLink, deleteResource } from "@/lib/resourceGraph/links";
import type {OutlineHistory} from "./structure";
import type { WritingRuntime } from "./runtime";
import { PageWritingOrigin, selectStates } from "./runtime";
export interface NotePageSummary { id: string; title: string }
export async function deletePage(runtime: WritingRuntime, pageId: string): Promise<void> {
  await deleteResource(runtime, { ref: `page:${pageId}` });
}
export async function dailyPage(runtime: WritingRuntime, local_date: string): Promise<{ ref: string; prelude: Intent[] }> {
  if (!isLocalDate(local_date)) throw new TypeError("A daily date must be YYYY-MM-DD");
  const store = await runtime.store;
  const replica = await store.readReplica();
  const binding = await store.query({ kind: "binding", key: { kind: "daily", local_date } });
  const ref = binding.binding_id ?? `page:${dailyId(replica.account_id, local_date)}`;
  const states = await store.readStates(selectStates({ refs: [ref] }));
  const existing = states.resources.find(resource => resource.ref === ref);
  return { ref, prelude: existing ? isVisible(existing.touch_vv, existing.delete_vv) ? [] : [{ kind: "restore_resource", ref }] : [{ kind: "create_page", ref, title: "", local_date }] };
}
export function createTitledPage(runtime: WritingRuntime, id: string, title: string) {
  const ref = `page:${id}`;
  return runtime.run({ kind: "create_page", ref, title, local_date: null }, {}, new PageWritingOrigin(ref).credit());
}
export async function captureToday(runtime: WritingRuntime, localDate: string, noteId: string, text: string): Promise<string> {
  return capture(runtime, localDate, noteId, text, null);
}
export async function captureTodoToday(runtime: WritingRuntime, localDate: string, noteId: string, text: string, due: string | null, history: OutlineHistory): Promise<string> {
  if (history.runtime !== runtime) throw new Error("capture history belongs to another writing account");
  return capture(runtime, localDate, noteId, text, {history, due});
}
async function capture(runtime: WritingRuntime, localDate: string, noteId: string, text: string, todo: {history: OutlineHistory; due: string | null} | null): Promise<string> {
  const page = await dailyPage(runtime, localDate);
  const ref = `note_block:${noteId}`;
  const link = await prepareLink(runtime, {source_ref:page.ref,target_ref:ref,source_label:null,target_label:null,after:null});
  const intents: Intent[] = [...page.prelude,createNoteIntent(ref,bodyText(text)),...link.intents];
  if (todo) {
    intents.push({kind:"set_work_designation",ref,designation:{kind:"todo",enabled:true}});
    intents.push({kind:"set_todo", ref, lifecycle:{state:"next_up", completed_on:null}, due_date:todo.due, today:localDate});
    await todo.history.captureLinkedNote(ref,link.link_id,intents);
  } else await runtime.run({kind:"batch",intents});
  return page.ref.slice("page:".length);
}
export type DailyLocator = { readonly kind: "Today" } | { readonly kind: "LocalDate"; readonly value: string };
export function dailyDateFor(locator: DailyLocator, calendarTimeZone: string): string | null {
  const date = locator.kind === "Today" ? formatLocalDateInTimeZone(new Date(), calendarTimeZone) : locator.value;
  if (date !== null && !isLocalDate(date)) throw new TypeError("A daily page date is YYYY-MM-DD");
  return date;
}
