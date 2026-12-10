"use client";
import {itemLinkSource} from "@/lib/resourceGraph/links";
import { excerptTextParts } from "@nexus/authored/excerpt";

import { useCallback, useRef, type ReactNode } from "react";
import Glyphs, { mediaRowGlyphs } from "@/components/menus/Glyphs";
import { useThingMenu } from "@/components/menus/useThingMenu";
import Artwork, { remoteArtwork } from "@/components/ui/Artwork";
import ResourceRow from "@/components/ui/ResourceRow";
import OverflowMenuButton from "@/components/ui/OverflowMenuButton";
import ResourceActions from "@/components/resources/ResourceActions";
import type { FeedActionSubject } from "@/lib/actions/inlineActions";
import MediaIdentity, { MediaFacts } from "@/components/media/MediaIdentity";
import { useMediaRevalidate } from "@/lib/media/MediaSummaryProvider";
import { useResolvedResourceItem } from "@/lib/media/mediaSummary";
import type { Subject } from "@/lib/menus/subject";
import { resourceMetadata } from "@/lib/resources/metadata";
import type { ResourceItem } from "@/lib/resources/items";
import { usePaneRuntime } from "@/lib/panes/paneRuntime";
import { paneForkLink } from "@/lib/panes/paneForkLink";
import { useTouchCapable } from "@/lib/renderEnvironment/provider";
import { assertNever } from "@/lib/assertNever";
import { assumeCanonicalResourceRef } from "@/lib/sharing/targets";
import { parseResourceRef } from "@/lib/resourceGraph/resourceRef";
import { itemMediaKind, resourceType, resourceTypeName } from "@/lib/resources/type";
import { ExcerptText, type ResourceMatch } from "./ResourceBody";
import IndexBibliography from "./IndexBibliography";
import ResourceMetadata from "./ResourceMetadata";
import ContextualActionMenu from "./ContextualActionMenu";
import { ResourceIndexTitle } from "./ResourceType";
import styles from "./ResourceIndexRow.module.css";

type MatchMethod = Parameters<typeof resourceMetadata>[0]["matchMethod"];

