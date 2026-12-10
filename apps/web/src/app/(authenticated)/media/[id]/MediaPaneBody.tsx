"use client";

// The media pane: the media record and its states, the shared document reader
// over the media's publication and cursor, the annotations painted over it,
// find, the chrome around it, and reading activity. Everything positional is
// the reader's; this file only composes.
import { normalize } from "@nexus/authored/rules";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FocusEvent,
  type ReactNode,
} from "react";
import { useOutcome } from "@/components/feedback/Feedback";
import { useActiveRegion, useTransportVerbs } from "@/components/feedback/stage";
import { Fact, Failed } from "@/components/feedback/Fact";
import { Ruling } from "@/components/feedback/Ruling";
import type { Line, Retract } from "@/components/feedback/stage";
import ReaderCitation from "@/components/ui/ReaderCitation";
import { useCompanionPresentation } from "@/components/workspace/companionPresentation";
import HostedContents from "./HostedContents";
import { useShareController } from "@/lib/sharing/controller";
import { resourceShareTarget } from "@/lib/sharing/targets";
import { anchoredShareOpenOptions } from "@/lib/sharing/openOptions";
import { useChangeStamp } from "@/lib/api/changes";
import LecternNextPrompt from "@/components/LecternNextPrompt";
import { apiFetch, isApiError, isSameSystemApiDefect } from "@/lib/api/client";
import { TRANSPORT_LINES, transportOf } from "@/lib/api/failure";
import { catalogLine } from "@/lib/catalog/copy";
import { useCatalogState } from "@/lib/catalog/provider";
import { catalogMedia } from "@/lib/catalog/selectors";
import { creditNamesForRole, selectMediaAuthors } from "@/lib/contributors/credits";
import { remoteReady, remoteAdmission, subscribeAdmission } from "@/lib/native/admission";
import { usePinnedEdition } from "@/lib/offline/PinProvider";
import { editionHtml, editionMember, editionReader, readEdition } from "@/lib/offline/readerEdition";
import { EditionOverlay, useEditionOverlay } from "@/lib/offline/EditionOverlay";
import type { EditionLease } from "@/lib/offline/pins";
import { definePaneVisitDataKey, usePaneReturnReady, usePaneVisitData } from "@/lib/workspace/paneReturnMemento";
import { usePaneChrome } from "@/lib/panes/paneChrome";
import { paneScrollRef, publishPaneScroll } from "@/lib/panes/paneScroll";
import { canonicalResourceRef } from "@/lib/sharing/targets";
import { MediaFacts, MediaTitle } from "@/components/media/MediaIdentity";
import ResourceMetadata from "@/components/resources/ResourceMetadata";
import { bibliographyMetadata } from "@/lib/resources/metadata";
import type { MediaSummary } from "@/lib/media/mediaSummary";
import { usePaneFreeServerValue, useSettled, type ServerValue } from "@/lib/api/serverState";
import { assertNever } from "@/lib/assertNever";
import type { ApiJson } from "@/lib/api/wire";
import { localRange, readingPublicationIdentity, sourceTarget, sourceUnit, type CursorSnapshot, type ReaderTarget } from "@/lib/documentReader/model";
import { PositionRibbon } from "@/lib/documentReader/chrome/MapRail";
import {
  ReaderRuling,
  useDocumentReader,
  useReaderState,
  type Decorations,
  type Mark,
  type MarkAnchor,
  type Reader,
} from "@/lib/documentReader/DocumentReader";
import { sameAnchor } from "@/lib/documentReader/anchors";
import { activateReaderDestination } from "@/lib/documentReader/navigation";
import type { ReaderOptions } from "@/lib/documentReader/runtime";
import { useFind } from "@/lib/find/useFind";
import { holdProgress } from "@/lib/consumption/state";
import { useActionRuntime } from "@/lib/actions/ResourceActionsProvider";
import { lecternItems, lecternNext, useLectern } from "@/lib/lectern/lectern";
import type { LecternItem } from "@/lib/lectern/api";
import { mediaDetailFromResponse, type MediaDetail } from "@/lib/media/mediaDetail";
import { mediaSourceLine } from "@/lib/media/mediaErrorMessage";
import { useMediaSummaries } from "@/lib/media/MediaSummaryProvider";
import { useMediaObservation, useMediaObservations } from "@/lib/media/mediaMetadataOperations";
import { fetchAcceptedSource } from "@/lib/imports/ingest";
import {
  paneSourceKey,
  requirePaneRuntime,
  usePaneIsActive,
  usePaneIsPresented,
  usePaneRuntime,
} from "@/lib/panes/paneRuntime";
import { usePlayerCommands } from "@/lib/player/playerRuntime";
import { useArrivalFailure, useSourceArrival, type SourceArrivalContext, type SourceArrivalOutcome } from "@/lib/reader/sourceArrival";
import { deviceProgress, retainedProgress } from "@/lib/reader/deviceProgress";
import { sourceTargetFromHref } from "@/lib/resources/sourceTarget";
import { useIsMobileViewport } from "@/lib/ui/useIsMobileViewport";
import { workspaceTargetActivationIntent, type OpenIntent, type TargetActivationEvent } from "@/lib/ui/targetActivation";
import { openAsyncResult } from "@/lib/panes/openResult";
import { activateTargetLink } from "@/lib/panes/targetLinkActivation";
import { useIntervalPoll } from "@/lib/useIntervalPoll";
import { WORK_OBSERVATION_MS } from "@/lib/api/observationPolicy";
import { useObservationDemand } from "@/lib/api/useObservationDemand";
import { useMobileChrome } from "@/lib/mobileShell/chrome";
import { useMobileViewport } from "@/lib/mobileShell/viewport";
import { useReaderActivity } from "./activity";
import { useFailedReadRepair } from "@/lib/api/serverState";
import { createMediaAnnotations } from "./annotations";
import { openSavedPassage, type ActiveInspection, type ReaderAnnotation } from "@/lib/documentReader/annotations";
import { useAuthoredStore } from "@/lib/authored/provider";
import { useReaderChrome } from "./chrome";
import HereEnds from "./HereEnds";
import EmbedCard, { PostActions, PostSaveReadFailure } from "./Embeds";
import { usePostSaveStates } from "@/lib/media/xPostSaves";
import EvidencePane from "./evidence/EvidencePane";
import type { EvidenceActions } from "./evidence/EvidenceRow";
import type { EvidenceOpenRequest } from "./evidence/EvidenceRow";
import { evidenceRootKey, facets, matches as matchesEvidence, near, passageAnchor, revealFacet, type Filter } from "./evidence/model";
import type { ReaderDestination } from "@/lib/documentReader/location";
import {
  hostedProgress,
  usePositionFeedback,
  hostedSource,
  inspectionOfLocator,
  targetOfLocator,
  targetOfSourcePoint, targetOfLiveLocation,
  useReaderVisit,
  useDevicePositionObservation,
  resolveEditionArrival,
  readerDestinationHref,
  destinationTarget,
} from "./hostedReader";
import InkStroke, { measureInk, type Ink } from "./InkStroke";
import SelectionDock from "./SelectionDock";
import { HostedReaderView, TranscriptChrome, TranscriptState } from "./Transcript";
import { useAnnotationVerbs, type AnnotationVerbs } from "./useAnnotationVerbs";
import styles from "./media.module.css";

const FACETS = definePaneVisitDataKey<ReadonlySet<Filter>>("Reader.Facets");
const EMPTY_FACETS: ReadonlySet<Filter> = new Set();
const FORCED_COLOURS = "(forced-colors: active)";
function subscribeForcedColours(change: () => void) {
  const colors = matchMedia(FORCED_COLOURS);
  colors.addEventListener("change", change);
  return () => colors.removeEventListener("change", change);
}

export default function MediaPaneBody() {
  const runtime = requirePaneRuntime(usePaneRuntime(), "MediaPaneBody");
  const { id } = runtime.pathParams;
  if (!id || runtime.resourceRef === null)
    return <Fact line={{ fact: "nexus has no view for this address." }} speak />;
  const attemptId = runtime.searchParams.get("source_attempt_id");
  const target = sourceTargetFromHref(runtime.href);
  if (attemptId !== null && target?.kind !== "invalid_destination")
    return <AcceptedSourcePane key={attemptId} attemptId={attemptId} postRevision={target?.kind === "x_post" ? target.revision_id : null} />;
  return <MediaRoute key={id} id={id} />;
}

