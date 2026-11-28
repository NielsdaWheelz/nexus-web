"use client";

// The media pane's chrome around the reader: the header, document navigation,
// find, the inspector (Contents and Connections), the view menu, the document map rail, the pane width
// a pdf asks for, and the reader's keys (g chords, focus mode).
import { useEffect, useMemo, type ReactNode } from "react";
import { useActionRuntime } from "@/lib/actions/ResourceActionsProvider";
import { groupContributorCredits, selectMediaAuthors } from "@/lib/contributors/credits";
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
import { getPaneRouteIcon } from "@/lib/panes/paneRouteModel";
import { getDestination } from "@/lib/navigation/destinations";
import { requirePaneRuntime, usePaneRuntime } from "@/lib/panes/paneRuntime";
import { paneSecondaryRegionId } from "@/lib/panes/paneSecondaryModel";
import { useReaderContext } from "@/lib/reader/ReaderContext";
import { readerSurfaceStyle } from "@/lib/reader/typography";
import { launchChatDraft } from "@/lib/chat/readerIntent";
import { createRandomId } from "@/lib/createRandomId";
import { canonicalResourceRef } from "@/lib/sharing/targets";
import type { MenuOption } from "@/lib/ui/actionDescriptor";
import { hasActiveInteractionOwner, isTopmostInteractionOwner } from "@/lib/ui/overlay";
import { isEditableTarget } from "@/lib/ui/eventTarget";

const ReaderSettingsIcon = getPaneRouteIcon(getDestination("reader").href);
const FOCUS_CYCLE = { off: "distraction_free", distraction_free: "paragraph", paragraph: "sentence", sentence: "off" } as const;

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
}): { readonly head: DocumentReaderViewProps["head"]; readonly summary: MediaSummary | null } {
  const { media, reader, find, readable, isMobile, paneActive } = input;
  const { ctx } = useActionRuntime();
  const runtime = requirePaneRuntime(usePaneRuntime(), "useReaderChrome");
  const { requestSecondarySurface, toggleSecondaryPane, paneId } = runtime;
  const { profile, editable, setTheme, setFocusMode } = useReaderContext();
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
      ? { label: kind === "pdf" ? "PDF controls" : "section navigation", content: isMobile
          ? <div style={{ display: "contents", ...readerSurfaceStyle(profile) }}><ReaderNavigation reader={reader} /></div>
          : <ReaderNavigation reader={reader} /> }
      : undefined,
    [hasPdf, isMobile, kind, profile, readable, reader, sectioned],
  );
  const menuActions = useMemo<MenuOption[]>(() => {
    const theme: MenuOption[] = readable ? [{
      kind: "choice", id: "ViewAction.Reader.Theme", label: "Reader theme", value: profile.theme,
      choices: [
        { value: "light", label: "Light" },
        { value: "dark", label: "Dark" },
      ],
      onChange: value => setTheme(value === "dark" ? "dark" : "light"),
      disabled: !editable, disabledReason: editable ? undefined : "requires a connection",
    }] : [];
    return [
      ...theme,
      {
        kind: "link",
        id: "ViewAction.Reader.Settings",
        label: getDestination("reader").label,
        icon: <ReaderSettingsIcon />,
        href: getDestination("reader").href,
      },
    ];
  }, [editable, profile.theme, readable, setTheme]);
  const authors = summary
    ? groupContributorCredits(selectMediaAuthors(summary.contributors)).find((group) => group.role === "author")
    : undefined;
  usePaneChrome(
    useMemo(
      () => ({
        header: summary === null
          ? { kind: "Resource" as const, resource: { status: "Unavailable" as const } }
          : {
              kind: "Resource" as const,
              resource: {
                status: "Ready" as const,
                creditGroups: authors ? [{ kind: "Authors" as const, credits: authors.credits }] : [],
              },
            },
        resourceActions: summary === null ? undefined : {
          kind: "Media" as const,
          subject: { kind: "Stored" as const, summary },
          knownDescriptor: media.playerDescriptor,
        },
        navigation: isMobile ? navigation : undefined,
        query: find.controller !== null || (!input.gone && !documentFailed && readable)
          ? { kind: "Find" as const, session: find }
          : undefined,
        resourceRef: canonicalResourceRef({ scheme: "media", id }),
        menuActions,
      }),
      [authors, summary, documentFailed, find, id, input.gone, isMobile, navigation, media, menuActions, readable],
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

  // Keys: g (inspector), g e (evidence), g c or shift+G (chat), cmd/ctrl+shift+F
  // (cycle focus mode), shift+Esc (focus off).
  useEffect(() => {
    if (!paneActive) return;
    const region = paneSecondaryRegionId(paneId);
    let pending: number | null = null;
    const chat = () => launchChatDraft({ ctx, guard: ctx.workGuard, originPaneId: paneId,       draft: { text: "", selection: { kind: "Uninitialized" }, quote: { id: createRandomId(), attachment: { kind: "Reference", reference: { resource_ref: `media:${id}`, field: null, locator: null } } } } });
    const keydown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isEditableTarget(event.target)) return;
      const owned = !hasActiveInteractionOwner() || isTopmostInteractionOwner(region);
      if (event.shiftKey && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "f" && owned) {
        event.preventDefault();
        return setFocusMode(FOCUS_CYCLE[profile.focus_mode]);
      }
      // Escape belongs to an open layer (the inspector sheet included): one press, one action.
      if (event.key === "Escape") {
        if (hasActiveInteractionOwner()) return;
        if (event.shiftKey && profile.focus_mode !== "off") {
          event.preventDefault();
          setFocusMode("off");
        }
        return;
      }
      if (!owned || event.metaKey || event.ctrlKey || event.altKey) return;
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
  }, [ctx, id, media.title, paneActive, paneId, profile.focus_mode, requestSecondarySurface, setFocusMode, toggleSecondaryPane]);
  return { head: isMobile ? undefined : navigation, summary };
}
