"use client";

import { useLayoutEffect, type KeyboardEvent, type PointerEvent } from "react";
import { useThingMenu } from "@/components/menus/useThingMenu";
import ResourceQuotation from "@/components/resources/ResourceQuotation";
import { useHoverPreview } from "@/components/ui/HoverPreview";
import type { Schema } from "@/lib/api/wire";
import { useMediaSummaryIds } from "@/lib/media/MediaSummaryProvider";
import type { OpenTarget } from "@/lib/menus/subject";
import { activateTargetLink, workspaceTargetHref } from "@/lib/panes/targetLinkActivation";
import { usePaneIsActive, usePaneRuntime } from "@/lib/panes/paneRuntime";
import { itemLinkSource } from "@/lib/resourceGraph/links";
import { parseResourceRef } from "@/lib/resourceGraph/resourceRef";
import { cx } from "@/lib/ui/cx";
import styles from "./ReaderCitation.module.css";

/** Inline ordinal with a preview of the supplied citation evidence. */
export default function ReaderCitation({ ordinal, item, className }: Schema<"CitationOut"> & { className?: string }) {
  const runtime = usePaneRuntime();
  const active = usePaneIsActive();
  const hover = useHoverPreview(active, `citation ${ordinal} preview`);
  const closePreview = hover.close;
  useLayoutEffect(() => closePreview({ restoreFocus: false }), [closePreview, runtime?.href, runtime?.visitId, runtime?.paneEntryDelivery?.activationId]);
  const target = item.missing ? null : parseResourceRef(item.action_ref);
  const mediaId = target?.scheme === "media" ? target.id : null;
  const sources = useMediaSummaryIds(mediaId === null ? [] : [mediaId]);
  const summary = mediaId === null ? null : sources.resolve(mediaId);
  const href = item.activation.href;
  const paneHref = workspaceTargetHref(href);
  const open: OpenTarget | null = runtime && paneHref
    ? { originPaneId: runtime.paneId, target: { href: paneHref, labelHint: item.label } }
    : href !== null && item.activation.kind === "external" ? { kind: "External", href } : null;
  const link = itemLinkSource(item);
  const hasMenu = open !== null || summary !== null || link !== null;
  const { thing, more } = useThingMenu(() => hasMenu ? {
    head: { title: summary?.title ?? item.label },
    thing: summary ? { kind: "Media", summary, href: `/media/${summary.media_id}`, playbackSource: null, knownDescriptor: null } : { kind: "Ref" },
    open, link, here: [], revalidate: sources.retry,
  } : null, { touch: "Select" });
  const trigger = {
    ...hover.trigger,
    ...(hasMenu ? thing : {}),
    onPointerDown(event: PointerEvent<HTMLElement>) {
      hover.trigger.onPointerDown();
      if (hasMenu) thing.onPointerDown?.(event);
    },
  };
  const key = (event: KeyboardEvent<HTMLElement>) => {
    if (hasMenu) thing.onKeyDown?.(event);
    if (event.defaultPrevented || event.key !== "ArrowDown") return;
    event.preventDefault();
    hover.show(event.currentTarget, true);
  };
  const preview = hover.render(<ResourceQuotation item={item} />);
  return <>
    {href ? <a className={cx(styles.citation, className)} href={href} aria-label={`open citation ${ordinal}`} aria-haspopup={hasMenu ? more["aria-haspopup"] : "dialog"} data-workspace-rich-target="true" data-pane-find-exclude="true" {...trigger}
      onKeyDown={(event) => { key(event); if (!event.defaultPrevented) activateTargetLink({ event, runtime, target: { href, labelHint: item.label } }); }}
      onClick={(event) => activateTargetLink({ event, runtime, target: { href, labelHint: item.label } })}>{ordinal}</a>
      : <button type="button" className={cx(styles.citation, className)} aria-label={`preview citation ${ordinal}`} aria-haspopup="dialog" data-pane-find-exclude="true" {...trigger}
        onKeyDown={key}
        onClick={(event) => hover.show(event.currentTarget, true)}>{ordinal}</button>}
    {preview}
  </>;
}
