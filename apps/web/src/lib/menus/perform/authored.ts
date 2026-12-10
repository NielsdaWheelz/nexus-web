import { WorkConversionError, WorkUnavailableError } from "@nexus/authored/types";
import { ResourceActionFailure } from "@/lib/actions/command";
import type { ActionContext } from "@/lib/actions/ResourceActionsProvider";
import { settleDeletedResourcePanes } from "@/lib/actions/settleDeletedResource";
import { getWritingRuntime, LocalCommitError } from "@/lib/notes/runtime";
import { type TodoChoice, type WorkIntent, workCommand } from "@/lib/notes/work";
import type { OutlineHistory } from "@/lib/notes/structure";
import { deleteResource } from "@/lib/resourceGraph/links";
import { authoredPending, type AuthoredChoice, workConversion } from "../authored";
import { todoSaved } from "../catalog";
import type { MenuOrigin } from "../subject";
import { menuCommands, type Run } from "./command";

const todoId = { Status: "TodoStatus", DueDate: "TodoDueDate" } as const;

export function performAuthored(choice: AuthoredChoice, ctx: ActionContext, run: Run, origin: MenuOrigin, revalidate: () => void) {
  const { ref } = choice;
  const { command, focus, navigate, say } = menuCommands(ctx, run, origin, choice);
  const writer = () => {
    const writing = getWritingRuntime(ctx.accountId);
    const state = writing.snapshot();
    if (state.error !== null && state.error_refs.includes(ref)) throw new ResourceActionFailure({ fact: authoredPending });
    return writing;
  };
  const write = async (intent: WorkIntent, history: OutlineHistory | null) => {
    const writing = writer();
    try { return await (history ? workCommand(history, intent) : writing.run(intent)); }
    catch (error) {
      if (error instanceof LocalCommitError) return await error.completion;
      if (error instanceof WorkConversionError) throw new ResourceActionFailure({ fact: workConversion });
      if (error instanceof WorkUnavailableError) throw new ResourceActionFailure({ fact: error.message });
      throw error;
    }
  };
  switch (choice.act) {
    case "Edit": return navigate(choice.entry.kind, choice.href, choice.entry);
    case "Designate": return command(choice.id, async () => {
      const receipt = await write({ kind: "set_work_designation", ref, designation: choice.designation }, choice.history);
      if (ctx.isActive()) choice.onCommitted?.(receipt.store_revision);
      say(choice.done);
    }, { tracked: true });
    case "History": return command("HabitHistory", () => ctx.overlays.open({
      kind: "HabitHistory", ref, history: choice.history, local_date: choice.date,
    }, focus));
    case "Todo": {
      const { today, value, history } = choice;
      const choose = (next: TodoChoice) => command(todoId[next.kind], async () => {
        try {
          await write(next.kind === "Status" ? { kind: "set_todo", ref, today, lifecycle: next.lifecycle }
            : { kind: "set_todo", ref, today, lifecycle: null, due_date: next.date }, history);
          say(todoSaved(next));
        } finally { revalidate(); }
      }, { tracked: true });
      return command(todoId[value.kind], () => ctx.overlays.open({ kind: "TodoChooser", chooser: { ...value, today, choose } }, focus));
    }
    case "Remove": return command(choice.id, async () => {
      const writing = writer();
      const settle = (revision: string) => {
        if (!ctx.isActive()) return;
        settleDeletedResourcePanes({ workspace: ctx.workspace(), deletedRef: ref, fallbackHref: "/notes" });
        choice.onCommitted?.(revision);
        ctx.feedback.say({ fact: choice.done });
      };
      let revision: string;
      try { revision = (await deleteResource(writing, { ref })).store_revision; }
      catch (error) {
        if (error instanceof LocalCommitError) {
          void error.completion.then(receipt => { settle(receipt.store_revision); revalidate(); }, () => undefined);
          throw new ResourceActionFailure({ fact: "couldn’t delete it yet.", reason: "the change isn’t saved on this device." });
        }
        const current = await (await writing.store).query({ kind: "resource", ref });
        if (current.rows.some(row => row.resource.visible)) throw error;
        revision = current.store_revision;
      }
      settle(revision);
    }, { tracked: true, afterRemoval: focus.returnFocusFallback });
  }
}
