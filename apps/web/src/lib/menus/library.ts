import type { Overlay } from "@/lib/actions/ResourceActionsProvider";
import type { VerbId } from "./catalog";
import type { ResourceIntent } from "./perform/command";
import type { LibraryThing } from "./subject";
import type { AddRow, Device } from "./verbs";

const undoWord = { finished: "UndoMarkFinished", unread: "UndoMarkUnread" } as const;

export function libraryChoices({ library }: LibraryThing, device: Device, add: AddRow) {
  const { id, name: title } = library;
  const ref = `library:${id}`;
  const target = { kind: "Library", library_id: id } as const;
  const remote = device.admissionReason;
  const choose = (verb: VerbId, intent: ResourceIntent, reason = remote, key?: string) =>
    add(verb, { kind: "Resource", ref, title, ...intent }, reason, key);
  const review = (verb: VerbId, overlay: Extract<Overlay,
    { kind: "CollectionConsumption" | "CollectionLectern" | "LibrarySettings" }>, reason = remote) =>
    choose(verb, { act: "Review", overlay }, reason);
  const available = (verb: "LibrarySettings" | "DeleteLibrary" | "LeaveLibrary", reason = remote) =>
    device.busy.has(verb) ? "in progress." : reason;

  review("MarkAllFinished", { kind: "CollectionConsumption", selection: target, desiredState: "finished", title });
  review("MarkAllUnread", { kind: "CollectionConsumption", selection: target, desiredState: "unread", title });
  review("AddUnfinishedToLectern", { kind: "CollectionLectern", target, title });
  for (const undo of device.undo) {
    if (undo.target.kind === "Library" && undo.target.library_id === id)
      choose(undoWord[undo.appliedState], { act: "Undo", key: undo.commandKey },
        undo.phase === "Sending" ? "in progress." : remote, undo.commandKey);
  }
  choose("Chat", { act: "Chat" });
  choose("Share", { act: "Share" });
  choose("Metadata", { act: "Metadata", subject: { kind: "Library", libraryId: id }, remote: true });
  if (library.mutable)
    review("LibrarySettings", { kind: "LibrarySettings", libraryId: id },
      available("LibrarySettings", library.can_manage ? remote : "only a library admin can do this."));
  if (library.can_leave)
    choose("LeaveLibrary", { act: "LibraryExit", verb: "LeaveLibrary", libraryId: id },
      available("LeaveLibrary"));
  if (library.mutable)
    choose("DeleteLibrary", { act: "LibraryExit", verb: "DeleteLibrary", libraryId: id },
      available("DeleteLibrary", library.can_delete ? remote : "only the library owner can do this."));
}
