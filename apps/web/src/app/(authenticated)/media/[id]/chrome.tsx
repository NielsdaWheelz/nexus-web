"use client";

// The media pane's chrome around the reader: the header, document navigation,
// find, the inspector (Contents and Connections), the view menu, the document map rail, the pane width
// a pdf asks for, and the reader's g chords.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import MobileSheet from "@/components/ui/MobileSheet";
import { useActionRuntime } from "@/lib/actions/ResourceActionsProvider";
import { creditNamesForRole } from "@/lib/contributors/credits";
import ReaderNavigation from "@/lib/documentReader/chrome/ReaderNavigation";
import { MAP_RAIL_WIDTH_PX, MapRail, type RailMarker } from "@/lib/documentReader/chrome/MapRail";
import type { ReaderDestination } from "@/lib/documentReader/location";
import { useReaderState, type Reader, type DocumentReaderViewProps } from "@/lib/documentReader/DocumentReader";
import { useResourceInspector } from "@/components/resource-inspector/useResourceInspector";
import type { FindSession } from "@/lib/find/useFind";
import { mediaSummaryFromDetail, type MediaDetail } from "@/lib/media/mediaDetail";
import { useMediaSummaries } from "@/lib/media/MediaSummaryProvider";
import type { MediaSummary } from "@/lib/media/mediaSummary";
import { usePaneChrome, usePaneLayout } from "@/lib/panes/paneChrome";
import { requirePaneRuntime, usePaneRuntime } from "@/lib/panes/paneRuntime";
import { paneSecondaryRegionId } from "@/lib/panes/paneSecondaryModel";
import { parseStep, setStep, useStep } from "@/lib/theme/size";
import { SizeSegments, sizeChoices } from "@/lib/theme/sizeChoices";
import sizeStyles from "@/lib/theme/sizeChoices.module.css";
import { launchChatDraft } from "@/lib/chat/readerIntent";
import { createRandomId } from "@/lib/createRandomId";
import { canonicalResourceRef } from "@/lib/sharing/targets";
import type { ActionSelectDetail } from "@/lib/ui/actionDescriptor";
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
  /** Esc with nothing else to close: drop the active deep-link target. */
}): { readonly head: DocumentReaderViewProps["head"]; readonly summary: MediaSummary | null; readonly sizeSheet: ReactNode } {
  const { media, reader, find, readable, isMobile, paneActive } = input;
  const { ctx } = useActionRuntime();
  const runtime = requirePaneRuntime(usePaneRuntime(), "useReaderChrome");
  const { requestSecondarySurface, toggleSecondaryPane, paneId } = runtime;
  const step = useStep();
  const [sizeOpener, setSizeOpener] = useState<HTMLElement | null>(null);
  if (!isMobile && sizeOpener !== null) setSizeOpener(null);
  const documentFailed = useReaderState(reader, (s) => s.document.status === "failed");
  const kind = useReaderState(reader, (s) => (s.document.status === "ready" ? s.document.doc.kind : null));
  const sectioned = useReaderState(reader, (s) => s.document.status === "ready" && s.document.doc.kind === "text" && s.document.doc.sections.length > 0);
  const widthPx = useReaderState(reader, (s) => s.pdf?.widthPx ?? null);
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
  const navigation = useMemo(
    () => readable && (kind === "pdf" && hasPdf || kind === "text" && sectioned)
      ? { label: kind === "pdf" ? "PDF controls" : "section navigation", content: <ReaderNavigation reader={reader} /> }
      : undefined,
    [hasPdf, kind, readable, reader, sectioned],
  );
  usePaneChrome(
    useMemo(
      () => ({
        header: summary === null
          ? { kind: "Resource" as const, resource: { status: "Unavailable" as const } }
          : {
              kind: "Resource" as const,
              resource: {
                status: "Ready" as const,
                byline: { kind: "Authors" as const, authors: creditNamesForRole(summary.contributors, "author") },
              },
            },
        resourceActions: summary === null ? undefined : {
          kind: "Media" as const,
          subject: { kind: "Stored" as const, summary },
          knownDescriptor: media.playerDescriptor,
        },
        query: find.controller !== null || (!input.gone && !documentFailed && readable)
          ? { kind: "Find" as const, session: find }
          : undefined,
        resourceRef: canonicalResourceRef({ scheme: "media", id }),
        menuActions: readable && !pdf ? [isMobile ? {
          kind: "command" as const,
          id: "View.TextSize",
          label: "text size",
          icon: null,
          hasPopup: "dialog" as const,
          restoreFocusOnClose: false,
          onSelect: ({ triggerEl }: ActionSelectDetail) => setSizeOpener(triggerEl),
        } : {
          kind: "choice" as const,
          id: "View.TextSize",
          label: "text size",
          value: String(step),
          choices: sizeChoices,
          ordinal: true as const,
          trackClassName: sizeStyles.sizeTrack,
          onChange: (value: string) => setStep(parseStep(value)),
        }] : undefined,
      }),
      [summary, documentFailed, find, id, input.gone, isMobile, media, pdf, readable, step],
    ),
  );
  // a pdf's own width is the pane's minimum; the map rail sits beside the body.
  usePaneLayout(
    useMemo(
      () => ({
        intrinsicWidthPx: pdf ? widthPx : null,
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
      [input.markers, input.onMarker, input.markerTarget, isMobile, pdf, readable, reader, widthPx],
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
    sizeSheet: isMobile && sizeOpener && <MobileSheet active ariaLabel="text size" scrim="soft" handleLabel="close text size" className={sizeStyles.sheet}
      onDismiss={() => setSizeOpener(null)} returnFocusTo={() => ({ element: sizeOpener, preventScroll: true })}
      initialFocus={panel => panel.querySelector<HTMLInputElement>('input[type="radio"]:checked')}>
      <SizeSegments label="text size" />
    </MobileSheet>,
  };
}
