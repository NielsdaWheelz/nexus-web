"use client";

import { useCallback, useRef, type AnimationEventHandler, type ComponentProps, type ReactNode } from "react";
import { useThingMenu } from "@/components/menus/useThingMenu";
import { useSortableContact } from "@/components/sortable/SortableList";
import Glyphs, { feedRowGlyphs, mediaRowGlyphs } from "@/components/menus/Glyphs";
import { usePlaybackSource } from "@/lib/actions/playbackSource";
import { useMediaRevalidate } from "@/lib/media/MediaSummaryProvider";
import type { HereRow, Subject } from "@/lib/menus/subject";
import { directLinkSource } from "@/lib/resourceGraph/links";
import ResourceActions from "@/components/resources/ResourceActions";
import { ResourceIndexTitle } from "@/components/resources/ResourceType";
import ExternalMediaMenu from "@/components/media/ExternalMediaMenu";
import MediaIdentity, { MediaFacts } from "@/components/media/MediaIdentity";
import { usePaneRuntime } from "@/lib/panes/paneRuntime";
import { findPaneCollectionRowFocusTarget } from "@/lib/workspace/paneDom";
import IndexBibliography from "@/components/resources/IndexBibliography";
import EmphasisSegments from "@/components/ui/EmphasisSegments";
import OverflowMenuButton from "@/components/ui/OverflowMenuButton";
import ResourceRow from "@/components/ui/ResourceRow";
import ResourceCell from "@/components/ui/ResourceCell";
import Artwork, { remoteArtwork } from "@/components/ui/Artwork";
import type { CollectionContext, CollectionRowView } from "@/lib/collections/types";
import { assertNever } from "@/lib/assertNever";
import { useActionFocusRecovery } from "@/lib/ui/useActionFocusRecovery";
import { mediaSubjectKind } from "@/lib/media/mediaSummary";
import { parseResourceRef } from "@/lib/resourceGraph/resourceRef";
import { resourceType, resourceTypeName } from "@/lib/resources/type";
import styles from "./CollectionRow.module.css";

function renderContext(context: CollectionContext): ReactNode {
  switch (context.kind) {
    case "Snippet": return <EmphasisSegments segments={context.segments} emphasisClassName={styles.mark} />;
    case "Text": return context.text;
    default: return assertNever(context, "Unsupported collection context");
  }
}

/**
 * Collection semantics compose the shared row or cover cell. Occurrence commands
 * retain their authority; only explicitly menu-owned shortcuts demote. Attention
 * names the existing details/recovery destination on the surviving more control.
 */