/** Acceptance survives deduplication; mount the reader only after its identity settles. */
function AcceptedSourcePane({ attemptId, postRevision }: { readonly attemptId: string; readonly postRevision: string | null }) {
  const runtime = requirePaneRuntime(usePaneRuntime(), "AcceptedSourcePane");
  const visible = useObservationDemand(usePaneIsPresented());
  const speak = useActiveRegion();
  const transportVerbs = useTransportVerbs();
  usePaneChrome({ titleRole: "Pointer" });
  const source = usePaneFreeServerValue({
    key: `source-attempt:${attemptId}`,
    enabled: visible,
    stale: "",
    load: (signal) => fetchAcceptedSource(attemptId, signal),
  });
  const result = source.status === "ready" ? source.data : null;
  const settled = result?.settled === true;
  const error = source.status === "loading" ? null : source.error;
  const allImports = { label: "all imports", href: "/imports", onActivate: (event: TargetActivationEvent) =>
    activateTargetLink({ event, runtime, target: { href: "/imports" } }) };
  // justify-polling: an accepted source has no identity event stream. Only visible,
  // unsettled handoffs poll. Failed reads stop; the existing read owner repairs them
  // on admission, online or focus changes, or through an explicit retry.
  useIntervalPoll({
    enabled: visible && result !== null && !settled && error === null,
    pollIntervalMs: WORK_OBSERVATION_MS,
    onPoll: () => {
      // The read's busy state survives hiding and revealing its pane.
      if (document.visibilityState === "visible" && source.status === "ready" && !source.refreshing)
        return source.refetch().catch(() => { /* The read owner renders failures and rethrows defects. */ });
    },
  });
  useEffect(() => {
    if (settled && result !== null) runtime.router.replace(`/media/${result.media_id}${postRevision === null ? "" : `?post_revision=${postRevision}`}`, { activate: false });
  }, [result, runtime.router, settled, postRevision]);
  if (error !== null) {
    if (!isApiError(error) || isSameSystemApiDefect(error)) throw error;
    if (error.code === "E_IMPORT_NOT_FOUND" || error.code === "E_INVALID_REQUEST")
      return <Fact key="refused" line={{ fact: "couldn’t find this import." }} verbs={[allImports]} speak={speak} />;
    const transport = transportOf(error);
    const remedy = transportVerbs(transport, { retry: {
      label: "retry", commandKey: "retry import source", run: source.refetch,
      busy: source.status === "failed" ? source.retrying : source.status === "ready" && source.refreshing,
    } });
    return <Fact key="failed" line={TRANSPORT_LINES[transport].command("couldn’t open this import.")}
      verbs={remedy === null ? [allImports] : [remedy[0], allImports]} speak={speak} />;
  }
  if (settled || source.status === "loading") return <Ruling />;
  return <Fact key="pending" line={{ fact: "importing…", reason: "this opens by itself when it’s ready." }}
    verbs={[allImports]} speak={speak} />;
}

function MediaRoute({ id }: { readonly id: string }) {
  const runtime = requirePaneRuntime(usePaneRuntime(), "MediaRoute");
  const admission = useSyncExternalStore(subscribeAdmission, remoteAdmission, () => "Ready" as const);
  const admitted = admission === "Ready";
  const catalog = useCatalogState();
  const target = sourceTargetFromHref(runtime.href);
  const exactIdentity = target?.kind === "reader_destination" ? target.destination.source_identity : null;
  const choice = usePinnedEdition(`media:${id}`, runtime.visitId, exactIdentity);
  const lease = choice.kind === "saved" ? choice.lease : null;
  const overlay = useEditionOverlay(lease);
  const remote = choice.kind === "remote";
  const metadataStamp = useChangeStamp("Metadata");
  const presented = usePaneIsPresented();
  const observing = useObservationDemand(presented);
  const observation = useMediaObservation(id, presented && remote);
  const { ctx } = useActionRuntime();
  const { fail, say } = useOutcome();
  const linkedAttempt = observation.status === "ready" ? observation.observation?.processing.linked_article_attempt_id ?? null : null;
  const attemptedLink = useRef<string | null>(null);
  useEffect(() => {
    if (!observing || !admitted || !ctx.online || linkedAttempt === null || attemptedLink.current === linkedAttempt) return;
    attemptedLink.current = linkedAttempt;
    void ctx.admissions.admit({ kind: "SourceRefresh", mediaId: id, request: { expected_attempt_id: linkedAttempt } })
      .then(result => {
        if (result.kind !== "LocalFailure") return;
        if (result.error !== null) fail(result.error, result.line.fact);
        else say(result.line, result.verbs ?? undefined);
      }).catch(error => { fail(error, "couldn’t open the linked article."); });
  }, [admitted, ctx, fail, id, linkedAttempt, observing, say]);
  const metadata = observation.status === "ready" ? observation.observation?.metadata_enrichment ?? null : null;
  const operation = metadata?.operation;
  const titleJob = operation?.purpose === "title" ? operation.job_id : null;
  const speak = useActiveRegion();
  const isMobile = useIsMobileViewport();
  const record = usePaneFreeServerValue({
    key: lease ? `saved-media:${lease.id}` : remote ? `/media/${id}` : null,
    edition: lease !== null,
    enabled: lease !== null || observing && remote,
    stale: overlay?.manifest.overlay ?? JSON.stringify([metadataStamp, metadata?.last_enriched_at ?? null, titleJob,
      observation.status === "ready" ? observation.observation?.processing.reader_generation ?? null : null]),
    load: async (signal) =>
      mediaDetailFromResponse(
        overlay ? await readEdition<ApiJson<"/media/{media_id}", "get">>(overlay, "detail", signal)
          : await apiFetch<ApiJson<"/media/{media_id}", "get">>(`/api/media/${encodeURIComponent(id)}`, { signal }),
        id,
      ),
  });
  const catalogOnly = !admitted && !catalog.loading && catalog.data !== null;
  usePaneReturnReady(record.status === "failed" || lease === null && catalogOnly && record.status !== "ready");
  const failure = record.status === "loading" ? null : record.error;
  // media's own code comes ahead of transport: only E_MEDIA_NOT_FOUND says the item is gone, so a
  // mismatch 403 reads sign-in and any other refusal reads as one.
  const gone = remote && (failure?.code === "E_MEDIA_NOT_FOUND" || observation.status === "ready" && observation.observation === null);
  // A state page scrolls itself and takes the ordinary pane clearance.
  const statePage = (content: ReactNode) => <div className={styles.stateScrollport} data-mobile={isMobile} ref={paneScrollRef}>{content}</div>;
  if (choice.kind === "loading") return <ReaderRuling />;
  if (choice.kind === "unavailable") return statePage(<Fact line={{ fact: "this saved edition isn’t available." }} speak={speak} />);
  if (gone) return statePage(<Fact line={{ fact: "this item isn’t available to you." }} speak={speak} />);
  if (record.status === "ready") return <div className={styles.layout}>
    {record.error === null ? null : <div className={styles.strip} data-mobile={isMobile}><div className={styles.state}>
      <Failed error={record.error} noun="the updated details" retry={{ run: record.refetch, busy: record.refreshing }} />
    </div></div>}
    <MediaPane record={record} lease={lease} overlay={overlay} />
  </div>;
  if (failure !== null && failure.status === 426) return statePage(<Failed error={failure} noun="this item’s details" />);
  if (record.status === "loading" && (lease !== null || admitted || admission === "Checking")) return <ReaderRuling />;
  const summary = lease !== null || catalog.data === null ? null : catalogMedia(catalog.data, id);
  if (summary !== null) return statePage(<SavedMedia summary={summary} record={record} />);
  if (lease === null && catalogOnly) return statePage(
    <UnavailableSavedMedia error={catalog.data !== null ? { code: "E_CATALOG_COVERAGE" } : catalog.error ?? { code: "E_CATALOG_UNAVAILABLE" }} />);
  return record.status === "failed"
    ? statePage(<Failed error={record.error} noun="this item’s details" retry={{ run: record.refetch, busy: record.retrying }} />)
    : <ReaderRuling />;
}

