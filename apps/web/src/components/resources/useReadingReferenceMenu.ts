"use client";

import { useThingMenu } from "@/components/menus/useThingMenu";
import type { Schema } from "@/lib/api/wire";
import { useMediaSummaryIds } from "@/lib/media/MediaSummaryProvider";
import type { OpenTarget } from "@/lib/menus/subject";
import { itemLinkSource } from "@/lib/resourceGraph/links";
import { parseResourceRef } from "@/lib/resourceGraph/resourceRef";

export function useReadingReferenceMenu(item: Schema<"ResourceItemOut"> | null, open: OpenTarget | null, title: string, revalidate?: () => void) {
  const target = item?.missing === false ? parseResourceRef(item.action_ref) : null;
  const mediaId = target?.scheme === "media" ? target.id : null;
  const sources = useMediaSummaryIds(mediaId === null ? [] : [mediaId]);
  const seed = item?.preview.body.kind === "media" ? item.preview.body.media_summary : null;
  const summary = mediaId === null ? null : sources.resolve(mediaId) ??
    (seed?.media_id === mediaId && sources.pending(mediaId) ? seed : null);
  const link = item === null ? null : itemLinkSource(item);
  const offered = open !== null || link !== null || summary !== null;
  const { thing, more } = useThingMenu(() => offered ? {
    head: { title: summary?.title ?? title },
    thing: summary ? { kind: "Media", summary, href: `/media/${summary.media_id}`, playbackSource: null, knownDescriptor: null } : { kind: "Ref" },
    open, link, here: [],
    revalidate() { if (mediaId !== null) sources.retry(); revalidate?.(); },
  } : null, { touch: "Select" });
  return offered ? { thing, more } : null;
}
