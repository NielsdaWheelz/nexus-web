import type { ActionId } from "@/lib/actions/catalog";
import { ResourceActionFailure, type ActionCommand } from "@/lib/actions/command";
import type { ActionContext } from "@/lib/actions/ResourceActionsProvider";
import type { MetadataSubject } from "@/lib/actions/subjects";
import { admissionRefusal } from "@/lib/api/client";
import { launchChatDraft } from "@/lib/chat/readerIntent";
import { createRandomId } from "@/lib/createRandomId";
import { installedApp, remoteReady } from "@/lib/native/admission";
import { resourceShareTarget } from "@/lib/sharing/targets";
import type { WorkspacePaneEntry } from "@/lib/workspace/targetActivation";
import type { MenuOrigin } from "../subject";

export type Run = (command: ActionCommand) => Promise<void> | void;
type Options = {
  readonly tracked?: boolean;
  readonly rawWrite?: true;
  readonly remote?: boolean;
  readonly afterRemoval?: MenuOrigin["returnFocus"];
};

/** Bind one invocation to the existing action and receipt owner. */
export function menuCommands(ctx: ActionContext, run: Run, origin: MenuOrigin,
  { ref, title }: { readonly ref: string; readonly title: string }, tracked = false) {
  const paneId = origin.paneId ?? ctx.workspace().state.active_primary_pane_id;
  const focus = { anchor: () => origin.opener, returnFocusFallback: origin.returnFocus, positionRect: origin.menuRect };
  const command = (id: ActionId, execute: ActionCommand["execute"], options: Options = {}) => run({
    id, ref, title, label: origin.word, feedbackLabel: origin.word, confirmation: null,
    tracked: options.tracked ?? tracked, rawWrite: options.rawWrite, afterRemoval: options.afterRemoval,
    execute(acknowledge) {
      if (options.remote && installedApp && !remoteReady()) throw admissionRefusal();
      return execute(acknowledge);
    },
  });
  return {
    command, paneId, focus,
    navigate: (id: ActionId, href: string, entry?: WorkspacePaneEntry) =>
      command(id, () => ctx.workspace().activateWorkspaceTarget({
        originPaneId: paneId, target: { href }, entry,
        disposition: { kind: origin.openIntent === "new_pane" ? "Fork" : "Follow" },
      }), { tracked: false }),
    chat: (remote = false) => command("Chat", () => launchChatDraft({
      ctx, guard: ctx.workGuard, originPaneId: paneId,
      draft: { text: "", selection: { kind: "Uninitialized" }, quote: {
        id: createRandomId(), attachment: { kind: "Reference", reference: { resource_ref: ref, field: null, locator: null } },
      } },
    }), { tracked: false, remote }),
    share: () => command("Share", () => ctx.openShare(resourceShareTarget(ref), {
      returnFocusTo: focus.anchor, returnFocusFallback: focus.returnFocusFallback,
    }), { tracked: false, remote: true }),
    metadata: (subject: MetadataSubject, remote = true) => command("Metadata", () => ctx.overlays.open({
      kind: "Metadata", subject, returnFocusTo: origin.opener, fallback: focus.returnFocusFallback,
    }, focus), { tracked: false, remote }),
    openSource: (id: "OpenSource" | "OpenFeed", href: string, invalid: string) => command(id, () => {
      if (!/^https?:\/\//i.test(href)) throw new ResourceActionFailure({ fact: invalid });
      if (origin.openIntent === "new_pane") window.open(href, "_blank", "noopener,noreferrer");
      else window.location.assign(href);
    }, { tracked: false }),
    undo: (key: string) => command("Consumption", () => ctx.consumption.undo(key), { tracked: false, remote: true }),
    say: (fact: string) => { if (ctx.isActive()) ctx.feedback.say({ fact }); },
  };
}