function UnavailableSavedMedia({ error }: { readonly error: { readonly code: string } }) {
  usePaneChrome({ displayTitle: "source", header: { kind: "Resource", resource: { status: "Unavailable" } } });
  usePaneReturnReady(true);
  const speak = useActiveRegion();
  const line = catalogLine(error);
  return line === null ? <Failed error={error} noun="the saved catalog" /> : <Fact line={line} speak={speak} />;
}

function SavedMedia({ summary, record }: { readonly summary: MediaSummary; readonly record: ServerValue<MediaDetail> }) {
  const speak = useActiveRegion();
  usePaneChrome({
    displayTitle: summary.title,
    resourceRef: canonicalResourceRef({ scheme: "media", id: summary.media_id }),
    header: { kind: "Resource", resource: { status: "Ready", byline: { kind: "Authors", authors: creditNamesForRole(summary.contributors, "author") } } },
  });
  usePaneReturnReady(true);
  const subject = { kind: "Stored" as const, summary };
  return <div className={styles.state}>
    <h1><MediaTitle subject={subject} /></h1>
    <p><ResourceMetadata parts={bibliographyMetadata(selectMediaAuthors(summary.contributors), summary.original_published_date)} linkSource={false} /></p>
    {summary.part_source ? <p>from {summary.part_source.title}</p> : null}
    <p><MediaFacts summary={summary} /></p>
    {summary.processing_status === "failed" ? <p>nexus couldn’t process this item.</p> : null}
    {!remoteReady() ? <Fact line={{ fact: "this text isn’t on this device." }} speak={speak} />
      : record.status === "failed" ? <Failed error={record.error} noun="this item’s details" retry={{ run: record.refetch, busy: record.retrying }} />
      : <Ruling />}
  </div>;
}

