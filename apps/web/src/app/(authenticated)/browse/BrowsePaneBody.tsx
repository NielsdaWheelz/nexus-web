"use client";
import SuggestionsSection from "@/components/collections/SuggestionsSection";
import { useSuggestions } from "@/lib/useSuggestions";

// Browse fans a query out to independent source sections. Each shared list owns traversal,
// errors and its pane-visit snapshot, and reports its cold read to the body. The body owns one
// rule: once every section has failed with one transport, it says so once, and the sections stay
// mounted, quiet and hidden, because each owns the read that can recover. While that sentence may
// still come, a failed section waits quiet in its ruling. Rereading cold sections stand in a ruling.

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { feedActionFacts } from "@/lib/actions/inlineActions";
import { useActionRuntime } from "@/lib/actions/ResourceActionsProvider";
import { useFeedActionFacts } from "@/lib/feeds/useFeedActionFacts";
import CollectionView from "@/components/collections/CollectionView";
import DiscoveryTail from "@/components/collections/DiscoveryTail";
import useCollectionReadFeedback from "@/components/collections/useCollectionReadFeedback";
import { Fact, Failed } from "@/components/feedback/Fact";
import { Ruling } from "@/components/feedback/Ruling";
import PaneSurface from "@/components/ui/PaneSurface";
import ButtonLink from "@/components/ui/ButtonLink";
import type { PaneCollation } from "@/lib/panes/collation";
import { usePaneChrome } from "@/lib/panes/paneChrome";
import type { ApiError } from "@/lib/api/client";
import { transportOf } from "@/lib/api/failure";
import { useServerList, type ListSnapshot } from "@/lib/api/useServerList";
import { nearDiscoveryTail, useInitialDiscoveryDemand } from "@/lib/search/discoveryBoundary";
import { fetchBrowsePage, type BrowseCandidate, type BrowseKind } from "@/lib/browse/api";
import {
  BROWSE_KIND_LABELS,
  BROWSE_KINDS,
  BROWSE_SOURCE_LABELS,
  browseDraftInvalid,
  browseHref,
  browseSections,
  browseSourcesFor,
  browseSupportsNewest,
  readBrowseQuery,
  withBrowseFilters,
  type BrowseQuery,
  type BrowseSection,
} from "@/lib/browse/query";
import { presentBrowseCandidate } from "@/lib/collections/presenters/browse";
import { findPaneLandmarkFocusTarget } from "@/lib/workspace/paneDom";
import { useMediaSummaries } from "@/lib/media/MediaSummaryProvider";
import { usePaneIsPresented, usePaneRouter, usePaneSearchParams, usePaneRuntime } from "@/lib/panes/paneRuntime";
import { useLatestWorkspace } from "@/lib/workspace/store";
import { parseWorkspaceHref } from "@/lib/workspace/workspaceHref";
import { useRenderEnvironment } from "@/lib/renderEnvironment/provider";
import {
  definePaneVisitDataKey,
  usePaneReturnReady,
  usePaneForwardTravel,
  usePaneScrollMotion,
} from "@/lib/workspace/paneReturnMemento";
import { activateTargetLink } from "@/lib/panes/targetLinkActivation";
import { providerRefusal } from "./providerRefusal";
import styles from "./browse.module.css";
import FeedBrowse from "@/components/feeds/FeedBrowse";

/** A section's cold read, as far as the body's rule needs it. */
interface SectionStatus {
  readonly settled: boolean;
  readonly empty: boolean;
  /** A failed cold read the transport speaks for: neither the provider's refusal nor a refused query. */
  readonly failure: ApiError | null;
  /** The server refused the query itself; the body replaces the pane. */
  readonly invalid: boolean;
  readonly running: boolean;
  /** Stable, so a report changes only with the read. */
  readonly refetch: () => Promise<void>;
}
const keyOf = (section: BrowseSection) => `${section.kind}:${section.source}`;
const KIND_NOUNS: Readonly<Record<BrowseKind, string>> = {
  Pdf: "pdfs", Epub: "epubs", WebArticle: "web articles", Video: "videos", Podcast: "podcasts",
};
const refusedQuery = (error: ApiError) => error.code === "E_INVALID_REQUEST" || error.code === "E_INVALID_BROWSE_QUERY";

