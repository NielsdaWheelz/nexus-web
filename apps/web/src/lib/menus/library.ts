import { busyReason, collectionRows, documentCollectionWords, resourceRows, undoRows } from "./collection";
import type { LibraryThing } from "./subject";
import type { AddRow, Device } from "./verbs";

export function libraryChoices({ library }: LibraryThing, device: Device, add: AddRow) {
  const { id, name: title } = library;
  const remote = device.admissionReason;
  const choose = resourceRows(add, `library:${id}`, title);

  collectionRows({ kind: "Library", library_id: id }, title, documentCollectionWords, choose, remote);
  undoRows(device, "Library", id, documentCollectionWords.undo, choose, remote);
  choose("Chat", { act: "Chat" }, remote);
  choose("Share", { act: "Share" }, remote);
  choose("Metadata", { act: "Review", overlay: { kind: "Metadata", subject: { kind: "Library", libraryId: id } } }, remote);
  if (library.can_leave)
    choose("LeaveLibrary", { act: "LibraryExit", verb: "LeaveLibrary", libraryId: id },
      busyReason(device, "LeaveLibrary", remote));
  if (library.mutable) {
    choose("LibrarySettings", { act: "Review", overlay: { kind: "LibrarySettings", libraryId: id } },
      busyReason(device, "LibrarySettings", library.can_manage ? remote : "only a library admin can do this."));
    choose("DeleteLibrary", { act: "LibraryExit", verb: "DeleteLibrary", libraryId: id },
      busyReason(device, "DeleteLibrary", library.can_delete ? remote : "only the library owner can do this."));
  }
}
