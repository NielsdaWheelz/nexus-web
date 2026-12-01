"use client";

// Only opened references read their complete targets, in authored order and at
// the map's publication identity. Source activation/reader.inspect holds the
// departure; this disclosure neither adopts a reading place nor writes progress.
import { useContext, useId, useLayoutEffect, useRef, type ReactNode } from "react";
import HtmlRenderer from "@/components/HtmlRenderer";
import { useOutcome } from "@/components/feedback/Feedback";
import { useActiveRegion } from "@/components/feedback/stage";
import { Fact, Failed } from "@/components/feedback/Fact";
import { Ruling } from "@/components/feedback/Ruling";
import Button from "@/components/ui/Button";
import { assertNever } from "@/lib/assertNever";
import { EditionOverlay } from "@/lib/offline/EditionOverlay";
import { editionHtml, readEdition } from "@/lib/offline/readerEdition";
import { apiFetch, isApiError } from "@/lib/api/client";
import { usePaneFreeServerValue } from "@/lib/api/serverState";
import type { ApiJson, Schema } from "@/lib/api/wire";
import type { Reader } from "@/lib/documentReader/runtime";
import { sourceTarget } from "@/lib/documentReader/model";
import { readerLinkTarget } from "@/lib/documentReader/text/linkTarget";
import type { ReaderDestination } from "@/lib/documentReader/location";
import { activateReaderDestination } from "@/lib/documentReader/navigation";
import { workspaceTargetActivationIntent, type TargetActivationEvent } from "@/lib/ui/targetActivation";
import { usePaneRuntime } from "@/lib/panes/paneRuntime";
import { activateTargetAnchor, activateTargetLink } from "@/lib/panes/targetLinkActivation";
import { parseResourceRef } from "@/lib/resourceGraph/resourceRef";
import ResourceOutlineList from "@/components/resources/ResourceOutlineList";
import { ResourceOutlineSourceRow } from "@/components/resources/ResourceOutlineRow";
import { readerDestinationHref } from "../hostedReader";
import type { EvidenceOpenRequest } from "./EvidenceRow";
import styles from "./EvidencePane.module.css";

export default function SourceNote({ occurrenceKey, reference, mediaId, identity, openRequest, reader, onContentChanged, disclosureKey, open, onOpenChange }: {
  readonly occurrenceKey: string;
  readonly disclosureKey: string;
  readonly open: boolean;
  readonly onOpenChange: (key: string, open: boolean) => void;
  readonly reference: Schema<"ReaderEvidenceSourceReferenceOut">;
  readonly mediaId: string;
  readonly identity: string;
  readonly openRequest: EvidenceOpenRequest | null;
  readonly reader: Reader;
  readonly onContentChanged: () => void;
}) {
  const expanded = open || openRequest?.isCurrent() === true;
  const button = useRef<HTMLButtonElement>(null);
  const details = useRef<HTMLDivElement>(null);
  const id = useId();
  // The shell commits before the row acknowledges; retirement leaves it open.
  useLayoutEffect(() => { if (openRequest?.isCurrent() && !open) onOpenChange(disclosureKey, true); }, [disclosureKey, onOpenChange, open, openRequest]);
  const label = reference.location_label;
  return <>
    <Button ref={button} aria-expanded={expanded} aria-controls={expanded ? id : undefined}
      data-resource-primary onClick={() => {
        if (expanded && details.current?.contains(document.activeElement)) button.current?.focus({ preventScroll: true });
        onOpenChange(disclosureKey, !expanded);
      }}>source text{label ? ` · ${label}` : ""}</Button>
    {expanded ? <div ref={details} id={id} className={styles.sourceTargets}>
      <SourceNoteDetail occurrenceKey={occurrenceKey} referenceRef={reference.resource_ref} mediaId={mediaId} identity={identity} reader={reader} onContentChanged={onContentChanged} />
    </div> : null}
  </>;
}

