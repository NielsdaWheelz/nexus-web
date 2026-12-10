import type { ActionId } from "@/lib/actions/catalog";
import { ResourceActionFailure, type ActionCommand } from "@/lib/actions/command";
import type { ActionContext, Overlay } from "@/lib/actions/ResourceActionsProvider";
import { performPinMutation } from "@/lib/actions/pinMutation";
import { settleDeletedResourcePanes } from "@/lib/actions/settleDeletedResource";
import type { MetadataSubject } from "@/lib/actions/subjects";
import { admissionRefusal } from "@/lib/api/client";
import { getLibrarianCommands, sayRefusal } from "@/lib/chat/commands";
import { launchChatDraft } from "@/lib/chat/readerIntent";
import { createRandomId } from "@/lib/createRandomId";
import type { LecternChoice } from "@/lib/lectern/lectern";
import { deleteLibrary, leaveLibrary } from "@/lib/libraries/api";
import { installedApp, remoteReady } from "@/lib/native/admission";
import { PIN_OPERATIONS, type PinOffer, type PinRef } from "@/lib/offline/pins";
import { resourceShareTarget } from "@/lib/sharing/targets";
import type { WorkspacePaneEntry } from "@/lib/workspace/targetActivation";
import type { MenuOrigin } from "../subject";

export type Run = (command: ActionCommand) => Promise<void> | void;
const reviewActions = {
  CollectionLectern: "AddUnfinishedToLectern",
  LibrarySettings: "LibrarySettings",
  TranscribePodcastEpisodes: "TranscribePodcastEpisodes",
  PodcastSettings: "PodcastSettings",
  FeedLibraries: "FeedLibraries",
  SubscribeFeed: "SubscribeFeed",
  UnsubscribeFeed: "UnsubscribeFeed",
  RemoveFeedItems: "RemoveFeedItems",
  RemoveFeedEntry: "RemoveFeedEntry",
} as const satisfies Partial<Record<Overlay["kind"], ActionId>>;
type Review = Extract<Overlay, { kind: "CollectionConsumption" | keyof typeof reviewActions }>;
type ChoiceOperands = {
  Review: { readonly overlay: Review };
  Metadata: { readonly subject: MetadataSubject; readonly remote: boolean };
  OpenLink: { readonly id: "OpenSource" | "OpenFeed"; readonly href: string; readonly invalid: string };
  Chat: unknown;
  Share: unknown;
  Undo: { readonly key: string };
  Lectern: { readonly id: string; readonly control: LecternChoice };
  MediaLibraries: { readonly id: string };
  LibraryExit: { readonly libraryId: string; readonly verb: "DeleteLibrary" | "LeaveLibrary" };
  RetryTurn: { readonly questionId: string };
  DeleteTurn: { readonly runId: string };
  Pin: { readonly ref: PinRef; readonly offer: PinOffer };
};
type Act = keyof ChoiceOperands;
export type ResourceIntent = { [K in Act]: { readonly act: K } & ChoiceOperands[K] }[Act];
export type ResourceChoice<A extends Act = Act> = {
  [K in A]: Readonly<{ kind: "Resource"; ref: string; title: string; act: K }> & ChoiceOperands[K]
}[A];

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
        disposition: { kind: "Follow" },
      }), { tracked: false }),
    say: (fact: string) => { if (ctx.isActive()) ctx.feedback.say({ fact }); },
  };
}

type ResourceRuntime = ReturnType<typeof menuCommands> & { readonly ctx: ActionContext; readonly origin: MenuOrigin };
const collectionActions = { finished: "MarkCollectionFinished", unread: "MarkCollectionUnread" } as const;
const membership = {
  Ensure: { write: "ensure", fact: "added to lectern." },
  Remove: { write: "remove", fact: "removed from lectern." },
} as const;
const leave = { DeleteLibrary: deleteLibrary, LeaveLibrary: leaveLibrary };