export default function CollectionRow({
  row, as = "li", primaryControl, occurrenceActions, afterRemoval, rowActionsAvailable = true,
  listPosition, containingPodcastId = null, className, onAnimationEnd, layout = "Rows",
}: {
  readonly row: CollectionRowView;
  readonly as?: "li" | "div";
  readonly primaryControl?: ReactNode;
  readonly occurrenceActions?: readonly HereRow[];
  readonly afterRemoval: () => HTMLElement | null;
  readonly rowActionsAvailable?: boolean;
  readonly listPosition?: { readonly index: number; readonly count: number };
  readonly containingPodcastId?: string | null;
  readonly className?: string;
  readonly onAnimationEnd?: AnimationEventHandler<HTMLElement>;
  readonly layout?: "Rows" | "Wall";
}) {
  const parsed = row.resourceRef === null ? null : parseResourceRef(row.resourceRef);
  // justify-defect: a nonnull collection ref identifies the displayed canonical resource.
  if (row.resourceRef !== null && parsed === null) throw new Error(`Invalid canonical collection resource ref: ${row.resourceRef}`);
  const media = row.resourceActions ?? null;
  const type = media !== null ? resourceType("media", mediaSubjectKind(media.subject))
    : parsed !== null ? resourceType(parsed.scheme, null)
    : row.kind === "podcast" ? resourceType("podcast", null) : null;
  const typeLabel = type === null ? null : resourceTypeName(type);
  const paneId = usePaneRuntime()?.paneId;
  const moreRef = useRef<HTMLButtonElement>(null);
  const primaryControlRef = useRef<HTMLSpanElement>(null);
  const retryMedia = useMediaRevalidate();
  const playbackSource = usePlaybackSource();
  const setMore = useCallback((node: HTMLButtonElement | null) => { moreRef.current = node; }, []);
  const returnFocus = () => moreRef.current?.isConnected && moreRef.current.getClientRects().length
    ? moreRef.current : findPaneCollectionRowFocusTarget(paneId, row.id);
  useActionFocusRecovery(primaryControlRef, returnFocus);
  const stored = media?.subject.kind === "Stored" ? media.subject.summary : null;
  const href = row.primary.kind === "link" ? row.primary.href : null;
  const external = media?.subject.kind === "External" ? media.subject : null;
  const menuSubject: Subject = {
    head: { title: row.title.text, cover: remoteArtwork(row.artwork?.imageUrl ?? null),
      byline: row.contributors.map(credit => credit.credited_name).join(", ") || null },
    thing: row.menu?.thing ?? (stored && href
      ? { kind: "Media", summary: stored, playbackSource, href, knownDescriptor: media?.knownDescriptor ?? null }
      : { kind: "Ref" }),
    open: paneId && href ? { originPaneId: paneId, target: { href, labelHint: row.title.text } } : null,
    link: directLinkSource(row.resourceRef, row.title.text),
    here: occurrenceActions ?? [],
    revalidate: row.menu?.revalidate ?? (() => { if (stored) retryMedia([stored.media_id]); }),
  };
  const dragContact = useSortableContact();
  const { thing: menuEvents, more: menuTrigger } = useThingMenu(() => menuSubject, {
    dragContact, returnFocus: () => returnFocus() ?? afterRemoval(),
  });
  const title = row.title.segments
    ? <EmphasisSegments segments={row.title.segments} emphasisClassName={styles.mark} /> : row.title.text;
  const primary = typeLabel !== null && row.primary.kind !== "static"
    ? { ...row.primary, label: `${typeLabel}: ${row.primary.label ?? row.title.text}` } : row.primary;
  const attention = media?.subject.kind === "Stored" && media.subject.summary.processing_status === "failed"
    ? "couldn’t process this. see its metadata." : null;
  const menuLabel = `more actions for ${row.title.text}${attention ? `: ${attention}` : ""}`;
  const useNewMenu = rowActionsAvailable && external === null && (menuSubject.thing.kind !== "Ref"
    || menuSubject.open !== null || menuSubject.link !== null || menuSubject.here.length > 0);
  const more = useNewMenu ? <>
    <OverflowMenuButton {...menuTrigger} ref={setMore} data-row-actions-control="" aria-label={menuLabel} />
    {attention ? <span className={styles.attentionMark} aria-hidden="true">!</span> : null}
  </> : rowActionsAvailable && external ? <ExternalMediaMenu
    subject={external} subjectKey={`collection:${row.id}`}
    triggerRef={moreRef} returnFocus={returnFocus}
  /> : null;
  const metadata = <span className={styles.supportLine}>
    {media ? <MediaIdentity subject={media.subject} returnFocus={returnFocus} containingPodcastId={containingPodcastId} /> : <IndexBibliography
      show={null} contributors={row.contributors} originalPublishedDate={row.publicationDate} returnFocus={returnFocus}
    />}
    {row.context !== null ? <span className={styles.context}>{renderContext(row.context)}</span> : null}
  </span>;
  let content: ComponentProps<typeof ResourceRow>["content"];
  switch (row.presentation) {
    case "Index": content = { kind: "Index", metadata, facts: media?.subject.kind === "Stored" ? <MediaFacts summary={media.subject.summary} /> : null }; break;
    case "Details": content = { kind: "Details", body: row.context ? renderContext(row.context) : null }; break;
    case "Title": content = { kind: "Title" }; break;
    default: assertNever(row.presentation);
  }
  const rootProps = { ...(useNewMenu ? menuEvents : {}), className, onAnimationEnd, "aria-current": row.selected ? "true" as const : undefined,
    "aria-posinset": listPosition ? listPosition.index + 1 : undefined, "aria-setsize": listPosition?.count,
    "data-collection-row-id": row.id, "data-collection-item-kind": row.kind };
  if (layout === "Wall") {
    if (primary.kind !== "link" || primary.href === null || row.artwork === undefined)
      throw new Error("a wall cell requires a linked source with artwork");
    return <ResourceCell as={as} rootProps={rootProps}
      primary={{ href: primary.href, label: primary.label, paneLabelHint: primary.paneLabelHint }}
      cover={<Artwork title={row.title.text} source={remoteArtwork(row.artwork.imageUrl)} size="fill" />}
      title={title} metadata={metadata} controls={more} />;
  }
  return <ResourceRow
    as={as} primary={primary} selected={row.selected}
    rootProps={rootProps}
    title={type === null ? title : <ResourceIndexTitle
      type={type} hasArtwork={row.artwork !== undefined}
    >
      {row.primary.kind === "static" ? <span className={`sr-only ${styles.accessibleContext}`} dir="ltr">{typeLabel}: </span> : null}
      {title}
    </ResourceIndexTitle>}
    content={content}
    leadingVisual={row.artwork !== undefined ? <Artwork title={row.title.text} source={remoteArtwork(row.artwork.imageUrl)} size={44} /> : undefined}
    controls={<>
      {row.kind === "note" && row.workDateMark ? <time className={styles.workDate} dateTime={row.workDateMark.date} aria-hidden="true">{row.workDateMark.label}</time> : null}
      {primaryControl ? <span ref={primaryControlRef} data-row-primary-control="">{primaryControl}</span> : null}
      {useNewMenu && <Glyphs subject={menuSubject} show={stored ? mediaRowGlyphs : feedRowGlyphs} returnFocus={returnFocus} />}
      {rowActionsAvailable && external && media && <ResourceActions subject={media} density="Row" returnFocus={returnFocus} afterRemoval={afterRemoval} />}
      {more}
    </>}
  />;
}
