"use client";

import type { ComponentProps, KeyboardEvent, MouseEvent } from "react";
import { useReadingReferenceMenu } from "@/components/resources/useReadingReferenceMenu";
import type { Schema } from "@/lib/api/wire";
import type { OpenTarget } from "@/lib/menus/subject";
import { usePaneRuntime } from "@/lib/panes/paneRuntime";
import { activateTargetLink, workspaceTargetHref } from "@/lib/panes/targetLinkActivation";
import { parseResourceRef, resourceTypeLabel } from "@/lib/resourceGraph/resourceRef";
import { suppressSelectionActivation, type TargetActivationEvent } from "@/lib/ui/targetActivation";
import type { WorkspacePaneEntry } from "@/lib/workspace/targetActivation";
import styles from "@/components/ui/ReaderCitation.module.css";

type Reference = Schema<"ReferenceAttachmentIn">["reference"] | Schema<"AttachmentOut">["reference"];
type Trigger = Pick<ComponentProps<"a">, "onPointerEnter" | "onPointerLeave" | "onPointerDown" | "onFocus" | "onBlur" | "onKeyDown" | "aria-label" | "aria-haspopup">;

/** Inline markers and resolved figures share source-follow/fork intent. */
export function useLiveReferenceLink({ reference, item, revalidate }: {
  reference: Reference; item: Schema<"ResourceItemOut"> | null; revalidate?: () => void;
}) {
  const runtime = usePaneRuntime();
  const annotation = reference.field === "annotation";
  const href = !item || item.missing ? null
    : annotation ? `/highlights/${parseResourceRef(reference.resource_ref)!.id}#annotation` : item.activation.href;
  const routes = annotation || item?.activation.kind === "route";
  const entry: WorkspacePaneEntry = { kind: "InspectSource", target: {
    kind: "live_reference", reference: { ...reference, quote: "quote" in reference ? reference.quote : null },
  }, purpose: "Open" };
  const paneHref = routes ? workspaceTargetHref(href) : null;
  const target: OpenTarget | null = runtime && paneHref && item
    ? { originPaneId: runtime.paneId, target: { href: paneHref, labelHint: item.label }, entry }
    : href !== null && item?.activation.kind === "external" ? { kind: "External", href } : null;
  const menu = useReadingReferenceMenu(item, target, item?.label ?? "source", revalidate);
  if (!item || href === null) return { link: null, menu };
  const open = (event: TargetActivationEvent) => {
    if (routes) activateTargetLink({ event, runtime, target: { href, labelHint: item.label }, entry });
  };
  const link = { ...menu?.thing, href, "data-workspace-rich-target": "true",
    "aria-haspopup": menu?.more["aria-haspopup"],
    onKeyDown(event: KeyboardEvent<HTMLAnchorElement>) {
      menu?.thing.onKeyDown?.(event);
      if (!event.defaultPrevented) open(event);
    },
    onClick: (event: MouseEvent<HTMLAnchorElement>) => {
    if (!suppressSelectionActivation(event)) open(event);
  } };
  return { link, menu };
}

function unavailableReferenceLabel(reference: Reference): string {
  if (reference.field === "annotation") return "annotation unavailable";
  const scheme = parseResourceRef(reference.resource_ref)?.scheme;
  const kind = scheme === "message" ? "message" : scheme ? resourceTypeLabel(scheme) : "source";
  return `${kind} unavailable`;
}

/** Saved words survive failed places; only text places compare the current words. */
export function referenceStatus({ reference, item, locationAvailable }: {
  reference: Reference; item: Schema<"ResourceItemOut"> | null; locationAvailable: boolean;
}): string | null {
  if (!item || item.missing || item.activation.unavailable_reason === "source_unavailable") return unavailableReferenceLabel(reference);
  if (locationAvailable && item.activation.unavailable_reason !== "location_unavailable") return null;
  if (!("quote" in reference) || reference.quote === null) return "selected passage unavailable";
  const locator = reference.locator;
  return locator?.kind === "WebTextOffsets" || locator?.kind === "EpubTextOffsets" || locator?.kind === "TranscriptTextOffsets" || locator?.kind === "TextOffsets"
    ? "source changed since quoted" : null;
}

/** Labels hydrate from the current resource; unavailable citations retain their marker. */
export default function LiveReference({ reference, item, locationAvailable = true, label, trigger, revalidate }: {
  reference: Reference; item: Schema<"ResourceItemOut"> | null; locationAvailable?: boolean; label?: string; trigger?: Trigger;
  revalidate?: () => void;
}) {
  const { link, menu } = useLiveReferenceLink({ reference, item, revalidate });
  const unavailable = referenceStatus({ reference, item, locationAvailable });
  if (!item || item.missing) {
    return <span>{label ? <>{label}<span className="sr-only"> · {unavailable}</span></> : unavailable}</span>;
  }
  return <span>{link ? <a {...trigger} {...link} onPointerDown={event => {
    trigger?.onPointerDown?.(event);
    link.onPointerDown?.(event);
  }} onKeyDown={event => {
    trigger?.onKeyDown?.(event);
    if (!event.defaultPrevented) link.onKeyDown(event);
  }} aria-haspopup={link["aria-haspopup"] ?? trigger?.["aria-haspopup"]}>{label ?? item.label}</a>
    : menu ? <button type="button" className={`${styles.citation} ${styles.inline}`} {...menu.more} aria-label={trigger?.["aria-label"]}
      onContextMenu={menu.thing.onContextMenu} onKeyDown={event => {
        menu.thing.onKeyDown?.(event);
        if (!event.defaultPrevented) menu.more.onKeyDown?.(event);
      }}>{label ?? item.label}</button>
    : <span>{label ?? item.label}</span>}
    {unavailable ? <span className={label ? "sr-only" : undefined}> · {unavailable}</span> : null}</span>;
}

export function RetrievalReference({ retrieval, label, trigger, revalidate }: {
  retrieval: Schema<"TrustRetrievalOut"> | Schema<"ChatCitationOut">; label?: string; trigger?: Trigger; revalidate?: () => void;
}) {
  return retrieval.target.kind === "url" ? <a href={retrieval.target.url} {...trigger} onClick={suppressSelectionActivation}>{label ?? new URL(retrieval.target.url).hostname}</a>
    : <LiveReference reference={retrieval.target.reference} item={retrieval.item} locationAvailable={retrieval.location_available}
      label={label} trigger={trigger} revalidate={revalidate} />;
}