const resourceActions: { [K in Act]: (choice: ResourceChoice<K>, runtime: ResourceRuntime) => ReturnType<Run> } = {
  Review: ({ overlay }, { command, ctx, focus }) => {
    const id = overlay.kind === "CollectionConsumption" ? collectionActions[overlay.desiredState] : reviewActions[overlay.kind];
    return command(id, () => ctx.overlays.open(
      overlay.kind === "FeedLibraries" || overlay.kind === "UnsubscribeFeed"
        ? { ...overlay, successFocus: focus.returnFocusFallback }
        : overlay,
      focus,
    ), { remote: true });
  },
  Metadata: ({ subject, remote }, { command, ctx, focus, origin }) => command("Metadata", () => ctx.overlays.open({
    kind: "Metadata", subject, returnFocusTo: origin.opener, fallback: focus.returnFocusFallback,
  }, focus), { remote }),
  OpenLink: ({ id, href, invalid }, { command }) => command(id, () => {
    if (!/^https?:\/\//i.test(href)) throw new ResourceActionFailure({ fact: invalid });
    window.location.assign(href);
  }),
  Chat: ({ ref }, { command, ctx, paneId }) => command("Chat", () => launchChatDraft({
    ctx, guard: ctx.workGuard, originPaneId: paneId,
    draft: { text: "", selection: { kind: "Uninitialized" }, quote: {
      id: createRandomId(), attachment: { kind: "Reference", reference: { resource_ref: ref, field: null, locator: null } },
    } },
  }), { remote: true }),
  Share: ({ ref }, { command, ctx, focus }) => command("Share", () => ctx.openShare(resourceShareTarget(ref), {
    returnFocusTo: focus.anchor, returnFocusFallback: focus.returnFocusFallback,
  }), { remote: true }),
  Undo: ({ key }, { command, ctx }) => command("Consumption", () => ctx.consumption.undo(key), { remote: true }),
  Lectern: ({ control, id, title }, { command, ctx, say }) => {
    if (control.kind === "RetryWrite") return command("LecternMembership", control.check, { remote: true, tracked: true });
    if (control.kind === "RetryRead") return command("LecternMembership", () => {
      const { read } = ctx.lectern;
      if (read.status === "failed" && !read.retrying) return read.refetch();
    }, { remote: true });
    const { write, fact } = membership[control.intent];
    return command("LecternMembership", async () => {
      if (await ctx.lectern[write]({ mediaId: id, title }) === "Acknowledged") say(fact);
    }, { remote: true, tracked: true });
  },
  MediaLibraries: ({ id }, { command, ctx, focus }) => command("LibraryPlacement",
    () => ctx.openLibraryPlacement([{ kind: "Media", id }], focus), { remote: true }),
  LibraryExit: ({ ref, libraryId, verb }, { command, ctx, focus }) => command(verb, async acknowledge => {
    await leave[verb](libraryId);
    acknowledge();
    if (ctx.isActive()) settleDeletedResourcePanes({ workspace: ctx.workspace(), deletedRef: ref, fallbackHref: "/libraries" });
  }, { remote: true, rawWrite: true, tracked: true, afterRemoval: focus.returnFocusFallback }),
  RetryTurn: ({ questionId }, { navigate }) => navigate("RetryTurn", `/librarian?message=${questionId}`),
  DeleteTurn: ({ runId }, { command, ctx, paneId }) => command("DeleteTurn", async () => {
    const owner = getLibrarianCommands(ctx.accountId);
    if (!ctx.isActive() || !owner.canExecute()) return;
    const opened = ctx.workspace().activateWorkspaceTarget({ originPaneId: paneId, target: { href: "/librarian" }, disposition: { kind: "Follow" } });
    if (opened.kind !== "Cancelled") sayRefusal(ctx.feedback, await owner.execute({ kind: "DeleteTurn", runId, viewId: opened.paneId }));
  }, { remote: true, tracked: true }),
  Pin: ({ ref, title, offer }, { command, ctx }) => command("Download", () => performPinMutation(ctx.pins.mutate, ctx.isActive,
    PIN_OPERATIONS[offer.kind], { ref, selection: offer.selection }, title, offer.intentId, "downloads aren’t available on this device."), { tracked: true }),
};

export function performResource<A extends Act>(choice: ResourceChoice<A>, ctx: ActionContext, run: Run, origin: MenuOrigin): ReturnType<Run> {
  return resourceActions[choice.act](choice, { ctx, origin, ...menuCommands(ctx, run, origin, choice) });
}