function SourceNoteDetail({ occurrenceKey, referenceRef, mediaId, identity, reader, onContentChanged }: {
  readonly occurrenceKey: string;
  readonly referenceRef: string;
  readonly mediaId: string;
  readonly identity: string;
  readonly reader: Reader;
  readonly onContentChanged: () => void;
}) {
  const runtime = usePaneRuntime();
  const item = parseResourceRef(referenceRef);
  if (item?.scheme !== "reader_apparatus_item") throw new Error("Source note needs its apparatus resource");
  const overlay = useContext(EditionOverlay);
  const detail = usePaneFreeServerValue({
    key: `reader-apparatus:${mediaId}:${item.id}:${identity}:${overlay?.id ?? "live"}`,
    edition: overlay !== null,
    stale: overlay?.manifest.overlay ?? "",
    load: async (signal) => {
      try {
        const path = `/api/media/${mediaId}/reader-apparatus/${item.id}?expected_identity=${encodeURIComponent(identity)}` as const;
        const { data } = overlay
          ? await readEdition<ApiJson<"/media/{media_id}/reader-apparatus/{item_id}", "get">>(overlay, "apparatus", signal, path)
          : await apiFetch<ApiJson<"/media/{media_id}/reader-apparatus/{item_id}", "get">>(path, { signal });
        return data;
      } catch (error) {
        if (!signal.aborted && isApiError(error) && error.code === "E_READER_CONTENT_CHANGED") onContentChanged();
        throw error;
      }
    },
  });
  const speak = useActiveRegion();
  if (detail.status === "loading") return <Ruling />;
  if (detail.error?.code === "E_READER_CONTENT_CHANGED") return <Fact line={{ fact: "the text changed." }} speak={speak}
    verbs={[{ label: "retry", commandKey: "RereadConnections", run: onContentChanged }]} />;
  if (detail.status === "failed") return <Failed error={detail.error} noun="note details" retry={{ run: detail.refetch, busy: detail.retrying }} />;
  if (!detail.data.targets.length) return <Fact line={{ fact: "couldn’t find where this note points." }} speak={speak} />;
  return <ResourceOutlineList scope={`reader-source:${referenceRef}`} ariaLabel="source targets">{detail.data.targets.map((target) => {
    const { content, item } = target;
    let body: ReactNode;
    switch (content.kind) {
      case "Html": body = <HtmlRenderer htmlSanitized={overlay ? editionHtml(content.html_sanitized, overlay) : content.html_sanitized} />; break;
      case "Text": body = <div className={styles.text}>{content.text}</div>; break;
      case "Unavailable": body = <p className={styles.text}>this text isn’t available.</p>; break;
      default: return assertNever(content);
    }
    const { activation } = item;
    const href = activation.kind === "route" ? activation.href : null;
    const locator = target.resolution.kind === "Resolved" ? target.resolution.anchor.locator : null;
    const unit = locator && "fragment_id" in locator ? locator.fragment_id : null;
    return <ResourceOutlineSourceRow incoming={null} key={item.ref} item={item} identity={identity} occurrenceKey={`${occurrenceKey}/source:${item.ref}`}
      linkSource={{ref: item.ref, label: item.label, passage: {revision: item.link_revision, readingMediaId: mediaId}}}
      resourceDetails={<div className={styles.sourceActions}>
        {href ? <a className={styles.sourceLink} href={href} data-workspace-rich-target="true"
          onClick={(event) => activateTargetLink({ event, runtime, target: { href, labelHint: item.label } })}
          onKeyDown={(event) => activateTargetLink({ event, runtime, target: { href, labelHint: item.label } })}>view in source</a>
          : <span className={styles.quiet}>{activation.unavailable_reason === "source_unavailable" ? "source unavailable" : "location unavailable"}</span>}
      </div>}><SourceContent reader={reader} mediaId={mediaId} identity={identity} unit={unit}>{body}</SourceContent></ResourceOutlineSourceRow>;
  })}</ResourceOutlineList>;
}

