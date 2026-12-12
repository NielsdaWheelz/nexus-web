"use client";
import {itemLinkSource} from "@/lib/resourceGraph/links";
import { excerptTextParts } from "@nexus/authored/excerpt";

import { useCallback, useRef, type ReactNode } from "react";
import Glyphs, { feedRowGlyphs, mediaRowGlyphs } from "@/components/menus/Glyphs";
import { useThingMenu } from "@/components/menus/useThingMenu";
import Artwork, { remoteArtwork } from "@/components/ui/Artwork";
import ResourceRow from "@/components/ui/ResourceRow";
import OverflowMenuButton from "@/components/ui/OverflowMenuButton";
import type { FeedActionSubject } from "@/lib/feeds/actionFacts";
import type { Schema } from "@/lib/api/wire";
import MediaIdentity, { MediaFacts } from "@/components/media/MediaIdentity";
import { useMediaRevalidate, useMediaSummaries } from "@/lib/media/MediaSummaryProvider";
import { useResolvedResourceItem } from "@/lib/media/mediaSummary";
import { canonicalFeedThing, type Subject } from "@/lib/menus/subject";
import { resourceMetadata } from "@/lib/resources/metadata";
import type { ResourceItem } from "@/lib/resources/items";
import { usePaneRuntime } from "@/lib/panes/paneRuntime";
import { assertNever } from "@/lib/assertNever";
import { parseResourceRef } from "@/lib/resourceGraph/resourceRef";
import { itemMediaKind, resourceType, resourceTypeName } from "@/lib/resources/type";
import { ExcerptText, type ResourceMatch } from "./ResourceBody";
import IndexBibliography from "./IndexBibliography";
import ResourceMetadata from "./ResourceMetadata";
import { ResourceIndexTitle } from "./ResourceType";
import styles from "./ResourceIndexRow.module.css";

type MatchMethod = Parameters<typeof resourceMetadata>[0]["matchMethod"];

export default function ResourceIndexRow({
  item: supplied, occurrenceKey, excerpt, match = null, matchMethod = null,
  occurrenceLabel, podcastSubject, actionOwner, revalidateFeeds, revalidateSearch, afterRemoval,
}: {
  podcastSubject?: FeedActionSubject;
  actionOwner: Schema<"SearchResourceOut">["action_owner"];
  revalidateFeeds: () => void;
  revalidateSearch: () => void;
  afterRemoval?: () => HTMLElement | null;
  item: ResourceItem;
  occurrenceKey: string;
  excerpt: ReactNode;
  match?: ResourceMatch | null;
  matchMethod?: MatchMethod;
  occurrenceLabel?: string;
}) {
  const pane = usePaneRuntime();
  const revalidate = useMediaRevalidate();
  const item = useResolvedResourceItem(supplied);
  const seededOwner = actionOwner?.kind === "Media" ? actionOwner.summary : null;
  const retainedOwner = useMediaSummaries(seededOwner ? [seededOwner] : []);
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
  const feed = podcastSubject ? canonicalFeedThing(podcastSubject) : null;
  const ownerMedia = seededOwner === null ? summary : retainedOwner.resolve(seededOwner);
  const library = actionOwner?.kind === "Library" && !item.missing
    && item.action_ref === `library:${actionOwner.library.id}` ? actionOwner.library : null;
  const message = actionOwner?.kind === "Message" && !item.missing ? actionOwner : null;
  const subject: Subject = {
    head: { title: ownerMedia?.title ?? library?.name ?? title, byline: (summary?.contributors ?? contributors).map(credit => credit.credited_name).join(", "),
      cover: remoteArtwork(summary?.show?.image_url ?? (body.kind === "named" ? body.image_url : null)) },
    thing: ownerMedia ? { kind: "Media", summary: ownerMedia, href: `/media/${ownerMedia.media_id}`,
      playbackSource: null, knownDescriptor: null }
      : library ? { kind: "Library", library } : message ? { kind: "Message", ref: item.action_ref, turn: message, retry: "Navigate" } : feed ?? { kind: "Ref" },
    open: pane && href ? { originPaneId: pane.paneId, target: { href, labelHint: item.label } } : null,
    link: itemLinkSource(item), here: [],
    revalidate: seededOwner ? retainedOwner.retry
      : summary ? () => revalidate([summary.media_id]) : library || message ? revalidateSearch : feed ? revalidateFeeds : () => {},
  };
  const hasMenu = subject.thing.kind !== "Ref" || subject.open !== null || subject.link !== null;
  const { thing, more } = useThingMenu(() => subject, { returnFocus: () => returnFocus() ?? afterRemoval?.() ?? null });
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
    controls={hasMenu && <>
      <Glyphs subject={subject} show={ownerMedia ? mediaRowGlyphs : feedRowGlyphs} returnFocus={returnFocus} />
      <OverflowMenuButton {...more} ref={setMore} data-row-actions-control="" aria-label={menuLabel} />
      {attention && <span className={styles.attentionMark} aria-hidden="true">!</span>}
    </>}
    rootProps={{ ...(hasMenu ? thing : {}), "data-resource-ref": item.ref, "data-collection-row-id": occurrenceKey }}
  />;
}