export default function ResourceIndexRow({
  item: supplied, occurrenceKey, excerpt, match = null, matchMethod = null,
  occurrenceLabel, podcastSubject, afterRemoval,
}: {
  podcastSubject?: FeedActionSubject;
  afterRemoval?: () => HTMLElement | null;
  item: ResourceItem;
  occurrenceKey: string;
  excerpt: ReactNode;
  match?: ResourceMatch | null;
  matchMethod?: MatchMethod;
  occurrenceLabel?: string;
}) {
  const pane = usePaneRuntime();
  const touch = useTouchCapable();
  const revalidate = useMediaRevalidate();
  const item = useResolvedResourceItem(supplied);
  const parsed = parseResourceRef(item.ref);
  // justify-defect: canonical row identity must satisfy the resource-ref grammar.
  if (parsed === null) throw new Error(`Invalid canonical resource index ref: ${item.ref}`);
  if (podcastSubject !== undefined && (podcastSubject.target.kind !== "Canonical" || item.ref !== `${podcastSubject.feedKind === "podcast" ? "podcast" : "feed"}:${podcastSubject.target.feed_id}` || item.preview.body.kind !== "named" || item.missing))
    throw new Error("feed action subject does not match the live resource ref");
  const body = item.preview.body;
  const source = item.preview.source;
  const metadata = resourceMetadata({ item, matchMethod, occurrenceLabel });
  const summary = body.kind === "media" ? body.media_summary : null;
  const titleRef = useRef<HTMLAnchorElement>(null);
  const moreRef = useRef<HTMLButtonElement>(null);
  const setMore = useCallback((node: HTMLButtonElement | null) => { moreRef.current = node; }, []);
  const returnFocus = () => moreRef.current?.isConnected && moreRef.current.getClientRects().length ? moreRef.current : titleRef.current;
  const actionFocus = { get trigger() { return moreRef.current; }, returnFocus, afterRemoval: afterRemoval ?? returnFocus };
  const type = resourceType(parsed.scheme, itemMediaKind(item));
  const typeLabel = resourceTypeName(type);
  let title: string;
  let titleProvidesType = false;
  switch (body.kind) {
    case "media": title = body.media_summary.title; break;
    case "named": title = body.title || "untitled"; break;
    case "images": title = body.count === 1 ? "image" : `${body.count} images`; break;
    case "passage":
    case "prose": {
      const literal = body.kind === "passage" ? (body.excerpt.kind === "content" ? excerptTextParts(body.excerpt.body).exact : "table excerpt") : body.excerpt.text;
      if (source?.title?.trim()) title = source.title.trim();
      else if (literal.startsWith(item.label)) {
        title = typeLabel;
        titleProvidesType = true;
      } else {
        title = item.label;
        // The API supplies a type-only label for an empty prose note.
        titleProvidesType = body.kind === "prose" && !literal && parsed.scheme === "note_block";
      }
      break;
    }
    case "reference": title = item.label; break;
    default: assertNever(body);
  }
  const needsKind = body.kind !== "media" && body.kind !== "named";
  const titleLocation = needsKind && source?.title?.trim() ? source.location_label : null;
  const titleMatch = match?.excerpt.text === title ? match : null;
  const accessibleTitle = [titleMatch?.excerpt.truncated_before ? "earlier text omitted" : null,
    title, titleMatch?.excerpt.truncated_after ? "later text omitted" : null].filter(Boolean).join(" ");
  const titleLabel = `${titleProvidesType ? "" : `${typeLabel}: `}${accessibleTitle}${titleLocation ? `, ${titleLocation}` : ""}`;
  const parts: typeof metadata.parts = parsed.scheme !== "note_block" ? metadata.parts.filter(part => part.key !== "identity")
    : needsKind ? [{ kind: "text", key: "identity", text: metadata.identity, href: null, date: null }, ...metadata.parts.filter(part => part.key !== "identity")] : metadata.parts;
  const artwork = parsed.scheme === "podcast" && body.kind === "named" && !item.missing
    ? <Artwork title={item.label} source={remoteArtwork(body.image_url)} size={44} /> : undefined;
  const contributors = source?.contributors ?? (body.kind === "named" ? body.contributors : null) ?? [];
  const href = item.activation.href;
  const stored: Subject | null = summary && href ? {
    head: { title, byline: summary.contributors.map(credit => credit.credited_name).join(", "),
      cover: remoteArtwork(summary.show?.image_url ?? null) },
    thing: { kind: "Media", summary, href, playbackSource: null, knownDescriptor: null },
    open: pane ? { originPaneId: pane.paneId, target: { href, labelHint: item.label } } : null,
    link: itemLinkSource(item), here: [], revalidate: () => revalidate([summary.media_id]),
  } : null;
  const { thing, more } = useThingMenu(() => stored, { returnFocus: () => returnFocus() ?? afterRemoval?.() ?? null });
  const unavailable = item.missing || item.activation.kind === "none";
  const attention = summary?.processing_status === "failed" ? "couldn’t process this. see its metadata." : null;
  const menuLabel = `more actions for ${item.label}${attention ? `: ${attention}` : ""}`;
  const rowMetadata = <span className={styles.metadata}>
    {unavailable ? <span className={styles.reason}>{item.missing ? "resource unavailable" : "can’t open here"}</span> : null}
    {summary ? <MediaIdentity subject={{ kind: "Stored", summary }} returnFocus={returnFocus} /> : <IndexBibliography show={null} contributors={contributors} originalPublishedDate={null} returnFocus={returnFocus} />}
    {parts.length ? <span className={styles.context}><ResourceMetadata parts={parts} linkSource={true} /></span> : null}
  </span>;
  return <ResourceRow
    primary={item.activation.href ? { kind: "link", href: item.activation.href, label: titleLabel, paneLabelHint: item.label,
      ref: titleRef,
    } : { kind: "static" }}
    leadingVisual={artwork}
    title={<ResourceIndexTitle type={type} hasArtwork={artwork !== undefined}>
      {!item.activation.href && !titleProvidesType ? <span className={`sr-only ${styles.accessibleContext}`} dir="ltr">{typeLabel}: </span> : null}
      {titleMatch !== null ? <ExcerptText excerpt={titleMatch.excerpt} match={titleMatch} /> : title}
      {!item.activation.href && titleLocation ? <span className={`sr-only ${styles.accessibleContext}`}>{`, ${titleLocation}`}</span> : null}
    </ResourceIndexTitle>}
    content={{ kind: "Search", metadata: rowMetadata, facts: summary ? <MediaFacts summary={summary} /> : null, excerpt }}
    controls={stored ? <>
      <Glyphs subject={stored} show={mediaRowGlyphs} returnFocus={returnFocus} />
      <OverflowMenuButton {...more} ref={setMore} data-row-actions-control="" aria-label={menuLabel} />
      {attention && <span className={styles.attentionMark} aria-hidden="true">!</span>}
    </> : <>
      {podcastSubject && <ResourceActions subject={{ kind: "Feed", subject: podcastSubject }} density="Row"
        returnFocus={returnFocus} afterRemoval={actionFocus.afterRemoval} />}
      <ContextualActionMenu title={item.label} subjectKey={occurrenceKey} sections={[]}
        triggerRef={setMore} actionFocus={actionFocus} triggerAttributes={{ "data-row-actions-control": "" }}
        linkSource={itemLinkSource(item)} resourceRef={assumeCanonicalResourceRef(item.action_ref)} navigation={{
          key: `${occurrenceKey}:${JSON.stringify(item.activation)}`,
          fork: touch && pane && item.activation.kind === "route" && item.activation.href !== null
            ? paneForkLink({ runtime: pane, target: { href: item.activation.href, labelHint: item.label }, disabledReason: null }) : null,
        }}
        showSourceSubject={item.action_ref !== item.ref} label={menuLabel}
        renderTrigger={(props) => <>
          <OverflowMenuButton {...props} title={attention ? menuLabel : undefined} />
          {attention ? <span className={styles.attentionMark} aria-hidden="true">!</span> : null}
        </>}
      />
    </>}
    rootProps={{ ...(stored ? thing : {}), "data-resource-ref": item.ref, "data-collection-row-id": occurrenceKey }}
  />;
}
