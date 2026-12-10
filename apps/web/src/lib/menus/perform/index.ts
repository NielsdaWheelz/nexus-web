import type { ActionContext } from "@/lib/actions/ResourceActionsProvider";
import { openExternalResource } from "@/lib/resources/activation";
import { verbDefinition } from "../catalog";
import type { MenuOrigin } from "../subject";
import type { Row } from "../verbs";
import { performAuthored } from "./authored";
import { performResource, type Run } from "./command";
import { performExternal } from "./external";
import { performFeed } from "./feed";
import { performMedia } from "./media";

export function runChoice(row: Extract<Row, { kind: "Act" | "Turn" }>, origin: MenuOrigin,
  ctx: ActionContext, submit: Run, refresh: () => void, fork?: true) {
  const { choice } = row;
  const kind = verbDefinition(row.verb).class;
  const writes = kind !== "Chooser" && kind !== "Navigate";
  const run: Run = command => submit(writes ? { ...command, execute: async acknowledged => {
    try { return await command.execute(acknowledged); } finally { refresh(); }
  } } : command);
  switch (choice.kind) {
    case "Media": return performMedia(choice, ctx, run, origin);
    case "External": return performExternal(choice, ctx, run, origin);
    case "Feed": return performFeed(choice, ctx, run, origin);
    case "Resource": return performResource(choice, ctx, run, origin);
    case "Authored": return performAuthored(choice, ctx, run, origin, refresh);
    case "Go": {
      const disposition = { kind: fork && choice.beside ? "Fork" as const : choice.disposition };
      const { target } = choice;
      if (!("kind" in target)) ctx.workspace().activateWorkspaceTarget({ ...target, disposition });
      else if (target.kind === "Activate") target.activate(disposition);
      else openExternalResource(target.href, disposition);
      break;
    }
    case "Link": ctx.overlays.open({ kind: "LinkItem", source: choice.source },
      { anchor: () => origin.opener, returnFocusFallback: origin.returnFocus }); break;
    case "Here": return (async () => {
      try { await choice.run(origin); }
      catch (error) { ctx.reportDefect({ error }); }
      finally { if (writes) refresh(); }
    })();
  }
}
