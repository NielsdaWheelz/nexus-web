"use client";

import { useLayoutEffect, type KeyboardEvent, type PointerEvent } from "react";
import ResourceQuotation from "@/components/resources/ResourceQuotation";
import { useReadingReferenceMenu } from "@/components/resources/useReadingReferenceMenu";
import { useHoverPreview } from "@/components/ui/HoverPreview";
import type { Schema } from "@/lib/api/wire";
import type { OpenTarget } from "@/lib/menus/subject";
import { activateTargetLink, workspaceTargetHref } from "@/lib/panes/targetLinkActivation";
import { usePaneIsActive, usePaneRuntime } from "@/lib/panes/paneRuntime";
import { cx } from "@/lib/ui/cx";
import styles from "./ReaderCitation.module.css";

/** Inline ordinal with a preview of the supplied citation evidence. */
export default function ReaderCitation({ ordinal, item, className, revalidate }: Schema<"CitationOut"> & {
  className?: string; revalidate?: () => void;
}) {
  const runtime = usePaneRuntime();
  const active = usePaneIsActive();
  const hover = useHoverPreview(active, `citation ${ordinal} preview`);
  const closePreview = hover.close;
  useLayoutEffect(() => closePreview({ restoreFocus: false }), [closePreview, runtime?.href, runtime?.visitId, runtime?.paneEntryDelivery?.activationId]);
  const href = item.activation.href;
  const paneHref = workspaceTargetHref(href);
  const open: OpenTarget | null = runtime && paneHref
    ? { originPaneId: runtime.paneId, target: { href: paneHref, labelHint: item.label } }
    : href !== null && item.activation.kind === "external" ? { kind: "External", href } : null;
  const menu = useReadingReferenceMenu(item, open, item.label, revalidate);
  const trigger = {
    ...hover.trigger,
    ...menu?.thing,
    onPointerDown(event: PointerEvent<HTMLElement>) {
      hover.trigger.onPointerDown();
      menu?.thing.onPointerDown?.(event);
    },
  };
  const key = (event: KeyboardEvent<HTMLElement>) => {
    menu?.thing.onKeyDown?.(event);
    if (event.defaultPrevented || event.key !== "ArrowDown") return;
    event.preventDefault();
    hover.show(event.currentTarget, true);
  };
  const preview = hover.render(<ResourceQuotation item={item} />);
  return <>
    {href ? <a className={cx(styles.citation, className)} href={href} aria-label={`open citation ${ordinal}`}
      aria-haspopup={menu?.more["aria-haspopup"] ?? "dialog"} data-workspace-rich-target="true" data-pane-find-exclude="true" {...trigger}
      onKeyDown={(event) => { key(event); if (!event.defaultPrevented) activateTargetLink({ event, runtime, target: { href, labelHint: item.label } }); }}
      onClick={(event) => activateTargetLink({ event, runtime, target: { href, labelHint: item.label } })}>{ordinal}</a>
      : <button type="button" className={cx(styles.citation, className)} aria-label={`preview citation ${ordinal}`}
        aria-haspopup="dialog" data-pane-find-exclude="true" {...trigger}
        onKeyDown={key}
        onClick={(event) => hover.show(event.currentTarget, true)}>{ordinal}</button>}
    {preview}
  </>;
}
