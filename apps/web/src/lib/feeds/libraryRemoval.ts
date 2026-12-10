import type { ActionContext } from "@/lib/actions/ResourceActionsProvider";
import { quoted } from "@/lib/menus/catalog";
import type { HereRow } from "@/lib/menus/subject";

export function feedLibraryRemoval(
  open: ActionContext["overlays"]["open"],
  feed: { readonly id: string; readonly kind: "podcast" | "article"; readonly title: string },
  library: { readonly id: string; readonly name: string; readonly canRemove: boolean },
  reason: string | undefined,
  afterRemoval: () => HTMLElement | null,
): HereRow {
  const label = { verb: "RemoveFromLibrary", word: `remove from ${quoted(library.name)}…` } as const;
  const blocked = reason ?? (library.canRemove ? undefined : "a library admin must remove this subscription.");
  return blocked !== undefined ? { ...label, kind: "Blocked", reason: blocked } : {
    ...label, kind: "Available", run: origin => open({
      kind: "UnsubscribeFeed", feedId: feed.id, feedKind: feed.kind, title: feed.title,
      libraryId: library.id, successFocus: afterRemoval,
    }, { anchor: () => origin.opener, returnFocusFallback: origin.returnFocus, positionRect: origin.menuRect }),
  };
}
