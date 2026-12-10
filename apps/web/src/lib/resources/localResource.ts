/** local labels and routes. search may supply its selected reading without changing
 * the captured source identity. rows and menus use canonical routes; no server read. */
import { excerptTextParts } from "@nexus/authored/excerpt";
import type { QueriedResourceProjection, ResourceProjection, ResourceRef } from "@nexus/authored/types";
import { pageTitle } from "@nexus/authored/queries";
import { parseBody, type BodyJson } from "@nexus/authored/body";
import { embedDisplayLabel, hasAuthoredContent, parseResourceRef } from "@/lib/resourceGraph/resourceRef";

const ROUTES: Partial<Record<string, string>> = {
  highlight: "/highlights", page: "/pages", note_block: "/notes", media: "/media",
  library: "/libraries", podcast: "/podcasts", feed: "/feeds", oracle_reading: "/oracle",
};
export const routeFor = (ref: string): string | null => {
  const parsed = parseResourceRef(ref);
  if (parsed?.scheme === "message") return `/librarian?message=${parsed.id}`;
  const prefix = parsed ? ROUTES[parsed.scheme] : undefined;
  return parsed && prefix ? `${prefix}/${parsed.id}` : null;
};

/** the canonical route, or a search winner's reading, with the saved occurrence intact. */
export function localResourceHref(resource: QueriedResourceProjection,
  { activationRef = null, activationField = null }: { activationRef?: ResourceRef | null; activationField?: "annotation" | null } = {}): string | null {
  const own = parseResourceRef(resource.ref);
  if (own?.scheme === "passage_anchor") {
    if (resource.source_publication?.kind === "x_capture" && (!activationRef || parseResourceRef(activationRef)?.scheme !== "media")) return `/x/captures/${resource.source_publication.capture_id}#passage-${own.id}`;
    const sourceRef = activationRef ?? resource.source_ref;
    if (sourceRef !== null && sourceRef === resource.source_ref && hasAuthoredContent(sourceRef) && resource.local_source_available !== true) return null;
    const href = sourceRef ? routeFor(sourceRef) : null;
    return href ? `${href}#passage-${own.id}` : null;
  }
  if (resource.kind !== "highlight") {
    if (resource.source_publication?.kind === "x_capture" && (!activationRef || parseResourceRef(activationRef)?.scheme !== "media")) return `/x/captures/${resource.source_publication.capture_id}`;
    return routeFor(activationRef ?? resource.ref);
  }
  if (activationField === "annotation") return own?.scheme === "highlight" ? `/highlights/${own.id}#annotation` : null;
  return activationRef !== null && activationRef !== resource.ref ? highlightSourceHref(resource, activationRef) : routeFor(resource.ref);
}

/** Open saved words in the chosen reading, or keep a highlight whose local source is absent. */
export function localReadingHref(resource: QueriedResourceProjection, readingRef: ResourceRef | null = null): string | null {
  if (resource.kind !== "highlight") return localResourceHref(resource, { activationRef: readingRef });
  const sourceRef = readingRef === resource.ref ? resource.source_ref : readingRef ?? resource.source_ref;
  return sourceRef === resource.source_ref && sourceRef !== null &&
    hasAuthoredContent(sourceRef) && resource.local_source_available !== true
    ? routeFor(resource.ref)
    : highlightSourceHref(resource, sourceRef);
}

/** Source navigation retains the captured highlight occurrence. */
export function highlightSourceHref(resource: ResourceProjection, activationRef: ResourceRef | null = null): string | null {
  if (resource.kind !== "highlight") return null;
  const own = parseResourceRef(resource.ref);
  if (resource.selection?.locator.type === "x_capture_offsets" && own && (!activationRef || parseResourceRef(activationRef)?.scheme !== "media")) return `/x/captures/${resource.selection.locator.capture_id}#highlight-${own.id}`;
  const sourceRef = activationRef ?? resource.source_ref;
  const source = sourceRef ? routeFor(sourceRef) : null;
  return source && own ? `${source}#highlight-${own.id}` : null;
}

export {embedDisplayLabel} from "@/lib/resourceGraph/resourceRef";

/** Display text derives from typed atoms, never edits their canonical text. */
export function bodyDisplayText(body: BodyJson): string {
  return (body.content ?? []).map(node => {
    switch (node.type) {
      case "text": return node.text!;
      case "hard_break": return "\n";
      case "image": return String(node.attrs?.alt ?? "");
      case "resource_embed": return embedDisplayLabel(String(node.attrs!.resource_ref), node.attrs!.field, node.attrs!.label);
    }
  }).join("");
}

export function localResourceLabel(resource: ResourceProjection): string {
  switch (resource.kind) {
    case "note": return bodyDisplayText(parseBody(resource.body_pm_json).body_pm_json).split("\n")[0]?.trim() || "empty note";
    case "page": return pageTitle(resource.title ?? "", resource.local_date);
    case "highlight": {
      if (resource.excerpt === null) throw new TypeError("Highlight has no excerpt projection");
      return resource.excerpt.kind === "content" ? excerptTextParts(resource.excerpt.body).exact.trim() || "highlight" : "table excerpt";
    }
    case "source": return resource.title?.trim() || "source";
  }
}
