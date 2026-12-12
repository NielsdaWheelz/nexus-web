"use client";

// The media pane's chrome around the reader: the header, document navigation,
// find, the inspector (Contents and Connections), reader settings, the document map rail,
// and the reader's g chords.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { remoteArtwork } from "@/components/ui/Artwork";
import PickerSurface from "@/components/ui/PickerSurface";
import { useActionRuntime } from "@/lib/actions/ResourceActionsProvider";
import { isApiError, isSameSystemApiDefect } from "@/lib/api/client";
import { creditNamesForRole } from "@/lib/contributors/credits";
import ReaderNavigation from "@/lib/documentReader/chrome/ReaderNavigation";
import { MAP_RAIL_WIDTH_PX, MapRail, type RailMarker } from "@/lib/documentReader/chrome/MapRail";
import type { ReaderDestination } from "@/lib/documentReader/location";
import { useReaderState, type Reader, type DocumentReaderViewProps } from "@/lib/documentReader/DocumentReader";
import { useResourceInspector } from "@/components/resource-inspector/useResourceInspector";
import type { FindSession } from "@/lib/find/useFind";
import { isAbortError } from "@/lib/errors";
import { mediaSummaryFromDetail, type MediaDetail } from "@/lib/media/mediaDetail";
import { useMediaRevalidate, useMediaSummaries } from "@/lib/media/MediaSummaryProvider";
import type { MediaSummary } from "@/lib/media/mediaSummary";
import type { MenuOrigin } from "@/lib/menus/subject";
import { usePaneChrome, usePaneLayout } from "@/lib/panes/paneChrome";
import { requirePaneRuntime, usePaneRuntime } from "@/lib/panes/paneRuntime";
import { paneSecondaryRegionId } from "@/lib/panes/paneSecondaryModel";
import { SizeSegments } from "@/lib/theme/sizeChoices";
import sizeStyles from "@/lib/theme/sizeChoices.module.css";
import { launchChatDraft } from "@/lib/chat/readerIntent";
import { createRandomId } from "@/lib/createRandomId";
import { canonicalResourceRef } from "@/lib/sharing/targets";
import { directLinkSource } from "@/lib/resourceGraph/links";
import { hasActiveInteractionOwner, isTopmostInteractionOwner } from "@/lib/ui/overlay";
import { isEditableTarget } from "@/lib/ui/eventTarget";

