"use client";

import type { ComponentProps, MouseEvent } from "react";
import type { PassageDoor } from "@/components/resources/Passage";
import type { Schema } from "@/lib/api/wire";
import { usePaneRuntime } from "@/lib/panes/paneRuntime";
import { activateTargetLink } from "@/lib/panes/targetLinkActivation";
import { parseResourceRef, resourceTypeLabel } from "@/lib/resourceGraph/resourceRef";
import { suppressSelectionActivation, type TargetActivationEvent } from "@/lib/ui/targetActivation";

type Reference = Schema<"ReferenceAttachmentIn">["reference"] | Schema<"AttachmentOut">["reference"];
type Trigger = Pick<ComponentProps<"a">, "onPointerEnter" | "onPointerLeave" | "onPointerDown" | "onFocus" | "onBlur" | "onKeyDown" | "aria-label" | "aria-haspopup">;

/** Inline markers and resolved figures share source-follow/fork intent. */
export function useLiveReferenceLink({ reference, item }: {
  reference: Reference; item: Schema<"ResourceItemOut"> | null;
}) {
  const runtime = usePaneRuntime();
  if (!item || item.missing) return null;
  const annotation = reference.field === "annotation";
  const href = annotation ? `/highlights/${parseResourceRef(reference.resource_ref)!.id}#annotation` : item.activation.href;
  if (href === null) return null;
  const door: PassageDoor | null = annotation || item.activation.kind === "route" ? {
    target: { href, labelHint: item.label },
    entry: reference.locator === null ? undefined : {
      kind: "InspectSource", purpose: "Open",
      target: { kind: "live_reference", reference: { ...reference, quote: "quote" in reference ? reference.quote : null } },
    },
  } : null;
  const open = (event: TargetActivationEvent) => {
    if (door) activateTargetLink({ event, runtime, ...door });
  };
  return { door, link: {
    href, onKeyDown: open, "data-workspace-rich-target": "true", onClick: (event: MouseEvent<HTMLAnchorElement>) => {
      if (!suppressSelectionActivation(event)) open(event);
    },
  } };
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
export default function LiveReference({ reference, item, locationAvailable = true, label, trigger }: {
  reference: Reference; item: Schema<"ResourceItemOut"> | null; locationAvailable?: boolean; label?: string; trigger?: Trigger;
}) {
  const link = useLiveReferenceLink({ reference, item })?.link;
  const unavailable = referenceStatus({ reference, item, locationAvailable });
  if (!item || item.missing) {
    return <span>{label ? <>{label}<span className="sr-only"> · {unavailable}</span></> : unavailable}</span>;
  }
  return <span>{link ? <a {...link} {...trigger} onKeyDown={event => {
    trigger?.onKeyDown?.(event);
    if (!event.defaultPrevented) link.onKeyDown(event);
  }}>{label ?? item.label}</a> : <span>{label ?? item.label}</span>}
    {unavailable ? <span className={label ? "sr-only" : undefined}> · {unavailable}</span> : null}</span>;
}

export function RetrievalReference({ retrieval, label, trigger }: { retrieval: Schema<"TrustRetrievalOut"> | Schema<"ChatCitationOut">; label?: string; trigger?: Trigger }) {
  return retrieval.target.kind === "url" ? <a href={retrieval.target.url} {...trigger} onClick={suppressSelectionActivation}>{label ?? new URL(retrieval.target.url).hostname}</a>
    : <LiveReference reference={retrieval.target.reference} item={retrieval.item} locationAvailable={retrieval.location_available} label={label} trigger={trigger} />;
}
