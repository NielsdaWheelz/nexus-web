/** Local note gestures. Captures freeze their date/id/body and commit the page,
 * independent note and first relationship together. Retry uses LocalCommitError,
 * never a second create. Deletion observes only the addressed page's liveness. */
import { bodyText } from "@nexus/authored/body";
import { isVisible } from "@nexus/authored/merge";
import { dailyId } from "@nexus/authored/identity";
import { createNoteIntent, type Intent } from "@nexus/authored/commands";
import { createRandomId } from "@/lib/createRandomId";
import { formatLocalDateInTimeZone, isLocalDate } from "@/lib/localDate";
import { deleteResource, prepareLink, prepareNewNoteAppend } from "@/lib/resourceGraph/links";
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
  const visible = (await store.query({ kind: "daily", local_date })).rows[0];
  if (visible) return { ref: visible.resource.ref, prelude: [] };
  // The daily projection omits deleted bindings, which keep their canonical ref.
  const binding = await store.query({ kind: "binding", key: { kind: "daily", local_date } });
  const ref = binding.binding_id ?? `page:${dailyId(runtime.accountId, local_date)}`;
  const states = await store.readStates(selectStates({ refs: [ref] }));
  const existing = states.resources.find(resource => resource.ref === ref);
  return { ref, prelude: existing ? isVisible(existing.touch_vv, existing.delete_vv) ? [] : [{ kind: "restore_resource", ref }] : [{ kind: "create_page", ref, title: "", local_date }] };
}
export function createTitledPage(runtime: WritingRuntime, id: string, title: string) {
  const ref = `page:${id}`;
  return runtime.run({ kind: "create_page", ref, title, local_date: null }, {}, new PageWritingOrigin(ref).credit());
}
export async function captureToday(runtime: WritingRuntime, localDate: string, noteId: string, text: string): Promise<string> {
  const page = await dailyPage(runtime, localDate);
  const ref = `note_block:${noteId}`;
  const link = await prepareLink(runtime, {source_ref:page.ref,target_ref:ref,source_label:null,target_label:null,after:null});
  await runtime.run({kind:"batch", intents:[...page.prelude, createNoteIntent(ref, bodyText(text)), ...link.intents]});
  return page.ref.slice("page:".length);
}
export async function captureTodoToday(history: OutlineHistory, localDate: string, text: string, due: string | null): Promise<void> {
  const {runtime} = history;
  const ref = `note_block:${createRandomId()}`;
  const page = await dailyPage(runtime, localDate);
  const link = await prepareNewNoteAppend(runtime, page.ref, ref);
  await history.captureLinkedNote(ref, link.link_id, [
    ...page.prelude, createNoteIntent(ref, bodyText(text)), link,
    {kind:"set_work_designation", ref, designation:{kind:"todo", enabled:true}},
    {kind:"set_todo", ref, lifecycle:{state:"next_up", completed_on:null}, due_date:due, today:localDate},
  ]);
}
export type DailyLocator = { readonly kind: "Today" } | { readonly kind: "LocalDate"; readonly value: string };
export function dailyDateFor(locator: DailyLocator, calendarTimeZone: string): string | null {
  const date = locator.kind === "Today" ? formatLocalDateInTimeZone(new Date(), calendarTimeZone) : locator.value;
  if (date !== null && !isLocalDate(date)) throw new TypeError("A daily page date is YYYY-MM-DD");
  return date;
}