/** The pane over a read record: its route renders it only once the record is ready. */
function MediaPane({ record, lease, overlay }: {
  readonly record: Extract<ServerValue<MediaDetail>, { status: "ready" }>;
  readonly lease: EditionLease | null;
  readonly overlay: EditionLease | null;
}) {
  const runtime = requirePaneRuntime(usePaneRuntime(), "MediaPaneBody");
  const { requestSecondarySurface } = runtime;
  const companion = useCompanionPresentation();
  const capturedFacets = useRef<ReadonlySet<Filter>>(EMPTY_FACETS);
  const savedFacets = usePaneVisitData(FACETS, () => capturedFacets.current);
  const facetScope = `${runtime.visitId}:${runtime.routeKey}`;
  const [facetsVisit, setFacetsVisit] = useState(facetScope);
  const [hidden, setHidden] = useState(() => savedFacets ?? EMPTY_FACETS);
  if (facetsVisit !== facetScope) {
    setFacetsVisit(facetScope);
    setHidden(savedFacets ?? EMPTY_FACETS);
  }
  capturedFacets.current = hidden;
  const paneActive = usePaneIsActive();
  const presented = usePaneIsPresented();
  const observing = useObservationDemand(presented);
  const liveObservation = useRef(observing);
  liveObservation.current = observing;
  const isMobile = useIsMobileViewport();
  const lectern = lecternItems(useLectern());
  const { ctx, run } = useActionRuntime();
  const { openShare } = useShareController();
  const detail = useMemo(() => {
    const value = record.data;
    if (!overlay) return value;
    const artwork = editionMember(overlay, "artwork");
    return {
      ...value,
      description_html: value.description_html === null ? null : editionHtml(value.description_html, overlay),
      playerDescriptor: value.playerDescriptor === null ? null : {
        ...value.playerDescriptor,
        artwork_url: artwork ? overlay.memberUrl(artwork.key) : null,
      },
    };
  }, [overlay, record.data]);
  const { id } = detail;
  // J4: the media's Lectern row (membership is the Lectern's) and its read state (the summary
  // owner's, which follows Consumption, so a reading auto-finish shows here at once).
  const row = lectern.find((item) => item.media_summary.media_id === id);
  const summaries = useMediaSummaries(row ? [row.media_summary] : []);
  const { playAudio } = usePlayerCommands();
  const root = useRef<HTMLDivElement>(null);
  const returnFocus = useCallback(
    () => root.current?.querySelector<HTMLElement>("[data-pane-content]") ?? root.current,
    [],
  );

  const observation = useMediaObservation(detail.id, presented && lease === null);
  const snapshot = lease === null && observation.status === "ready" ? observation.observation?.processing ?? null : null;
  const media = useMemo(() => snapshot === null ? detail : {
      ...detail,
      processing_status: snapshot.processing_status,
      last_error_code: snapshot.last_error_code,
      retrieval_status: snapshot.retrieval_status,
      retrieval_status_reason: snapshot.retrieval_status_reason,
      capabilities: snapshot.capabilities,
      transcript_state: snapshot.transcript_state,
      transcript_coverage: snapshot.transcript_coverage,
      reader_generation: snapshot.reader_generation,
    }, [detail, snapshot]);
  const transcript = media.kind === "podcast_episode" || media.kind === "video";
  const readable = media.capabilities?.can_read === true;
  const authored = useAuthoredStore();
  const progress = useMemo(() => {
    const identity = lease?.manifest.publication_identity;
    if (!lease) return retainedProgress(authored, `media:${id}`, hostedProgress(id));
    if (!identity) return null;
    return deviceProgress(authored, `media:${id}`, identity, detail.reader_generation, async () =>
      (await readEdition<{data: CursorSnapshot}>(lease, "cursor")).data, lease);
  }, [authored, detail.reader_generation, id, lease]);

  // ---- the reader ----
  const readerRef = useRef<Reader | null>(null);
  const verbsRef = useRef<{ readonly isMobile: boolean; readonly verbs: AnnotationVerbs } | null>(null);
  const arrivalRef = useRef<ReturnType<typeof useSourceArrival> | null>(null);
  const findRef = useRef<ReturnType<typeof useFind> | null>(null);
  const navigationRuntime = useRef(runtime);
  navigationRuntime.current = runtime;
  const outcome = useOutcome();
  // A link in the text that won't open is a one-off miss; the next navigation retracts it.
  const fork = useRef<{ readonly outcome: typeof outcome; retract: Retract }>({ outcome, retract: () => {} });
  fork.current = { ...fork.current, outcome };
  const forkMiss = useCallback((fact: string | null) => {
    fork.current.retract();
    fork.current.retract = fact === null ? () => {} : fork.current.outcome.say({ fact });
  }, []);
  const [openingActivation] = useState(() => runtime.paneEntryDelivery?.activationId);
  const savedView = useReaderVisit(readerRef);
  const entry = useMemo(() => ({ kind: "Visit" as const, visit: savedView }), [savedView]);
  const chrome = useMobileChrome();
  const viewport = useMobileViewport();
  const readerScrollport = useRef<HTMLElement | null>(null);
  const reader = useDocumentReader(
    id,
    useMemo<ReaderOptions>(
      () => ({
        source: lease ? editionReader(lease) : hostedSource(id),
        progress,
        entry,
        host: { scrollport: (element: HTMLElement, geometryChanged: (reason: "Occlusion" | "Layout") => void) => {
          const releaseScroll = publishPaneScroll(element);
          readerScrollport.current = element;
          const releaseChrome = chrome.registerReaderScrollport(element, () => readerRef.current?.turn("forward") ?? false);
          const releaseViewport = viewport.registerReaderScrollport(element, geometryChanged);
          return () => {
            if (readerScrollport.current === element) readerScrollport.current = null;
            releaseScroll();
            releaseChrome();
            releaseViewport();
          };
        }, onIntent: (intent) => {
          const preserveSignal = intent.kind === "Navigate" ? intent.signal : null;
          arrivalRef.current?.supersede({
            preserveSignal,
            retireFailure: intent.kind === "Navigate",
          });
          findRef.current?.supersedeMovement(preserveSignal);
          if (intent.kind === "Navigate") {
            if (verbsRef.current?.isMobile) verbsRef.current.verbs.dismissSelection();
            forkMiss(null);
          }
        }, navigation: {
          href: (destination: ReaderDestination) => readerDestinationHref(id, destination),
          activate: (destination: ReaderDestination, intent: OpenIntent, onDefault: () => void) => {
            forkMiss(null);
            if (intent === "default") { onDefault(); return "Accepted"; }
            const href = readerDestinationHref(id, destination);
            if (href === null) { forkMiss("this link is too long to open."); return "Refused"; }
            const result = navigationRuntime.current.activateTarget({ target: { href }, disposition: { kind: "Fork" } });
            return !result || result.kind === "Cancelled" ? "Refused" : "Accepted";
          },
        } },
      }),
      [chrome, viewport, entry, forkMiss, id, lease, progress],
    ),
    readable,
    observing,
  );
  readerRef.current = reader;
  useDevicePositionObservation(reader, lease);
  const restored = useReaderState(reader, (s) => s.restored);
  const viewRestoration = useReaderState(reader, (s) => s.viewRestoration);
  const navigationMode = useReaderState(reader, (s) => s.navigation.mode);
  const doc = useReaderState(reader, (s) => (s.document.status === "ready" ? s.document.doc : null));
  const postSaves = usePostSaveStates(doc);
  useEffect(() => { forkMiss(null); }, [doc?.identity, forkMiss, runtime.visitId]);
  const childIds = doc?.kind === "text" ? doc.embeds.flatMap(embed => embed.target.media_id === null ? [] : [embed.target.media_id]) : [];
  const children = useMediaObservations(childIds, presented && lease === null);
  const childPublications = useRef(new Map<string, string>());
  const [evidenceRevision, setEvidenceRevision] = useState(0);
  const citationStamp = useChangeStamp("Entries", "Metadata");
  const acceptedInputs = useRef<{
    stamp: string; evidenceRevision: number; metadata: string | null; generation: number | null; navigationKey: string | null;
  }>({ stamp: citationStamp, evidenceRevision, metadata: null, generation: null, navigationKey: null });
  useEffect(() => readable ? authored.evidence_changed(() => setEvidenceRevision(revision => revision + 1)) : undefined, [authored, readable]);
  useEffect(() => {
    if (lease !== null || !observing || !readable || doc === null) return;
    const metadata = JSON.stringify([media.title, snapshot?.transcript_reader_key, snapshot?.transcript_coverage]);
    const metadataChanged = acceptedInputs.current.metadata === null
      ? !transcript && doc.title !== media.title || snapshot !== null && doc.kind === "text" && doc.format === "transcript"
        && (doc.transcriptNavigation?.key !== snapshot.transcript_reader_key || doc.transcriptCoverage !== snapshot.transcript_coverage)
      : acceptedInputs.current.metadata !== metadata;
    const generationChanged = acceptedInputs.current.generation !== media.reader_generation;
    const navigationKey = snapshot === null ? acceptedInputs.current.navigationKey : snapshot.navigation_key;
    const navigationChanged = navigationKey !== null && navigationKey !== acceptedInputs.current.navigationKey
      && doc.kind === "text" && doc.navigationKey !== navigationKey;
    let changed = navigationChanged || metadataChanged || acceptedInputs.current.stamp !== citationStamp
      || acceptedInputs.current.evidenceRevision !== evidenceRevision;
    acceptedInputs.current = { stamp: citationStamp, evidenceRevision, metadata, generation: media.reader_generation, navigationKey };
    for (const id of childPublications.current.keys()) if (!children.has(id)) childPublications.current.delete(id);
    for (const [id, state] of children) {
      if (state.status !== "ready") continue;
      const value = state.observation;
      const processing = value?.processing;
      const signature = JSON.stringify(value === null ? null : [
        processing?.reader_generation, processing?.capabilities, processing?.transcript_reader_key,
        processing?.transcript_coverage, processing?.last_error_code,
        value.metadata_enrichment.last_enriched_at,
      ]);
      if (childPublications.current.get(id) !== signature) {
        childPublications.current.set(id, signature);
        changed = true;
      }
    }
    // Each observed input invalidates once, including while its response is pending.
    // Phase-only updates leave prose alone; hiding retains the accepted facts.
    if (generationChanged && media.reader_generation !== null && Number(doc.identity.slice(1).split(":", 1)[0]) !== media.reader_generation)
      reader.reload(media.reader_generation);
    else if (changed) reader.reload();
  }, [children, citationStamp, doc, evidenceRevision, lease, media.reader_generation, media.title, observing, readable, reader, snapshot, transcript]);
  const pendingTranscriptFocus = useRef(false);
  const holdTranscriptFocus = useCallback(() => {
    const element = root.current;
    if (!element) return;
    pendingTranscriptFocus.current = true;
    element.focus({ preventScroll: true });
  }, []);
  const cancelTranscriptFocus = useCallback((event: FocusEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) pendingTranscriptFocus.current = false;
  }, []);
  useLayoutEffect(() => {
    if (!paneActive) pendingTranscriptFocus.current = false;
    else if (pendingTranscriptFocus.current && readable && restored) {
      pendingTranscriptFocus.current = false;
      if (document.activeElement === root.current) reader.focusSource();
    }
  }, [paneActive, readable, reader, restored]);
  // unreadable media scrolls its own state page; the reader publishes its port itself.
  useLayoutEffect(() => {
    const element = root.current;
    if (readable || !element) return;
    return publishPaneScroll(element);
  }, [readable]);
  // Only an available reader owns reading progress to settle.
  useEffect(() => {
    if (!readable || progress === null) return;
    return holdProgress({
      prepare: (mediaId) => mediaId === id ? reader.prepareProgressFence() : Promise.resolve(),
      reconcile: (mediaId) => mediaId === id ? reader.reconcileProgressFence() : Promise.resolve(),
    });
  }, [id, progress, readable, reader]);

  // ---- annotations ----
  const overlayRef = useRef(overlay);
  overlayRef.current = overlay;
  const [store] = useState(() => createMediaAnnotations(authored, id, () => overlayRef.current));
  const chatStamp = useChangeStamp("Chats");
  useEffect(() => store.invalidateChats(chatStamp), [store, chatStamp]);
  const documentFailed = useReaderState(reader, (s) => s.document.status === "failed");
  const sourceAbsent = documentFailed || !readable;
  const apparatusVersion = overlay?.manifest.overlay ?? snapshot?.apparatus_changed_at ?? null;
  useEffect(() => {
    if (doc) store.bind(doc, apparatusVersion);
    else if (sourceAbsent) store.bind(null, null);
  }, [apparatusVersion, doc, sourceAbsent, store]);
  const annotations = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  const readingViewport = useReaderState(reader, (s) => s.viewport);
  const restedViewport = useSettled(readingViewport, 150);
  useEffect(() => {
    const remote = annotations.remote;
    const current = reader.getState().document;
    if (!readingViewport || readingViewport !== restedViewport || remote.status !== "ready" || current.status !== "ready" ||
      remote.data.identity !== current.doc.identity || readingViewport.identity !== current.doc.identity) return;
    store.wantNotes(near(remote.data.evidence.roots, current.doc, current.structure, readingViewport));
  }, [annotations.remote, reader, readingViewport, restedViewport, store]);
  useFailedReadRepair(observing && annotations.remoteRead.failed, annotations.remoteRead.running, () => {
    if (liveObservation.current && document.visibilityState === "visible") store.refresh();
  });
  const positionFeedback = usePositionFeedback();
  const [openKey, setOpenKey] = useState<EvidenceOpenRequest | null>(null);
  const latestOpenRequest = useRef<EvidenceOpenRequest | null>(null);
  const pendingEvidenceArrival = useRef<AbortSignal | null>(null);
  const connectionsOpen = runtime.secondaryPane?.visibility === "visible"
    && runtime.secondaryPane.active_surface_id === "resource-connections";
  const revealOwner = useRef({ companion, connectionsOpen, retire: null as (() => void) | null });
  revealOwner.current.companion = companion;
  useLayoutEffect(() => {
    const owner = revealOwner.current;
    if (owner.connectionsOpen && !connectionsOpen) owner.retire?.();
    owner.connectionsOpen = connectionsOpen;
  }, [connectionsOpen]);
  const requestVisit = useRef<string | null>(runtime.visitId);
  requestVisit.current = runtime.visitId;
  // One visit owns the latest reveal; retiring it settles delivery exactly once.
  const requestEvidence = useCallback((item: string, context: SourceArrivalContext | null): Promise<boolean> => {
    if (requestVisit.current !== runtime.visitId || context?.signal.aborted) return Promise.resolve(false);
    latestOpenRequest.current?.onResolved(null);
    return new Promise((resolve) => {
      const abort = () => request.onResolved(null);
      const request: EvidenceOpenRequest = {
        id: item,
        isCurrent: () => latestOpenRequest.current === request && requestVisit.current === runtime.visitId && !context?.signal.aborted,
        onResolved: (element) => {
          if (latestOpenRequest.current !== request) return;
          const current = request.isCurrent();
          latestOpenRequest.current = null;
          context?.signal.removeEventListener("abort", abort);
          setOpenKey((owned) => owned === request ? null : owned);
          if (current && element && context?.mayFocus(element)) {
            const focus = element.querySelector<HTMLElement>("[data-resource-primary]") ?? element;
            if (focus.tabIndex < 0) focus.tabIndex = -1;
            focus.focus({ preventScroll: true });
          }
          resolve(current && element !== null);
        },
      };
      latestOpenRequest.current = request;
      context?.signal.addEventListener("abort", abort, { once: true });
      setOpenKey(request);
    });
  }, [runtime.visitId]);
  useLayoutEffect(() => {
    const owner = revealOwner.current;
    requestVisit.current = runtime.visitId;
    return () => {
      if (requestVisit.current === runtime.visitId) requestVisit.current = null;
      owner.retire?.();
      latestOpenRequest.current?.onResolved(null);
    };
  }, [runtime.visitId]);

  // ---- playback: the global player, or a video's own embed ----
  const [videoAt, setVideoAt] = useState<number | null>(null);
  const seek = useCallback((ms: number) => {
    if (media.kind === "video") return setVideoAt(ms);
    if (media.kind !== "podcast_episode") return;
    run({
      ref: `media:${id}`, id: "Playback", label: "play", feedbackLabel: "play", title: media.title,
      confirmation: null, tracked: false,
      execute: () => playAudio({ mediaId: id, knownDescriptor: media.playerDescriptor, positionMs: ms, source: null, recapture: false }),
    });
  }, [id, media, playAudio, run]);

  // The chosen pane alone resolves, positions and paints a source arrival.
  const [inspection, setInspection] = useState<ActiveInspection | null>(null);
  async function deliverEvidence(itemId: string, identity: string, context: SourceArrivalContext): Promise<SourceArrivalOutcome> {
    if (context.restored) return "Applied";
    latestOpenRequest.current?.onResolved(null);
    pendingEvidenceArrival.current = context.signal;
    try {
      // local items are complete once read; remote evidence may still be arriving.
      const found = await new Promise<boolean | null>((resolve) => {
        let unsubscribe = () => {};
        const settle = (value: boolean | null) => { unsubscribe(); context.signal.removeEventListener("abort", abort); resolve(value); };
        const abort = () => settle(null);
        const check = () => {
          const current = store.getState();
          if (current.local.status === "loading") return;
          if (current.local.annotations.some(annotation => annotation.id === itemId || annotation.ref === itemId)) return settle(true);
          if (current.remote.status === "ready" && current.remote.data.identity === identity &&
            current.remote.data.evidence.roots.some((root) => matchesEvidence(root, itemId))) return settle(true);
          if (!doc || !store.isMapPending(doc)) settle(false);
        };
        unsubscribe = store.subscribe(check);
        context.signal.addEventListener("abort", abort, { once: true });
        if (context.signal.aborted) abort(); else check();
      });
      if (context.signal.aborted || found === null) return "Cancelled";
      if (!found) return "Unavailable";
      const delivered = requestEvidence(itemId, context);
      requestSecondarySurface("resource-connections");
      const applied = await delivered;
      return context.signal.aborted ? "Cancelled" : applied ? "Applied" : "Unavailable";
    } finally {
      if (pendingEvidenceArrival.current === context.signal) pendingEvidenceArrival.current = null;
    }
  }
  function revealLandedPassage(landed: ActiveInspection, context: SourceArrivalContext) {
    const anchor = landed.anchors[0];
    if (!doc || context.purpose !== "Open" || context.restored || context.signal.aborted
      || landed.precision !== "exact" || landed.anchors.length !== 1 || !anchor) return;
    revealOwner.current.retire?.();
    const owner = revealOwner.current;
    const controller = new AbortController();
    let unsubscribe = () => {};
    const retire = () => {
      unsubscribe();
      controller.abort();
      context.signal.removeEventListener("abort", retire);
      if (owner.retire === retire) owner.retire = null;
    };
    owner.retire = retire;
    context.signal.addEventListener("abort", retire, { once: true });
    const resolve = () => {
      const current = reader.getState().document;
      if (controller.signal.aborted || requestVisit.current !== runtime.visitId || current.status !== "ready"
        || current.doc.identity !== doc.identity || current.doc.generation !== doc.generation) return retire();
      const state = store.getState();
      if (state.local.status === "loading") return;
      const local = state.local.annotations.find(annotation =>
        annotation.placement.kind === "placed" && sameAnchor(annotation.placement.anchor, anchor));
      const remote = state.remote;
      const root = local || remote.status !== "ready" || remote.data.identity !== doc.identity ? null
        : remote.data.evidence.roots.filter(root => {
          if (root.content.kind === "SourceReference") return false;
          const placed = passageAnchor(root.resolution, doc);
          return placed !== null && sameAnchor(placed, anchor);
        }).sort((a, b) => evidenceRootKey(a).localeCompare(evidenceRootKey(b)))[0];
      const item = local?.id ?? (root ? evidenceRootKey(root) : null);
      if (item === null) {
        if (!store.isMapPending(doc)) retire();
        return;
      }
      unsubscribe();
      setHidden(current => {
        if (root && [...facets(root)].some(facet => !current.has(facet))) return current;
        const type = root ? revealFacet(root, item, current) : "highlights";
        if (!current.has(type)) return current;
        const next = new Set(current);
        next.delete(type);
        return next;
      });
      if (owner.companion === "Column") requestSecondarySurface("resource-connections");
      // Revealing a row leaves the arrival's source focus in place.
      void requestEvidence(item, { ...context, signal: controller.signal, mayFocus: () => false }).then(retire);
    };
    unsubscribe = store.subscribe(resolve);
    resolve();
  }

  function paintLandedPassage(paint: Omit<ActiveInspection, "activationId">, context: SourceArrivalContext) {
    const landed = { ...paint, activationId: context.activationId };
    setInspection(landed);
    context.signal.addEventListener("abort", () => {
      setInspection(current => current?.activationId === context.activationId ? null : current);
    }, { once: true });
    revealLandedPassage(landed, context);
  }

  /** A highlight arrives from local authored state: its placed passage, else its evidence row. */
  async function deliverHighlight(highlightId: string, context: SourceArrivalContext): Promise<SourceArrivalOutcome> {
    if (context.restored) return "Applied";
    const annotation = await new Promise<ReaderAnnotation | null | undefined>((resolve) => {
      let unsubscribe = () => {};
      const settle = (value: ReaderAnnotation | null | undefined) => { unsubscribe(); context.signal.removeEventListener("abort", abort); resolve(value); };
      const abort = () => settle(undefined);
      const check = () => { if (store.getState().local.status !== "loading") settle(store.annotation(highlightId)); };
      unsubscribe = store.subscribe(check);
      context.signal.addEventListener("abort", abort, { once: true });
      if (context.signal.aborted) abort(); else check();
    });
    if (annotation === undefined || context.signal.aborted) return "Cancelled";
    if (!annotation || !doc) return "Unavailable";
    if (annotation.placement.kind !== "placed") return deliverEvidence(annotation.id, doc.identity, context);
    const anchor = annotation.placement.anchor;
    const outcome = await reader.inspect({ signal: context.signal, target: anchor.kind === "text"
      ? { kind: "range", unit: anchor.unit, start: anchor.start, end: anchor.end } : { kind: "quads", page: anchor.page, quads: anchor.quads } });
    switch (outcome.kind) {
      case "Unavailable": return "FailureHandled";
      case "Cancelled": return "Cancelled";
      case "Arrived":
      case "Unchanged": break;
      default: assertNever(outcome);
    }
    paintLandedPassage({ identity: doc.identity, anchors: [anchor], pages: [], precision: "exact" }, context);
    if (context.mayFocus()) reader.focusSource();
    return "Applied";
  }
  const arrival = useSourceArrival({
    resolveLocally: overlay && doc ? (target, signal) => resolveEditionArrival(overlay, doc, target, signal) : undefined,
    ready: restored || !readable,
    sourceIdentity: doc?.identity ?? null,
    restoreVisit: {
      visitId: runtime.visitId,
      sourceIdentity: doc?.identity ?? null,
      outcome: !readable ? "Absent" : !restored ? "Pending" : !savedView || savedView.identity !== doc?.identity ? "Absent"
        : viewRestoration?.snapshot === savedView && viewRestoration.sourceIdentity === doc?.identity ? viewRestoration.outcome : "Pending",
    },
    onAttempt: (_signal, target) => {
      if (target.kind === "reader_destination" && target.destination.target.kind === "pdf_find") findRef.current?.clear();
      reader.retireNavigationAttempt();
      forkMiss(null);
    },
    apply: async (result, context) => {
      if (context.signal.aborted) return "Cancelled";
      if (result.kind === "resource") {
        if (result.resource_ref !== `media:${id}`) return "Unavailable";
        if (context.mayFocus()) reader.focusSource();
        return "Applied";
      }
      if (result.kind === "highlight") return deliverHighlight(result.highlight_id, context);
      if (result.kind === "passage") return openSavedPassage(reader, doc, id, result, context, value => {
        setInspection(value);
        if (value !== null && typeof value !== "function") revealLandedPassage(value, context);
      });
      const destination: ReaderDestination | null = result.kind === "reader_destination" ? result.destination : null;
      let sourcePoint: ReturnType<typeof targetOfLiveLocation> = null;
      if (result.kind === "source" && (result.source.location.kind === "point" || result.source.location.kind === "live")) {
        if (!doc) return "Unavailable";
        sourcePoint = result.source.location.kind === "live" ? targetOfLiveLocation(result.source.location, doc) : targetOfSourcePoint(result.source.location, doc);
        if (sourcePoint === null) return "Unavailable";
      }
      if (destination !== null || sourcePoint !== null) {
        if (!doc) return "Unavailable";
        if (destination?.target.kind === "evidence_item") {
          return deliverEvidence(destination.target.item_id, destination.source_identity, context);
        }
        const target = sourcePoint ?? (destination !== null ? destinationTarget(destination, reader) : null);
        if (!target) return "Unavailable";
        if (!context.restored) {
          const outcome = await reader.inspect({ target, signal: context.signal,
            opening: destination !== null && context.purpose === "Open" && context.activationId === openingActivation,
          });
          switch (outcome.kind) {
            case "Unavailable": {
              if (target.kind !== "pdf_find") return "FailureHandled";
              const failure = reader.getState().navigation.failure;
              if (failure) reader.dismissNavigationFailure(failure);
              return "Unavailable";
            }
            case "Cancelled": return "Cancelled";
            case "Arrived":
            case "Unchanged": break;
            default: assertNever(outcome);
          }
        } else if (target.kind === "pdf_find" && !await reader.restorePdfFind(target, context.signal)) {
          return context.signal.aborted ? "Cancelled" : "Unavailable";
        }
        if (context.signal.aborted) return "Cancelled";
        if (target.kind === "range" || target.kind === "quads") {
          const anchor: MarkAnchor = target.kind === "range"
            ? { ...target, kind: "text" } : { ...target, kind: "pdf" };
          paintLandedPassage({ identity: doc.identity, anchors: [anchor], pages: [], precision: "exact" }, context);
        }
        if (context.mayFocus()) reader.focusSource();
        return "Applied";
      }
      if (result.kind !== "source") return "Unavailable";
      const source = result.source;
      if (source.location.kind === "resource") {
        if (context.mayFocus()) {
          if (doc) reader.focusSource();
          else if (root.current) { root.current.tabIndex = -1; root.current.focus({ preventScroll: true }); }
        }
        return "Applied";
      }
      if (source.location.kind === "x_post") {
        if (doc?.kind !== "text") return "Unavailable";
        const captureId = source.location.capture_id;
        const units = doc.units.filter(unit => unit.xPost?.relation === "primary" && unit.xPost.owner?.capture_id === captureId);
        if (units.length !== 1) return "Unavailable";
        if (!context.restored) {
          const outcome = await reader.inspect({ target: { kind: "point", point: { kind: "text", unit: units[0].id, offset: 0 } }, signal: context.signal });
          if (outcome.kind === "Cancelled") return "Cancelled";
          if (outcome.kind === "Unavailable") return "FailureHandled";
        }
        if (context.signal.aborted) return "Cancelled";
        if (context.mayFocus()) reader.focusSource();
        return "Applied";
      }
      if (!doc || source.location.kind !== "located") return "Unavailable";
      const { locator, precision, source_identity, apparatus_reference_id } = source.location;
      if (locator.type === "x_capture_offsets") {
        if (source_identity !== locator.capture_id || doc.kind !== "text") return "Unavailable";
        const unit = doc.units.find(item => {
          const owner = item.xPost?.owner;
          return owner != null && owner.capture_id === locator.capture_id && owner.fragment_id === locator.fragment_id;
        });
        if (!unit || locator.end_offset > unit.length || locator.text_quote_selector && Array.from(unit.text).slice(locator.start_offset, locator.end_offset).join("") !== locator.text_quote_selector.exact) return "Unavailable";
      } else if (source_identity === null || source_identity !== readingPublicationIdentity(doc)) return "Unavailable";
      if (apparatus_reference_id !== null) {
        return deliverEvidence(`reader_apparatus_item:${apparatus_reference_id}`, doc.identity, context);
      }
      if ((locator.type === "web_text_offsets" || locator.type === "epub_fragment_offsets") && doc.kind === "text") {
        const unit = sourceUnit(doc, locator.fragment_id);
        const range = localRange(unit, locator.start_offset, locator.end_offset);
        if (!unit || !range) return "Unavailable";
        if (locator.text_quote_selector) {
          const selected = Array.from(unit.text).slice(range.start, range.end).join("");
          if (normalize(selected).text !== normalize(locator.text_quote_selector.exact).text) return "Unavailable";
        }
      }
      if (locator.type === "transcript_time_range" && doc.kind === "text" && locator.text_quote_selector) {
        const actual = doc.units.filter((unit) => unit.time && unit.time.endMs > locator.t_start_ms && unit.time.startMs < locator.t_end_ms).map((unit) => unit.text).join("\n");
        if (actual !== locator.text_quote_selector.exact) return "Unavailable";
      }
      const target = targetOfLocator(locator, doc);
      const paint = inspectionOfLocator(locator, doc, precision);
      if (!target || !paint) return "Unavailable";
      if (!context.restored) {
        const outcome = await reader.inspect({ target, signal: context.signal });
        switch (outcome.kind) {
          case "Unavailable": return "FailureHandled";
          case "Cancelled": return "Cancelled";
          case "Arrived":
          case "Unchanged": break;
          default: assertNever(outcome);
        }
      }
      const current = reader.getState().document;
      if (context.signal.aborted) return "Cancelled";
      if (current.status !== "ready" || current.doc.identity !== doc.identity) return "Unavailable";
      paintLandedPassage(paint, context);
      if (context.mayFocus()) reader.focusSource();
      return "Applied";
    },
  });
  arrivalRef.current = arrival;
  useArrivalFailure(arrival.failure);
  const { clear: clearArrival } = arrival;
  const priorNavigationMode = useRef(navigationMode);
  useEffect(() => {
    const returned = priorNavigationMode.current !== "Reading" && navigationMode === "Reading";
    priorNavigationMode.current = navigationMode;
    if (returned) {
      revealOwner.current.retire?.();
      if (inspection) clearArrival();
    }
  }, [clearArrival, inspection, navigationMode]);

  const openEvidence = useCallback((item: string | null) => {
    if (requestVisit.current !== runtime.visitId) return;
    revealOwner.current.retire?.();
    // Clear only a pending explicit evidence arrival, including its initial map wait.
    if (pendingEvidenceArrival.current && !pendingEvidenceArrival.current.aborted) clearArrival();
    if (item) {
      const remote = store.getState().remote;
      const owner = remote.status === "ready" ? remote.data.evidence.roots.find(root => root.content.kind === "SourceReference" && matchesEvidence(root, item)) : undefined;
      if (owner) store.pressNote(owner.ref);
      void requestEvidence(item, null);
    } else latestOpenRequest.current?.onResolved(null);
    requestSecondarySurface("resource-connections");
  }, [clearArrival, requestEvidence, requestSecondarySurface, runtime.visitId, store]);
  const canQuote = media.capabilities?.can_quote === true;
  const marks = annotations.local.status === "ready" ? annotations.decorations.marks : null;
  // the host knows its own title and a part's source title; other owners keep their stubs.
  const sourceLabel = useCallback((sourceRef: string) => sourceRef === `media:${id}` ? { kind: media.kind, label: media.title }
    : doc?.kind === "text" && doc.units.some(unit => unit.xPost?.owner && `fragment:${unit.xPost.owner.fragment_id}` === sourceRef) ? { kind: "x_capture", label: "post" }
    : media.part_source && doc?.kind === "text" && doc.part && sourceRef === `media:${doc.part.mediaId}` ? { kind: "media", label: media.part_source.title }
    : null, [doc, id, media]);
  const verbs = useAnnotationVerbs({ reader, mediaId: id, sourceLabel, isMobile, canQuote, active: paneActive && presented, store, marks, openEvidence });
  verbsRef.current = { isMobile, verbs };

  const [ink, setInk] = useState<Ink | null>(null);
  const stroke = ink && paneActive && presented && ink.passage.identity === doc?.identity ? ink : null;
  const completeInk = useCallback((id: string) => setInk(current => current?.id === id ? null : current), []);
  useLayoutEffect(() => {
    if (!ink) return;
    if (!stroke) { completeInk(ink.id); return; }
    let published = false;
    const check = () => {
      const mark = store.annotation(ink.id);
      if (mark ? mark.color !== ink.color || mark.placement.kind !== "placed" : published) completeInk(ink.id);
      published ||= mark !== null;
    };
    check();
    return store.subscribe(check);
  }, [ink, stroke, completeInk, store]);
  const forcedColours = useSyncExternalStore(subscribeForcedColours, () => matchMedia(FORCED_COLOURS).matches, () => false);
  const pencils = useMemo(() => {
    const marks: Mark[] = [];
    const byEntry = new Map<string, MarkAnchor>();
    for (const {anchor, entries} of annotations.pencils) {
      const admitted = entries.filter(entry => [...entry.facets].some(facet => !hidden.has(facet)));
      if (!admitted.length) continue;
      if (!forcedColours) marks.push({ id: admitted[0].id, ink: { kind: "pencil" }, anchor });
      for (const entry of admitted) byEntry.set(entry.id, anchor);
    }
    return { marks, byEntry };
  }, [annotations.pencils, forcedColours, hidden]);
  const inkId = stroke?.id;
  const decorations = useMemo<Decorations>(() => {
    const id = verbs.hovered;
    const anchor = id === null ? undefined : pencils.byEntry.get(id);
    return {
      ...annotations.decorations,
      marks: [...annotations.decorations.marks.filter(mark => mark.id !== inkId), ...pencils.marks],
      focused: verbs.focused,
      hovered: anchor ? { kind: "passage", anchor } : id === null ? null : { kind: "mark", id },
    };
  }, [annotations.decorations, inkId, pencils, verbs.focused, verbs.hovered]);
  const paintedMarks = useRef(decorations.marks);
  useLayoutEffect(() => { paintedMarks.current = decorations.marks; }, [decorations.marks]);
  const activePassage = verbs.composer.activePassage;
  const strokeOwnsPassage = stroke && activePassage?.identity === stroke.passage.identity && sameAnchor(activePassage.anchor, stroke.passage.anchor);

  // ---- find ----
  const findSource = useReaderState(reader, (s) => s.restored ? s.find : null);
  const find = useFind({ ownerKey: paneSourceKey(runtime), source: findSource,
    onSearchIntent: () => arrival.supersede({ preserveSignal: null, retireFailure: true }),
  });
  findRef.current = find;

  // ---- evidence and chrome ----
  const showLemma = useCallback((anchor: MarkAnchor, event: TargetActivationEvent) => {
    if (!doc) return;
    const target: ReaderTarget = anchor.kind === "text"
      ? { ...anchor, kind: "range" } : { ...anchor, kind: "quads" };
    const paint = () => {
      const current = reader.getState().document;
      if (current.status === "ready" && current.doc.identity === doc.identity && current.doc.generation === doc.generation)
        setInspection({ identity: doc.identity, anchors: [anchor], pages: [], precision: "exact", activationId: "lemma" });
    };
    const show = () => {
      revealOwner.current.retire?.();
      if (companion !== "Column") {
        runtime.closeSecondaryPane({ restoreFocus: false });
        reader.focusSource();
      }
      const bounds = reader.measureBounds();
      const geometry = reader.measurePassage({ identity: doc.identity, anchor });
      if (bounds && geometry && geometry.rect.bottom > bounds.top && geometry.rect.top < bounds.bottom) {
        reader.retireNavigationAttempt();
        clearArrival();
        paint();
      } else void reader.inspect({ target }).then(outcome => {
        if (outcome.kind === "Arrived" || outcome.kind === "Unchanged") paint();
      });
    };
    const portable = sourceTarget(doc, target);
    if (portable) activateReaderDestination(reader, { source_identity: doc.identity, target: portable }, event, show);
    else {
      const activation = workspaceTargetActivationIntent(event);
      if (activation.kind === "Open" && activation.intent === "default") {
        event.preventDefault();
        show();
      }
    }
  }, [clearArrival, companion, doc, reader, runtime]);
  const { noteEdit, annotate, hover, closeNoteEdit, relocate } = verbs;
  const actions = useMemo<EvidenceActions>(
    () => ({
      verbs: { noteEdit, annotate, hover, closeNoteEdit, relocate },
      sourceContext: media.kind !== "text_part",
      mediaLabel: media.title,
      mediaLanguage: media.language ?? undefined,
      show: showLemma,
      refresh: store.refresh,
      wantNotes: store.wantNotes,
      pressNote: store.pressNote,
    }),
    [annotate, closeNoteEdit, hover, media.kind, media.language, media.title, noteEdit, relocate, showLemma, store],
  );
  const evidence = useMemo(
    () => (
      <EditionOverlay value={overlay}>
        <EvidencePane
          key={runtime.visitId}
          state={annotations}
          reader={reader}
          actions={actions}
          openKey={openKey}
          onRetry={store.refresh}
          sourceAbsent={sourceAbsent}
          hidden={hidden}
          setHidden={setHidden}
        />
      </EditionOverlay>
    ),
    [actions, annotations, hidden, openKey, overlay, reader, runtime.visitId, sourceAbsent, store],
  );
  const contents = useMemo(
    () =>
      doc?.kind === "text" && (media.kind === "text_part" || media.kind === "epub" || media.kind === "web_article" || doc.toc.length > 0 || doc.sourceIssues.length > 0) ? (
        <HostedContents id={id} media={media} reader={reader} observation={snapshot} focusTarget={() => root.current?.querySelector<HTMLElement>("[data-pane-content]") ?? null} />
      ) : undefined,
    [doc, id, media, reader, snapshot],
  );
  const markerTarget = useCallback((marker: string): ReaderDestination["target"] => {
    const embed = doc?.kind === "text" ? doc.embeds.find((entry) => `embed:${entry.id}` === marker) : null;
    const unit = embed?.fragment_id;
    return unit ? { kind: "point", point: { kind: "text", unit, offset: embed?.locator.canonical_start_offset ?? 0 } }
      : { kind: "evidence_item", item_id: marker };
  }, [doc]);
  const onMarker = useCallback((marker: string) => {
    const target = markerTarget(marker);
    if (target.kind === "evidence_item") openEvidence(target.item_id);
    else void reader.inspect({ target });
  }, [markerTarget, openEvidence, reader]);
  const apparatusDestination = useCallback((key: string): ReaderDestination | null => {
    const remote = annotations.remote;
    if (!doc || remote.status !== "ready" || remote.data.identity !== doc.identity) return null;
    const root = remote.data.evidence.roots.find((root) => matchesEvidence(root, key));
    return root ? { source_identity: doc.identity, target: { kind: "evidence_item", item_id: key } } : null;
  }, [annotations.remote, doc]);
  const speak = useActiveRegion();
  const bounds = verbs.bounds;
  const boundsPrompt: Line | null = !bounds ? null : bounds.issue ?? (bounds.phase === "Submitting" ? null : { fact: bounds.scope.kind === "quote"
    ? "select text matching the original quote." : bounds.scope.kind === "page" ? "select the new passage on this page." : "select the new passage in this section." });
  const { head, summary, sizeSheet } = useReaderChrome({
    media,
    // a refresh that finds the item gone retires its inspector; any other refresh failure says nothing.
    gone: record.error?.code === "E_MEDIA_NOT_FOUND",
    reader,
    find,
    readable,
    contents,
    evidence,
    markers: annotations.markers,
    onMarker,
    markerTarget,
    isMobile,
    paneActive,
  });
  useReaderActivity(id, reader, root, paneActive, isMobile);

  // ---- render ----
  const sourceLine = mediaSourceLine(media.processing_status, media.last_error_code);
  const feedSourceHref = media.canonical_source_url;
  const transcriptChrome = transcript ? (
    <TranscriptChrome media={media} connected={ctx.online} paneActive={paneActive} videoAt={videoAt} onSeek={seek} reader={reader}
      transcriptReaderKey={snapshot?.transcript_reader_key ?? null} />
  ) : null;
  if (!readable)
    return (
      <div className={styles.stateScrollport} data-mobile={isMobile} ref={root} tabIndex={-1} onBlurCapture={cancelTranscriptFocus}>
        <div className={styles.state}>
          {transcriptChrome}
          {transcript && media.processing_status !== "suspended" ? (
            <TranscriptState media={media} holdFocus={holdTranscriptFocus} />
          ) : sourceLine ? (
            media.processing_status === "failed" ? <Fact line={sourceLine} speak={speak} />
              : <Fact line={sourceLine} speak={speak} verbs={[{ label: "view imports", href: "/imports",
                onActivate: (event) => activateTargetLink({ event, runtime, target: { href: "/imports" } }) }]} />
          ) : (
            <Fact line={{ fact: "preparing this item for reading." }} speak={speak} />
          )}
        </div>
      </div>
    );

  const finished = row && summaries.resolve(row.media_summary)?.consumption.state === "Finished";
  const next = finished ? lecternNext(lectern, id, "Readable") : null;
  // Finish and leave the Lectern (its Undo puts the row back), then open the row the prompt named.
  const openNext = (target: LecternItem, intent: OpenIntent) => run({
    ref: `media:${id}`,
    id: "Consumption",
    label: "finish and open next",
    feedbackLabel: "finish and open next",
    title: media.title,
    confirmation: null,
    tracked: true,
    execute: () => openAsyncResult({ ctx, originPaneId: runtime.paneId, intent, create: async () => {
      await ctx.consumption.finish(id, { title: media.title, leaveLectern: true });
      const { media_id: mediaId, title } = target.media_summary;
      return { target: { href: `/media/${mediaId}`, labelHint: title }, title: "marked finished", openLabel: "open next" };
    } }),
  });
  const prompt = next ? <LecternNextPrompt title={next.media_summary.title} onSelect={(intent) => openNext(next, intent)} /> : null;
  const embeds = doc?.kind === "text" ? doc.embeds : [];

  return (
    <div className={styles.layout} ref={root} tabIndex={-1} onBlurCapture={cancelTranscriptFocus}>
      <HostedReaderView
        mediaId={id}
        transcriptReaderKey={snapshot?.transcript_reader_key ?? null}
        reader={reader}
        head={head}
        isMobile={isMobile}
        lang={media.language ?? undefined}
        showCaptureTitle={false}
        failure={(error, retry) => isApiError(error) ? <Failed error={error} noun="this document’s contents" retry={retry} /> : null}
        saveFailure={positionFeedback.saveFailure}
        loadFailure={positionFeedback.loadFailure}
        decorations={decorations}
        inspection={inspection}
        activePassage={strokeOwnsPassage ? null : activePassage}
        onSelection={media.capabilities?.can_highlight === false ? undefined : verbs.onSelection}
        onMarks={verbs.onMarks}
        onApparatus={(key, _rect, kind, intent) => {
          if (kind !== "activate") return;
          if (intent !== "new_pane") return openEvidence(key);
          const destination = apparatusDestination(key);
          if (!destination) return forkMiss("couldn’t open that location.");
          reader.navigation!.activate(destination, intent, () => openEvidence(key));
        }}
        apparatusDestination={apparatusDestination}
        onSeekTime={transcript ? seek : undefined}
        renderPostActions={(unit) => unit.xPost ? <PostActions key={JSON.stringify([unit.id, unit.xPost.owner?.capture_id ?? null])} post={unit.xPost} hostMediaId={id} state={postSaves} /> : null}
        renderCitation={citation => <ReaderCitation {...citation} />}
        renderEmbed={(occurrence) => {
          const embed = embeds.find((e) => e.occurrence_key === occurrence);
          return embed ? <EmbedCard embed={embed} reader={reader} /> : null;
        }}
        before={
          <>
            <PostSaveReadFailure state={postSaves} />
            {transcriptChrome}
          </>
        }
        lane={
          <>
            {!isMobile && boundsPrompt ? <Fact line={boundsPrompt} speak={speak}
              verbs={bounds?.phase === "Selecting" ? [{ label: "cancel", commandKey: "CancelHighlightBounds", run: verbs.cancelBounds }] : undefined} /> : null}
            {inspection && inspection.precision !== "exact" ? <Fact speak={speak}
              line={{ fact: inspection.precision === "time" ? "located by time, not by text." : "this location is approximate." }} /> : null}
            {media.provider === "x" && media.processing_status === "failed" ? <Fact speak={speak}
              line={media.last_error_code === "E_X_IDENTITY_CONFLICT"
                ? { fact: "these saved threads overlap and need repair.", reason: "both are kept." }
                : { fact: "couldn’t refresh from x.", reason: "the saved copy is kept." }} /> : null}
            {doc?.kind === "text" && doc.transcriptCoverage === "partial" ? <Fact line={{ fact: "this transcript is partial." }} /> : null}
            {doc?.kind === "text" && detail.reader_generation === Number(doc.identity.slice(1).split(":", 1)[0])
              && (media.feed_content_extent === "excerpt" || media.feed_content_extent === "unknown") ? <Fact
                line={{ fact: media.feed_content_extent === "excerpt" ? "feed excerpt" : "feed content; full article not yet available" }}
                verbs={feedSourceHref === null ? undefined : [{ label: "open source", href: feedSourceHref,
                  onActivate: event => activateTargetLink({ event, runtime, target: { href: feedSourceHref } }) }]} /> : null}
          </>
        }
        end={
          doc?.kind === "text" && doc.format !== "transcript" ? (
            <>
              {summary?.consumption.state === "Finished" ? <HereEnds mediaId={id} title={summary.title} />
                : <p>{media.kind === "text_part" ? "end of piece" : doc.format === "epub" ? "End of book" : "End of article"}</p>}
              {prompt}
            </>
          ) : null
        }
      />
      {stroke ? <InkStroke key={stroke.id} ink={stroke} reader={reader} onComplete={completeInk} /> : null}
      {media.kind === "pdf" ? prompt : null}
      {isMobile ? <PositionRibbon reader={reader} /> : null}
      {sizeSheet}
      <SelectionDock
        onMarked={(markId, passage, color) => {
          const pane = root.current;
          // A late receipt cannot rewind a mark the reader has already painted.
          if (pane && !paintedMarks.current.some(mark => mark.id === markId)) setInk(measureInk(reader, pane, markId, passage, color));
        }}
        verbs={verbs}
        reader={reader}
        readerScrollport={readerScrollport}
        store={store}
        isMobile={isMobile}
        returnFocus={returnFocus}
        sharePiece={media.kind === "text_part" ? trigger => openShare(resourceShareTarget(`media:${id}`), anchoredShareOpenOptions(trigger, () => root.current)) : null}
      />
    </div>
  );
}