/** The draft stays with the body while submitted text owns the provider reads. */
function useBrowseCollation(query: BrowseQuery | null, onQuery: (query: BrowseQuery) => void): PaneCollation | null {
  const text = query?.text ?? "";
  const [draft, setDraft] = useState(text);
  const [committed, setCommitted] = useState(text);
  if (committed !== text) {
    setCommitted(text);
    setDraft(text);
  }
  if (query === null) return null;
  const normalized = draft.trim().normalize("NFC");
  const invalid = browseDraftInvalid(normalized);
  const sources = browseSourcesFor(query.kind);
  const youTube = browseSupportsNewest(query);
  const mixedSources = youTube && browseSections(query).length > 1;
  return {
    words: {
      label: "search across sources", value: draft, applied: query.text,
      onChange: setDraft, onClear: () => { setDraft(""); onQuery({ ...query, text: "" }); },
      standing: true, onSubmit: () => {
        if (invalid) return;
        setDraft(normalized);
        onQuery({ ...query, text: normalized });
      },
      rows: null, verbs: [],
      notice: invalid ? { kind: "Refused", line: { fact: "search text is over 200 characters or has control characters." } } : null,
      field: { "aria-keyshortcuts": "Enter Escape" },
    },
    dimensions: sources.length > 1 || query.source !== null ? [{
      kind: "One", id: "source", label: "source", rest: "any source", value: query.source,
      options: sources.map(value => ({ value, label: BROWSE_SOURCE_LABELS[value], sign: null, count: null, reason: null })),
      onChange: value => {
        const source = value === null ? null : sources.find(source => source === value);
        if (source === undefined) throw new Error("unknown browse source");
        onQuery(withBrowseFilters(query, { kind: query.kind, source }));
      },
    }] : [],
    order: youTube ? {
      value: query.sort === "Relevance" ? null : query.sort, rest: "by relevance",
      keys: [{ label: "newest", ways: [{ value: "Newest", label: null, word: "videos newest first" }] }],
      onChange: value => {
        if (value !== null && value !== "Newest") throw new Error("unknown browse order");
        onQuery({ ...query, sort: value ?? "Relevance" });
      },
      note: mixedSources ? "other sources stay by relevance." : null,
    } : null,
    reset: query.source !== null || youTube && query.sort !== "Relevance" ? () => {
      setDraft("");
      onQuery({ ...query, text: "", source: null, sort: "Relevance" });
    } : null,
  };
}

/** Each kind/source keeps its own visit snapshot and its own failure. `quiet` while the body may
 * yet speak, or speaks, for every section at once. */
