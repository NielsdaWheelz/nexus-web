import type { ActionId } from "@/lib/actions/command";
import type { CollectionTarget } from "@/lib/consumption/api";
import type { VerbId } from "./catalog";
import type { ResourceIntent } from "./perform/command";
import type { AddRow, Device } from "./verbs";

export function busyReason({ busy }: Pick<Device, "busy">, action: ActionId, reason: string | undefined) {
  return busy.has(action) ? "in progress." : reason;
}

export function resourceRows(add: AddRow, ref: string, title: string) {
  return (verb: VerbId, intent: ResourceIntent, reason?: string, key?: string) =>
    add(verb, { kind: "Resource", ref, title, ...intent }, reason, key);
}

type AddResource = ReturnType<typeof resourceRows>;
type StateWords = Readonly<Record<Device["undo"][number]["appliedState"], VerbId>>;
type UndoTarget = Device["undo"][number]["target"];

function undoId(target: UndoTarget): string {
  switch (target.kind) {
    case "Media": return target.mediaId;
    case "Library": return target.library_id;
    case "Feed": return target.feed_id;
  }
}

export function undoRows({ undo }: Device, kind: UndoTarget["kind"], id: string, words: StateWords,
  add: AddResource, reason: string | undefined) {
  for (const item of undo) {
    if (item.target.kind === kind && undoId(item.target) === id)
      add(words[item.appliedState], { act: "Undo", key: item.commandKey },
        item.phase === "Sending" ? "in progress." : reason, item.commandKey);
  }
}

export const documentCollectionWords = {
  finished: "MarkAllFinished", unread: "MarkAllUnread",
  undo: { finished: "UndoMarkFinished", unread: "UndoMarkUnread" },
} as const;

export function collectionRows(target: CollectionTarget, title: string, words: StateWords,
  add: AddResource, reason: string | undefined) {
  const selection = target.kind === "Feed" ? { ...target, state: "all" as const } : target;
  for (const desiredState of ["finished", "unread"] as const)
    add(words[desiredState], { act: "Review", overlay: { kind: "CollectionConsumption", selection, desiredState, title } }, reason);
  add("AddUnfinishedToLectern", { act: "Review", overlay: { kind: "AddUnfinishedToLectern", target, title } }, reason);
}
