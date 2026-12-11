import { busyReason, collectionRows, documentCollectionWords, resourceRows, undoRows } from "./collection";
import type { Device } from "./device";
import type { LibraryThing } from "./subject";
import type { AddRow } from "./verbs";

export function libraryChoices({ library }: LibraryThing, device: Device, add: AddRow) {
  const { id, name: title } = library;
  const ref = `library:${id}` as const;
  const busy = device.busy(ref);
  const remote = device.admissionReason;
  const { choose, review, chatAndShare } = resourceRows(add, ref, title);

  collectionRows({ kind: "Library", library_id: id }, title, documentCollectionWords, review, remote);
  undoRows(device, ref, documentCollectionWords.undo, choose, remote);
  chatAndShare(remote);
  review("Metadata", { kind: "Metadata", subject: { kind: "Library", libraryId: id } }, remote);
  if (library.can_leave)
    choose("LeaveLibrary", { act: "LibraryExit", verb: "LeaveLibrary", libraryId: id },
      busyReason(busy, "LeaveLibrary", remote));
  if (library.mutable) {
    review("LibrarySettings", { kind: "LibrarySettings", libraryId: id },
      busyReason(busy, "LibrarySettings", library.can_manage ? remote : "only a library admin can do this."));
    choose("DeleteLibrary", { act: "LibraryExit", verb: "DeleteLibrary", libraryId: id },
      busyReason(busy, "DeleteLibrary", library.can_delete ? remote : "only the library owner can do this."));
  }
}