function SourceContent({ reader, mediaId, identity, unit, children }: { reader: Reader; mediaId: string; identity: string; unit: string | null; children: ReactNode }) {
  const runtime = usePaneRuntime();
  const root = useRef<HTMLDivElement>(null);
  const destinations = useRef(new WeakMap<HTMLAnchorElement, { readonly destination: ReaderDestination | null; readonly href: string | null }>());
  const { say } = useOutcome();
  useLayoutEffect(() => {
    const bound = destinations.current;
    const changed: { anchor: HTMLAnchorElement; href: string; rich: string | null; role: string | null; tabIndex: string | null }[] = [];
    for (const anchor of root.current!.querySelectorAll<HTMLAnchorElement>("a[href]")) {
      const target = readerLinkTarget(anchor);
      if (!target) continue;
      const canonicalUnit = target.kind === "point" ? target.point.unit : target.unit;
      const current = reader.getState().document;
      const mounted = current.status === "ready" && current.doc.kind === "text" ? current.doc.units.find((candidate) =>
        candidate.xPost?.owner?.fragment_id === canonicalUnit && current.doc.identity === identity ||
        candidate.id === canonicalUnit && current.doc.identity === identity) : null;
      const mapped = mounted ? target.kind === "point" ? { ...target, point: { ...target.point, unit: mounted.id } } : { ...target, unit: mounted.id } : null;
      const portable = mapped !== null && current.status === "ready" ? sourceTarget(current.doc,mapped) : null;
      const destination: ReaderDestination | null = portable !== null && current.status === "ready" ? {
        source_identity: current.doc.identity, target: portable,
      } : null;
      changed.push({ anchor, href: anchor.getAttribute("href")!, rich: anchor.getAttribute("data-workspace-rich-target"), role: anchor.getAttribute("role"), tabIndex: anchor.getAttribute("tabindex") });
      anchor.setAttribute("data-workspace-rich-target", "true");
      const href = destination ? reader.navigation?.href(destination) : readerDestinationHref(mediaId, { source_identity: identity, target });
      bound.set(anchor, { destination, href: href ?? null });
      if (href) anchor.setAttribute("href", href);
      else if (reader.navigation) {
        anchor.removeAttribute("href");
        anchor.setAttribute("role", "link");
        anchor.setAttribute("tabindex", "0");
      }
    }
    return () => { for (const { anchor, href, rich, role, tabIndex } of changed) {
      anchor.setAttribute("href", href);
      if (rich === null) anchor.removeAttribute("data-workspace-rich-target"); else anchor.setAttribute("data-workspace-rich-target", rich);
      if (role === null) anchor.removeAttribute("role"); else anchor.setAttribute("role", role);
      if (tabIndex === null) anchor.removeAttribute("tabindex"); else anchor.setAttribute("tabindex", tabIndex);
      bound.delete(anchor);
    } };
  }, [children, identity, mediaId, reader, unit]);
  const activate = (event: TargetActivationEvent & { target: EventTarget | null }) => {
    const anchor = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a") : null;
    if (!anchor) return;
    const binding = destinations.current.get(anchor);
    if (binding?.destination) activateReaderDestination(reader, binding.destination, event, undefined, anchor.hasAttribute("href") ? "native" : "activate");
    else if (binding?.href) activateTargetLink({ event, runtime, target: { href: binding.href } });
    else if (binding) {
      const activation = workspaceTargetActivationIntent(event, "activate");
      if (activation.kind !== "Unowned") { event.preventDefault(); if (activation.kind === "Open") say({ fact: "this link is too long to open." }); }
    } else activateTargetAnchor({ event, runtime, anchor });
  };
  return <div ref={root} data-reader-unit={unit ?? undefined} onClick={activate} onKeyDown={activate}>
    {children}
  </div>;
}