function BrowseSourceSection({ queryKey, text, section, scoped, quiet, onStatus }: {
  readonly queryKey: string;
  readonly text: string;
  readonly section: BrowseSection;
  readonly scoped: boolean;
  readonly quiet: boolean;
  readonly onStatus: (key: string, status: SectionStatus) => void;
}) {
  const active = usePaneIsPresented();
  const runtime = usePaneRuntime();
  const { ctx: { mediaContinuations } } = useActionRuntime();
  const display = useRenderEnvironment();
  const headingId = useId();
  const sectionRef = useRef<HTMLElement | null>(null);
  const tail = useRef<HTMLDivElement>(null);
  const sectionKey = keyOf(section);
  const visit = useMemo(
    () => definePaneVisitDataKey<ListSnapshot<BrowseCandidate>>(`Browse.Section.${sectionKey}`),
    [sectionKey],
  );
  const scopedHref = browseHref({ text, ...section });
  const readKey = JSON.stringify(["browse", queryKey, section.kind, section.source, section.sort]);
  const list = useServerList<BrowseCandidate>({
    key: readKey,
    visit,
    stale: "",
    pageSize: 20,
    active,
    continuation: item => item.resolution.kind !== "InNexusMedia" || summaries.resolve(item.resolution.media_summary) !== null,
    id: (item) => item.kind === "OwnedMedia" ? item.resolution.action_ref : item.target,
    fetchPage: (cursor, limit, signal) => fetchBrowsePage({ q: text, ...section, cursor, limit, signal }),
  });
  // A failure over shown rows heals unseen; continuation is the read feedback's.
  const running = list.running !== null;
  const motion = usePaneScrollMotion();
  const holdingWithdrawal = list.failure?.withdrawn === true && motion !== "still";
  const cold = list.current || running || holdingWithdrawal ? null : list.failure?.error ?? null;
  const refusal = cold === null ? null : providerRefusal(cold, display);
  const invalid = cold !== null && refusedQuery(cold);
  const failure = refusal !== null || invalid ? null : cold;
  const settled = list.current || cold !== null;
  const { refetch } = list;
  const summaries = useMediaSummaries(list.items.flatMap((item) =>
    item.resolution.kind === "InNexusMedia" ? [item.resolution.media_summary] : [],
  ));
  const actionFacts = useFeedActionFacts({ scope: `Browse.${sectionKey}:${queryKey}`,
    targets: list.items.flatMap(item => item.kind === "Podcast" ? [{ kind: "Discovery" as const, target: item.target }] : []),
    refresh: `${list.current}:${list.running}:${list.requestedKey}`,
  });
  const rows = list.items.flatMap((item) => {
    if (item.resolution.kind !== "InNexusMedia") {
      return [presentBrowseCandidate(item, mediaContinuations, item.kind === "Podcast" ? {
        revalidate: () => actionFacts.revalidate({ passive: true }),
        facts: feedActionFacts(actionFacts, { kind: "Discovery", target: item.target },
          list.failure !== null ? { kind: "Failed", error: list.failure.error, retry: list.retry, retrying: list.running !== null }
            : !list.fresh || list.running !== null ? { kind: "Resolving" } : null),
      } : undefined)];
    }
    const resolution = item.resolution;
    const summary = summaries.resolve(resolution.media_summary);
    return summary === null ? [] : [presentBrowseCandidate({
      ...item, resolution: { ...resolution, media_summary: summary },
    }, mediaContinuations)];
  });
  const empty = list.complete && rows.length === 0 && list.failure === null;
  useEffect(() => {
    onStatus(sectionKey, { settled, empty, failure, invalid, running, refetch });
  }, [queryKey, onStatus, sectionKey, settled, empty, failure, invalid, running, refetch]);
  const label = BROWSE_SOURCE_LABELS[section.source];
  const canContinue = scoped && list.current && !list.complete && list.failure === null;
  usePaneForwardTravel(port => { if (canContinue && nearDiscoveryTail(port, tail.current)) list.fetchAhead(); });
  useInitialDiscoveryDemand({ key: scoped ? readKey : null, current: list.current, active: canContinue && list.active,
    viewport: () => sectionRef.current?.closest<HTMLElement>("[data-pane-content]") ?? null, run: list.fetchAhead });
  const boundary = list.current && !list.complete && list.failure === null;
  const continuedFailure = list.failure?.op === "More" && !list.failure.withdrawn ? list.failure.error : null;
  const badCursor = continuedFailure?.code === "E_REPEATED_CURSOR" || continuedFailure?.code === "E_INVALID_CURSOR";
  const continuedRefusal = continuedFailure === null ? null : providerRefusal(continuedFailure, display);
  const noun = `${KIND_NOUNS[section.kind]} from ${label.toLowerCase()}`;
  const feedback = useCollectionReadFeedback({ list: badCursor || continuedRefusal !== null || list.failure?.withdrawn === true ? { ...list, failure: null } : list, unit: { singular: "result", plural: "results" }, waiting: false, outcome: null });
  return <section ref={sectionRef} tabIndex={-1} className={styles.sourceSection} aria-labelledby={headingId}
    onKeyDownCapture={event => {
      if (!canContinue || event.shiftKey || !["Tab", "ArrowDown", "PageDown", "End"].includes(event.key)) return;
      const port = sectionRef.current?.closest<HTMLElement>("[data-pane-content]");
      if (port && nearDiscoveryTail(port, tail.current)) list.fetchAhead();
    }}>
    <h3 id={headingId} className={styles.sourceHeading}>{label}</h3>
    {list.status === "loading" || (!list.current && running) ? <Ruling />
      : refusal !== null ? <Fact line={{ fact: `couldn’t load ${noun}.`, reason: refusal.reason }}
        verbs={refusal.retry ? [{ label: "retry", commandKey: `retry ${noun}`, run: list.retry, busy: running }] : undefined} />
      : failure !== null ? quiet ? <Ruling /> : <Failed error={failure} noun={noun} retry={{ run: list.retry, busy: running }} />
      : null}
    <CollectionView
      returnScope={`Browse.${section.kind}.${section.source}`}
      rows={rows}
      status="ready"
      anchorKey={readKey}
      ariaLabel={`${label} results`}
      empty={null}
      surface={false}
    />
    {badCursor ? <Fact line={{ fact: "couldn’t load more results.", reason: "the source repeated or refused its continuation." }}
      verbs={[{ label: "refresh results", commandKey: "refresh browse source", busy: running, run: () => { void list.refetch().catch(() => {}); } }]} />
      : continuedRefusal === null ? feedback.notice : <Fact line={{ fact: `couldn’t load more ${noun}.`, reason: continuedRefusal.reason }}
        verbs={continuedRefusal.retry ? [{ label: "retry", commandKey: `retry more ${noun}`, run: list.retry, busy: running }] : undefined} />}
    {feedback.announcement}
    {scoped ? <DiscoveryTail boundary={tail} label={`continue searching ${label}`}
      action={canContinue ? list.more : null} busy={running} show={rows.length === 0 || list.continuationNeedsAction} />
      : boundary ? <ButtonLink href={scopedHref} data-workspace-rich-target="true"
        onClick={event => activateTargetLink({ event, runtime, target: { href: scopedHref },
          onDefault: () => { runtime?.router.push(scopedHref); } })}
      >{ `all results from ${label}` }</ButtonLink> : null}
  </section>;
}

