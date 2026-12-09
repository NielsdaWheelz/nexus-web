import type {StartedGet} from "@/lib/api/startedGet";
import { changeStamp } from "@/lib/api/changes";
import { librariesIndex, viewerInvitationsIndex } from "./indexReads";

/** Explicit entry can overlap these two ordinary GETs with the workspace binding
 * request. Only the first active visit may adopt them. Each result is spent once:
 * later visits, invalidations and user retries always use their normal loader. */
export function startLibraryView(accountId: string, signal: AbortSignal, started?: {libraries:StartedGet; invitations:StartedGet}) {
  const stale = changeStamp("Libraries");
  const libraries = librariesIndex(new URLSearchParams(), signal, accountId, started?.libraries);
  const invitations = viewerInvitationsIndex(signal, accountId, started?.invitations);
  void libraries.catch(() => {}); void invitations.catch(() => {});
  let visit: string | null = null;
  const spent = new Set<"libraries" | "invitations">();
  function take(id: string, kind: "libraries" | "invitations") {
    if (signal.aborted || changeStamp("Libraries") !== stale || visit !== null && visit !== id || spent.has(kind)) return false;
    visit = id; spent.add(kind); return true;
  }
  let home: HTMLElement | null = null;
  let replaced = false;
  function mountEarly(element: HTMLElement | null) {
    home = element;
    if (home) home.hidden = replaced;
  }
  function handoff(id: string, pane: HTMLElement, ready: boolean, revoked: boolean) {
    if (!home || replaced || visit !== null && visit !== id) return;
    // An ordinary retry may fail over the authorized rows already on screen.
    // Keep those rows until recovery; an account refusal withdraws them now.
    if (!ready && !revoked && home.querySelector("[data-collection-row-id]")) return;
    const focused = home.contains(document.activeElement)
      ? document.activeElement?.closest<HTMLElement>("[data-collection-row-id]")?.dataset.collectionRowId : null;
    home.hidden = replaced = true;
    if (focused) pane.querySelector<HTMLElement>(`[data-collection-row-id="${CSS.escape(focused)}"] a[href]`)?.focus({preventScroll:true});
  }
  return {accountId, take, libraries, invitations, mountEarly, handoff};
}