export function useReaderChrome(input: {
  readonly media: MediaDetail;
  /** A refresh found the item gone: the inspector and find retire over the text still shown. */
  readonly gone: boolean;
  readonly reader: Reader;
  readonly find: FindSession;
  readonly readable: boolean;
  readonly contents: ReactNode;
  readonly evidence: ReactNode;
  readonly markers: readonly RailMarker[];
  readonly onMarker: (id: string) => void;
  readonly markerTarget: (id: string) => ReaderDestination["target"];
  readonly isMobile: boolean;
  readonly paneActive: boolean;
  readonly reload: (() => Promise<void>) | undefined;
}): { readonly head: DocumentReaderViewProps["head"]; readonly summary: MediaSummary | null; readonly settings: ReactNode } {
  const { media, reader, find, readable, isMobile, paneActive, reload } = input;
  const { ctx } = useActionRuntime();
  const runtime = requirePaneRuntime(usePaneRuntime(), "useReaderChrome");
  const { requestSecondarySurface, toggleSecondaryPane, paneId } = runtime;
  const [settings, setSettings] = useState<Pick<MenuOrigin, "returnFocus" | "menuRect"> | null>(null);
  const documentFailed = useReaderState(reader, (s) => s.document.status === "failed");
  const kind = useReaderState(reader, (s) => (s.document.status === "ready" ? s.document.doc.kind : null));
  const sectioned = useReaderState(reader, (s) => s.document.status === "ready" && s.document.doc.kind === "text" && s.document.doc.sections.length > 0);
  const hasPdf = useReaderState(reader, (s) => s.pdf !== null);
  const { id } = media;
  const pdf = media.kind === "pdf";

  useResourceInspector({
    scheme: "media",
    handle: input.gone || kind === null ? null : id,
    bodies: { contents: input.contents, linkedItems: input.evidence },
  });
  const seed = useMemo(() => mediaSummaryFromDetail(media), [media]);
  const summaries = useMediaSummaries([seed]);
  const summary = summaries.resolve(seed);
  const revalidate = useMediaRevalidate();
  const navigation = useMemo(
    () => readable && (kind === "pdf" && hasPdf || kind === "text" && sectioned)
      ? { label: kind === "pdf" ? "PDF controls" : "section navigation", content: <ReaderNavigation reader={reader} /> }
      : undefined,
    [hasPdf, kind, readable, reader, sectioned],
  );
  usePaneChrome(
    useMemo(
      () => ({
        displayTitle: summary?.title,
        header: summary === null
          ? { kind: "Resource" as const, resource: { status: "Unavailable" as const } }
          : {
              kind: "Resource" as const,
              resource: {
                status: "Ready" as const,
                byline: { kind: "Authors" as const, authors: creditNamesForRole(summary.contributors, "author") },
              },
            },
        head: isMobile ? navigation : undefined,
        query: find.controller !== null || (!input.gone && !documentFailed && readable)
          ? { kind: "Find" as const, session: find }
          : undefined,
        resourceRef: canonicalResourceRef({ scheme: "media", id }),
        refresh: input.gone || reload === undefined ? undefined : {
          kind: "Refreshable" as const, sourceKey: `media:${id}`, execute: async () => {
            try { await reload(); }
            catch (error) {
              if (isAbortError(error) || !isApiError(error) || isSameSystemApiDefect(error)) throw error;
              // The reader already owns the failure of its record read.
            }
            return null;
          },
        },
        headerMenu: {
          cover: remoteArtwork(summary?.show?.image_url ?? null),
          thing: summary === null ? { kind: "Ref" as const } : {
            kind: "Media" as const, summary, href: `/media/${id}`,
            knownDescriptor: media.playerDescriptor, playbackSource: null,
          },
          here: readable && !pdf && !input.gone
            ? [{ kind: "Available" as const, verb: "ReaderSettings" as const,
                run: ({ returnFocus, menuRect }: MenuOrigin) => setSettings({ returnFocus, menuRect }) }] : [],
          link: summary === null ? null : directLinkSource(`media:${id}`, summary.title),
          revalidate: () => revalidate([id]),
        },
      }),
      [summary, documentFailed, find, id, input.gone, isMobile, media.playerDescriptor, navigation, pdf, readable, reload, revalidate],
    ),
  );
  usePaneLayout(
    useMemo(
      () => ({
        rail:
          readable && !isMobile
            ? {
                widthPx: MAP_RAIL_WIDTH_PX,
                body: (
                  <MapRail reader={reader} evidence={{ markers: input.markers, onMarker: input.onMarker, markerTarget: input.markerTarget }} />
                ),
              }
            : null,
      }),
      [input.markers, input.onMarker, input.markerTarget, isMobile, readable, reader],
    ),
  );

  // g opens the inspector, g e opens evidence, and g c or shift+g opens chat.
  useEffect(() => {
    if (!paneActive) return;
    const region = paneSecondaryRegionId(paneId);
    let pending: number | null = null;
    const chat = () => launchChatDraft({ ctx, guard: ctx.workGuard, originPaneId: paneId,       draft: { text: "", selection: { kind: "Uninitialized" }, quote: { id: createRandomId(), attachment: { kind: "Reference", reference: { resource_ref: `media:${id}`, field: null, locator: null } } } } });
    const keydown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isEditableTarget(event.target)) return;
      const owned = !hasActiveInteractionOwner() || isTopmostInteractionOwner(region);
      if (!owned || event.key === "Escape" || event.metaKey || event.ctrlKey || event.altKey) return;
      if (pending !== null) {
        window.clearTimeout(pending);
        pending = null;
        if (event.key === "e") requestSecondarySurface("resource-connections");
        else if (event.key === "c") chat();
        else return toggleSecondaryPane();
        event.preventDefault();
      } else if (event.key.toLowerCase() === "g") {
        event.preventDefault();
        if (event.shiftKey) return chat();
        pending = window.setTimeout(() => {
          pending = null;
          toggleSecondaryPane();
        }, 500);
      }
    };
    document.addEventListener("keydown", keydown);
    return () => {
      if (pending !== null) window.clearTimeout(pending);
      document.removeEventListener("keydown", keydown);
    };
  }, [ctx, id, media.title, paneActive, paneId, requestSecondarySurface, toggleSecondaryPane]);
  return {
    head: isMobile ? undefined : navigation,
    summary,
    settings: settings && <PickerSurface active title="reader settings" anchor={settings.returnFocus} positionRect={settings.menuRect}
      onClose={() => setSettings(null)}
      initialFocus={panel => panel.querySelector<HTMLInputElement>('input[type="radio"]:checked')}>
      <div className={sizeStyles.picker}><SizeSegments label="text size" /></div>
    </PickerSurface>,
  };
}