export default function BrowsePaneBody() {
  const params = usePaneSearchParams();
  return params.get("kind") === "Feed" ? <FeedBrowse /> : <DirectoryBrowse />;
}

function DirectoryBrowse() {
  const pane = usePaneRuntime();
  const workspace = useLatestWorkspace();
  const router = usePaneRouter();
  const params = usePaneSearchParams();
  const query = useMemo(() => readBrowseQuery(params), [params]);
  const text = query?.text ?? "";
  const selection = useSuggestions({ kind: "Browse" }, text === "");
  const queryKey = query === null ? "" : browseHref(query);
  const sections = useMemo(
    () => (query === null || text === "" ? [] : browseSections(query)),
    [query, text],
  );
  const chapters = useRef<HTMLDivElement>(null);
  const [reports, setReports] = useState<{ key: string; sections: Readonly<Record<string, SectionStatus>> }>({ key: queryKey, sections: {} });
  const onStatus = useCallback((key: string, status: SectionStatus) => {
    setReports((previous) => ({
      key: queryKey,
      sections: { ...(previous.key === queryKey ? previous.sections : {}), [key]: status },
    }));
  }, [queryKey]);
  const statuses = sections.flatMap((section) => {
    const status = reports.key === queryKey ? reports.sections[keyOf(section)] : undefined;
    return status === undefined ? [] : [status];
  });
  const settled = statuses.filter((status) => status.settled).length;
  const invalid = statuses.some((status) => status.invalid);
  // One cause gets one sentence: every planned section failed, all with one transport. While every
  // settled read is such a failure and some are still out, that sentence may yet come.
  const failures = statuses.flatMap((status) => status.failure ?? []);
  const oneCause = failures.length === settled
    && failures.every((failure) => transportOf(failure) === transportOf(failures[0]));
  const shared = oneCause && failures.length === sections.length && failures.length > 0 ? failures[0] : null;
  const awaiting = oneCause && settled < sections.length;
  const empty = statuses.length > 0 && statuses.length === sections.length && statuses.every(status => status.empty);
  useLayoutEffect(() => {
    if (shared !== null && chapters.current?.contains(document.activeElement)) {
      const paneId = chapters.current.closest<HTMLElement>("[data-pane-id]")?.dataset.paneId;
      findPaneLandmarkFocusTarget(paneId)?.focus({ preventScroll: true });
    }
  }, [shared]);
  usePaneReturnReady(query === null || text === "" || settled === sections.length || invalid);
  const onQuery = useCallback((next: BrowseQuery) => {
    const href = browseHref(next);
    if (!text && next.text) { router.push(href); return; }
    if (text && !next.text && pane !== null) {
      const previous = workspace().state.panes.find(current => current.id === pane.paneId)?.history.back.at(-1);
      const url = previous ? parseWorkspaceHref(previous.href) : null;
      const previousQuery = url?.pathname === "/browse" ? readBrowseQuery(url.searchParams) : null;
      if (previousQuery !== null && browseHref(previousQuery) === href) {
        router.back({ disposition: { kind: "Follow" } });
        return;
      }
    }
    router.replace(href);
  }, [router, text, pane, workspace]);
  const collation = useBrowseCollation(query, onQuery);
  usePaneChrome({
    query: collation === null ? undefined : { kind: "Collation", collation },
    views: query === null ? undefined : {
      label: "browse kind", value: query.kind,
      items: [{ value: "All", label: "all" }, ...BROWSE_KINDS.map(value => ({ value, label: value === "WebArticle" ? "articles" : KIND_NOUNS[value] }))],
      onSelect: value => {
        const kind = value === "All" ? "All" : BROWSE_KINDS.find(kind => kind === value);
        if (kind === undefined) throw new Error("unknown browse kind");
        onQuery(withBrowseFilters(query, { kind, source: null }));
      },
    },
    header: { kind: "Section", meta: { kind: "None" } },
    refresh: text ? undefined : selection.state === null ? { kind: "Resolving" } : {
      kind: "Refreshable", sourceKey: "browse:selection", execute: async ({ signal }) => { await selection.refresh(signal); return null; },
    },
  });
  if (query === null || invalid) return <PaneSurface state={
    <Fact line={{ fact: "browse can’t use this link." }}
      verbs={[{ label: "reset browse", commandKey: "reset browse", run: () => router.replace("/browse") }]} />
  } />;
  return <PaneSurface
    brief={text ? "search beyond your library." : undefined}
    state={shared === null ? undefined : <Failed error={shared} noun="results" retry={{
      run: () => { for (const status of statuses) void status.refetch().catch(() => {}); },
      busy: statuses.some((status) => status.running),
    }} />}
  >
    {empty ? <Fact line={{ fact: "no results." }} /> : null}
    {!text ? <SuggestionsSection destination={{ kind: "Browse" }} suggestions={selection} returnScope="Browse.Selection" /> : null}
    <div ref={chapters}>{text ? [...new Set(sections.map((section) => section.kind))].map((kind) => (
      <section key={kind} className={styles.chapter} hidden={shared !== null}>
        <h2 className={styles.chapterHeading}>{BROWSE_KIND_LABELS[kind]}</h2>
        {sections.filter((section) => section.kind === kind).map((section) => (
          <BrowseSourceSection key={`${queryKey}:${keyOf(section)}`} queryKey={queryKey} text={text} section={section} scoped={sections.length === 1} quiet={awaiting || shared !== null} onStatus={onStatus} />
        ))}
      </section>
    )) : null}</div>
  </PaneSurface>;
}
