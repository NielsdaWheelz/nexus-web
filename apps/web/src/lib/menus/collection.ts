import type { ActionId } from "@/lib/actions/command";
import type { ReviewOverlay } from "@/lib/actions/ResourceActionsProvider";
import type { CollectionTarget } from "@/lib/consumption/api";
import type { VerbId } from "./catalog";
import type { ResourceIntent } from "./perform/command";
import type { Device } from "./device";
import type { AddRow } from "./verbs";

export function busyReason(busy: ReadonlySet<ActionId>, action: ActionId, reason: string | undefined) {
  return busy.has(action) ? "in progress." : reason;
}

export function resourceRows(add: AddRow, ref: string, title: string) {
  const choose = (verb: VerbId, intent: ResourceIntent, reason?: string, key?: string) =>
    add(verb, { kind: "Resource", ref, title, ...intent }, reason, key);
  return {
    choose,
    review: (verb: VerbId, overlay: ReviewOverlay, reason?: string) => choose(verb, { act: "Review", overlay }, reason),
    chatAndShare(reason?: string) {
      choose("Chat", { act: "Chat" }, reason);
      choose("Share", { act: "Share" }, reason);
    },
  };
}

type ResourceRows = ReturnType<typeof resourceRows>;
type StateWords = Readonly<Record<Device["undo"][number]["appliedState"], VerbId>>;
export function undoRows({ undo }: Device, subject: Device["undo"][number]["subject"], words: StateWords,
  add: ResourceRows["choose"], reason: string | undefined) {
  for (const item of undo) {
    if (item.subject === subject)
      add(words[item.appliedState], { act: "Undo", key: item.commandKey },
        item.phase === "Sending" ? "in progress." : reason, item.commandKey);
  }
}

export const documentCollectionWords = {
  finished: "MarkAllFinished", unread: "MarkAllUnread",
  undo: { finished: "UndoMarkFinished", unread: "UndoMarkUnread" },
} as const;

export function collectionRows(target: CollectionTarget, title: string, words: StateWords,
  review: ResourceRows["review"], reason: string | undefined) {
  const selection = target.kind === "Feed" ? { ...target, state: "all" as const } : target;
  for (const desiredState of ["finished", "unread"] as const)
    review(words[desiredState], { kind: "CollectionConsumption", selection, desiredState, title }, reason);
  review("AddUnfinishedToLectern", { kind: "AddUnfinishedToLectern", target, title }, reason);
}
