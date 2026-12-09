import { PANE_PATHS } from "@/lib/panes/paths";
import { isCanonicalUuid } from "@/lib/validation";
import { normalizeWorkspaceHref } from "@/lib/workspace/workspaceHref";
import { startGet } from "@/lib/api/startedGet";
import { LIBRARIES_INDEX, VIEWER_INVITATIONS } from "@/lib/libraries/indexPaths";

export function selectedRoute(raw: string) {
  const href = normalizeWorkspaceHref(raw);
  const url = href === null ? null : new URL(href,location.origin);
  if (url === null || url.searchParams.has("nexus")) return null;
  const block = url.pathname.split("/")[2];
  if (block && isCanonicalUuid(block) && url.pathname === "/" + PANE_PATHS.note.replace(":blockId",block))
    return {kind:"note" as const,block,via:url.searchParams.get("via")};
  return url.pathname === "/" + PANE_PATHS.libraries && url.search === "" ? {kind:"libraries" as const} : null;
}
export function noteViewPath(block: string, query: URLSearchParams) {
  return `/api/authored/note-view/${encodeURIComponent(block)}?${query}` as const;
}
export function startSelected(account: string, route: ReturnType<typeof selectedRoute>, signal: AbortSignal) {
  if (!route) return null;
  if (route.kind === "libraries") return {kind:"libraries" as const,
    libraries:startGet(LIBRARIES_INDEX,account,signal), invitations:startGet(VIEWER_INVITATIONS,account,signal)};
  const query = new URLSearchParams();
  if (route.via !== null) query.set("via",route.via);
  return {...route, note:startGet(noteViewPath(route.block,query),account,signal)};
}
export type StartedSelection = ReturnType<typeof startSelected>;
