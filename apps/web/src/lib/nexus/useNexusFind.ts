"use client";

// Launcher phases supply complete snapshots; the controller owns display admission.
// Owned writing, including scoped saved passages, comes from the account database;
// local matches lead and readable peer previews retain their remote owner. Unavailable
// local scope inputs are explicit. Exact authored refs resolve locally;
// other exact refs use the existing resource resolver and never enter textual discovery.
// The viewer's usage map is read once per open and held through it; `remember` applies
// an accepted selection to the held map, so no ranking request follows a keystroke.
import type { SearchFamily } from "@nexus/authored/scope";
import type { AuthoredQuery } from "@nexus/authored/types";
import { remoteReady } from "@/lib/native/admission";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useAuthenticatedAccount } from "@/lib/account/authenticatedAccount";
import { apiFetch, isApiError, isSameSystemApiDefect, type ApiError } from "@/lib/api/client";
import { transportOf } from "@/lib/api/failure";
import { usePaneFreeServerValue, useSettled, useThrowLater } from "@/lib/api/serverState";
import type { ApiJson, Schema } from "@/lib/api/wire";
import { handleUnauthenticatedApiError } from "@/lib/auth/UnauthenticatedApiBoundary";
import { MAX_WORKSPACE_HREF_LENGTH } from "@/lib/workspace/workspaceHref";
import { resolveResourceItem } from "@/lib/resources/items";
import type { ResourceItem } from "@/lib/resources/items";
import { effectiveSearchKinds, searchHasSemanticFamily } from "@/lib/search/query";
import { SEARCH_READ_TIMEOUT_MS } from "@/lib/search/policy";
import { searchProgress, type SearchProgress } from "@/lib/search/progress";
import { fetchSearchPreview } from "@/lib/search/searchApi";
import { searchQueryToParams } from "@/lib/search/searchParams";
import { WRITING_REF, localResult, localSearchApplies, localSearchMatches, localSearchScopes, useLocalSearchPreview, type LocalMatch } from "@/lib/search/localSearch";
import { useAuthoredQuery } from "@/lib/notes/hooks";
import { localResourceHref } from "@/lib/resources/localResource";
import type { NexusSource, UsageMap } from "./model";
import type { NexusQuery } from "./query";
import { canonicalHref, normalizeQuery } from "./rank";

type Usage = ApiJson<"/me/nexus-ranking", "get">;
type RetainedLocalTarget = Extract<AuthoredQuery, {kind: "search_admission"}>["targets"][number];
/** Selections accepted since the map of `generation` landed; the next map includes them. */
type Applied = { readonly generation: number; readonly uses: readonly { readonly query: string; readonly href: string; readonly at: string }[] };

const EMPTY_LOCAL: readonly LocalMatch[] = [];
/** A remote row's matching passage may be the server's copy of authored text; local owns that. */
const withoutAuthoredPassage = <Row extends { matching_passage: { item: { authored_by_viewer: boolean } } | null }>(row: Row): Row =>
  row.matching_passage && row.matching_passage.item.authored_by_viewer ? { ...row, matching_passage: null } : row;
const PREVIEW_SETTLE_MS = { direct: 80, lexical: 120, hybrid: 160 } as const;
const PREVIEW_PHASE_RANK = { direct: 0, lexical: 1, hybrid: 2 } as const;

/** The server's record, mirrored: one more visit at 100 points joins the mean of the last ten. */
function applyUses(map: UsageMap, uses: Applied["uses"]): UsageMap {
  if (uses.length === 0) return map;
  const next: Record<string, Record<string, UsageMap[string][string]>> = { ...map };
  for (const { query, href, at } of uses) {
    const targets = { ...next[query] };
    const before = targets[href];
    const visits = Math.min(before?.use_count ?? 0, 9);
    targets[href] = { use_count: (before?.use_count ?? 0) + 1, points: ((before?.points ?? 0) * visits + 100) / (visits + 1), last_used: at };
    next[query] = targets;
  }
  return next;
}

export function useNexusFind({ open, composing, query, retainedLocalTargets }: { open: boolean; composing: boolean; query: NexusQuery; retainedLocalTargets: readonly RetainedLocalTarget[] }) {
  const { accountId } = useAuthenticatedAccount();
  const live = useRef(true);
  useLayoutEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);
  const fail = useThrowLater();

  const [usageWanted, setUsageWanted] = useState(false);
  const usageRead = usePaneFreeServerValue<Usage>({
    key: usageWanted ? `${accountId}:nexus-usage` : null,
    stale: "",
    load: (signal) => apiFetch<Usage>("/api/me/nexus-ranking", { signal }),
  });
  const refetchUsage = useRef(usageRead.refetch);
  refetchUsage.current = usageRead.refetch;
  // One GET per open: the first open starts the read, later opens re-run it over the held map.
  useEffect(() => {
    if (!open) return;
    if (usageWanted) void refetchUsage.current().catch(() => { /* the owner renders a modeled failure */ });
    else setUsageWanted(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the open is the cause, not the wanted flag
  }, [open]);
  const usageData = usageRead.status === "ready" ? usageRead.data.data.usages : null;
  const usageGeneration = usageRead.status === "ready" ? usageRead.generation : -1;
  const generation = useRef(usageGeneration);
  generation.current = usageGeneration;
  const [applied, setApplied] = useState<Applied>({ generation: -1, uses: [] });
  const usage = useMemo(() => usageData && applyUses(usageData, applied.generation === usageGeneration ? applied.uses : []), [usageData, usageGeneration, applied]);

  const text = query.text;
  const referenceRef = query.intent.kind === "Resource" ? query.intent.ref : null;
  const localRef = referenceRef !== null && WRITING_REF.test(referenceRef) ? referenceRef : null;
  const localRead = useAuthoredQuery(open && !composing && localRef ? { kind: "resource", ref: localRef } : null);
  const localRow = localRead.data?.rows[0]?.resource ?? null;
  // stable while its row is unchanged; the launcher merges rows on identity.
  const localReference = useMemo(() => localRow?.authored_by_viewer
    ? localResult(localRow, "", localResourceHref(localRow)) : null, [localRow]);
  const local = useLocalSearchPreview(open && !composing && query.intent.kind === "Search" && localSearchApplies(query.searchQuery) ? query.searchQuery.text.trim() : null, query.searchQuery.requestedKinds, query.searchQuery.scope);
  const scopes = localSearchScopes(query.searchQuery.scope);
  const families: SearchFamily[] | null = query.searchQuery.requestedKinds === null ? null : [...query.searchQuery.requestedKinds].sort();
  const retainedLocal = useAuthoredQuery(open && !composing && query.intent.kind === "Search" && retainedLocalTargets.length && scopes !== null && localSearchApplies(query.searchQuery)
    ? { kind: "search_admission", text: query.searchQuery.text.trim(), targets: [...retainedLocalTargets], scopes, families } : null);
  const localValidationReady = query.intent.kind === "Resource" ? localRead.data !== null
    : retainedLocal.data !== null && (local.storeRevision === null || BigInt(retainedLocal.data.store_revision) >= BigInt(local.storeRevision));
  const missingLocal = useMemo(() => {
    if (local.scopeAvailable === false) return new Set(retainedLocalTargets.map(target => target.ref));
    if (!localValidationReady || retainedLocal.data === null) return new Set<string>();
    const present = new Set(retainedLocal.data.rows.map(row => row.resource.ref));
    return new Set(retainedLocalTargets.filter(target => !present.has(target.ref)).map(target => target.ref));
    // The serialized read owns proof of each held field, not just resource presence.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [localValidationReady, retainedLocal.data, local.scopeAvailable]);
  const reference = usePaneFreeServerValue<ResourceItem>({
    key: open && !composing && referenceRef && !localRow?.authored_by_viewer ? `${accountId}:nexus-ref:${referenceRef}` : null,
    stale: "",
    load: (signal) => resolveResourceItem(referenceRef!, signal),
  });
  const params = searchQueryToParams(query.searchQuery);
  const identity = params.toString();
  params.delete("view");
  params.set("phase", "lexical");
  const previewHref = `/api/search/preview?${params}`;
  // Search must fit both its GET transport and its eventual workspace address.
  // Explicit authoring commands never send their arguments through discovery.
  const supported = previewHref.length <= MAX_WORKSPACE_HREF_LENGTH && `/search?${identity}`.length <= MAX_WORKSPACE_HREF_LENGTH;
  const searchUnavailable = open && !composing && text !== "" && query.intent.kind === "Search" && !supported;
  const queryLength = Array.from(query.searchQuery.text.trim()).length;
  const identityKey = open && !composing && text && query.intent.kind === "Search" && supported && effectiveSearchKinds(query.searchQuery).length > 0 ? `${accountId}:nexus-preview:${identity}` : null;
  const directAsked = useSettled(identityKey, PREVIEW_SETTLE_MS.direct);
  const lexicalAsked = useSettled(identityKey, PREVIEW_SETTLE_MS.lexical);
  const hybridAsked = useSettled(identityKey, PREVIEW_SETTLE_MS.hybrid);
  const wantsLexical = identityKey !== null && queryLength >= 2;
  const wantsHybrid = wantsLexical && searchHasSemanticFamily(query.searchQuery);
  const [attempts, setAttempts] = useState({ direct: 0, lexical: 0, hybrid: 0 });
  const directKey = identityKey !== null && (queryLength === 1 || directAsked === identityKey) ? `${identityKey}:direct:${attempts.direct}` : null;
  const lexicalKey = wantsLexical && lexicalAsked === identityKey ? `${identityKey}:lexical:${attempts.lexical}` : null;
  const hybridKey = wantsHybrid && hybridAsked === identityKey ? `${identityKey}:hybrid:${attempts.hybrid}` : null;
  const direct = usePaneFreeServerValue({
    key: directKey, stale: "", readPolicy: "search:direct", retry: "manual", timeoutMs: SEARCH_READ_TIMEOUT_MS.direct,
    load: signal => fetchSearchPreview(query.searchQuery, { phase: "direct", signal }),
  });
  const lexical = usePaneFreeServerValue({
    key: lexicalKey, stale: "", readPolicy: "search:lexical", retry: "capacity", timeoutMs: SEARCH_READ_TIMEOUT_MS.lexical,
    load: signal => fetchSearchPreview(query.searchQuery, { phase: "lexical", signal }),
  });
  const hybrid = usePaneFreeServerValue({
    key: hybridKey, stale: "", readPolicy: "search:hybrid", retry: "capacity", timeoutMs: SEARCH_READ_TIMEOUT_MS.hybrid,
    load: signal => fetchSearchPreview(query.searchQuery, { phase: "hybrid", signal }),
  });
  const directData = directKey !== null && direct.status === "ready" ? direct.data : null;
  const lexicalData = wantsLexical && lexical.status === "ready" ? lexical.data : null;
  const hybridData = wantsHybrid && hybrid.status === "ready" ? hybrid.data : null;
  const best = hybridData ?? lexicalData ?? directData;
  const remotePreview = useMemo(() => {
    if (best === null || best.phase === "direct") return best;
    // Keep proven names across bounded phases, selecting one complete snapshot per ref.
    const names = { exact: 0, prefix: 1, substring: 2 } as const;
    const tier = (row: Schema<"SearchResourceOut">) => row.name_match === null ? 3 : names[row.name_match];
    const winners = new Map<string, Schema<"SearchResourceOut">>();
    const phases = [directData, lexicalData, hybridData].filter(phase => phase !== null);
    for (const phase of phases) for (const row of [...phase.resources, ...phase.saved]) {
      const previous = winners.get(row.item.ref);
      if (!previous || row.item.missing || row.item.activation.kind === "none"
        || previous.item.missing || previous.item.activation.kind === "none"
        || tier(row) <= tier(previous)) winners.set(row.item.ref, row);
    }
    const ordered: Schema<"SearchResourceOut">[] = [];
    const seen = new Set<string>();
    const richerRefs = new Set([...best.resources, ...best.saved].map(row => row.item.ref));
    for (const row of [...best.resources, ...best.saved, ...(directData?.resources ?? []), ...(directData?.saved ?? [])]) {
      if (seen.has(row.item.ref)) continue;
      seen.add(row.item.ref);
      const winner = winners.get(row.item.ref)!;
      if (richerRefs.has(row.item.ref) || winner.name_match !== null) ordered.push(winner);
    }
    return { ...best, resources: ordered.filter(row => row.section !== "saved"), saved: ordered.filter(row => row.section === "saved") };
  }, [best, directData, lexicalData, hybridData]);
  const directSettled = directKey !== null && direct.status !== "loading";
  const lexicalSettled = lexicalKey !== null && lexical.status !== "loading";
  const hybridSettled = hybridKey !== null && hybrid.status !== "loading";
  // remote search reads synchronized projections; local authored rows are canonical.
  const preview = useMemo(() => remotePreview && { ...remotePreview,
    resources: remotePreview.resources.filter(row => !row.item.authored_by_viewer).map(withoutAuthoredPassage),
    saved: remotePreview.saved.filter(row => !row.item.authored_by_viewer).map(withoutAuthoredPassage),
    passages: remotePreview.passages.filter(row => !row.item.authored_by_viewer) }, [remotePreview]);
  const localShown = useMemo(() => {
    if (local.pending || local.error !== null || !local.matches) return EMPTY_LOCAL;
    const remote = new Set([...preview?.resources ?? [], ...preview?.saved ?? [], ...preview?.passages ?? []].map(row => row.item.ref));
    return local.matches.filter(match => match.resource.authored_by_viewer || !remote.has(match.resource.ref));
  }, [local.pending, local.error, local.matches, preview]);
  const localArrivals = useMemo(() => {
    if (retainedLocalTargets.length === 0) return localShown;
    if (!localValidationReady) return EMPTY_LOCAL;
    const arrivals = new Map(localShown.map(match => [match.resource.ref, match] as const));
    // Current held proof wins even if the previous preview still includes the passage.
    for (const match of localSearchMatches(retainedLocal.data, query.searchQuery.requestedKinds, query.searchQuery.text) ?? []) {
      if (match.resource.local_source_available !== undefined) arrivals.set(match.resource.ref, match);
    }
    return [...arrivals.values()];
  }, [retainedLocalTargets.length, localValidationReady, localShown, retainedLocal.data, query.searchQuery.requestedKinds, query.searchQuery.text]);
  const remoteBusy = identityKey !== null && best?.phase !== "hybrid" && ((best?.phase !== "lexical" && !directSettled) || (wantsLexical && !lexicalSettled) || (wantsHybrid && !hybridSettled))
    || (open && !composing && referenceRef !== null && !localRow?.authored_by_viewer && reference.status === "loading");
  const pending = remoteBusy || local.pending || retainedLocal.pending || localRead.pending;
  const [incidents,setIncidents] = useState<ReadonlyMap<NexusSource,{identity: string; error: ApiError}>>(() => new Map());
  const readFailures = new Map<NexusSource,{identity: string; error: ApiError}>();
  const retrying = new Set<NexusSource>();
  for (const [source,value,wanted] of [["Direct",direct,identityKey!==null],["Lexical",lexical,wantsLexical],["Hybrid",hybrid,wantsHybrid],["Reference",reference,open&&!composing&&referenceRef!==null&&!localRow?.authored_by_viewer]] as const) {
    if (!wanted) continue;
    if (source !== "Reference" && best !== null && PREVIEW_PHASE_RANK[best.phase] > PREVIEW_PHASE_RANK[source === "Direct" ? "direct" : source === "Lexical" ? "lexical" : "hybrid"]) continue;
    const identity = source === "Reference" ? `${accountId}:nexus-ref:${referenceRef}` : identityKey!;
    const previous = incidents.get(source);
    const retained = previous?.identity === identity ? previous : null;
    const error = value.status === "loading" ? null : value.error;
    if (error !== null) readFailures.set(source, retained?.error === error ? retained : {identity,error});
    else if (retained && value.status === "loading") readFailures.set(source,retained);
    if (readFailures.has(source) && (value.status === "loading" || (value.status === "failed" ? value.retrying : value.refreshing))) retrying.add(source);
  }
  if (incidents.size !== readFailures.size || [...readFailures].some(([source,value]) => incidents.get(source) !== value)) setIncidents(readFailures);
  const failures = new Set(readFailures.keys());
  const progress = searchProgress({
    phase: best?.phase ?? null, count: localShown.length + (preview === null ? 0 : preview.resources.length + preview.saved.length + preview.passages.length),
    lexical: wantsLexical ? lexical.status === "ready" ? "ready" : lexical.status === "failed" ? "failed" : "pending" : "idle",
    hybrid: wantsHybrid ? hybrid.status === "ready" ? "ready" : hybrid.status === "failed" ? "failed" : "pending" : "idle",
    directFailed: failures.has("Direct"), held: false,
  });
  const retry = (source: NexusSource) => {
    if (source === "Reference") { reference.refetch(); return; }
    const phase = source === "Direct" ? "direct" : source === "Lexical" ? "lexical" : "hybrid";
    setAttempts(current => ({ ...current, [phase]: current[phase] + 1 }));
  };

  /** Record an accepted selection now. It is a background ranking write: a transport failure
   * says nothing, since the open itself succeeded. */
  const remember = (selection: Schema<"NexusSelectionRecordRequest">) => {
    if (!live.current || !remoteReady()) return;
    apiFetch<void>("/api/me/nexus-selections", { method: "POST", keepalive: true, body: JSON.stringify(selection) }).then(
      () => {
        if (!live.current) return;
        const use = { query: normalizeQuery(selection.query), href: canonicalHref(selection.target_href), at: new Date().toISOString() };
        setApplied(current => ({ generation: generation.current, uses: [...(current.generation === generation.current ? current.uses : []), use] }));
      },
      (error: unknown) => {
        if (!live.current || handleUnauthenticatedApiError(error)) return;
        // justify-defect: ranking admits only auth recovery and transport failure (a stale build too).
        if (!isApiError(error) || isSameSystemApiDefect(error) || transportOf(error) === "Refused") fail({ error });
      },
    );
  };

  let presentation: SearchProgress = progress;
  if (local.scopeAvailable === false) presentation = { kind: "Notice", text: "scope unavailable on this device. connect to refresh its access and reading data.", action: null };
  else if (searchUnavailable) presentation = { kind: "Notice", text: "search is unavailable for this input. shorten the search or ask nexus with the full text.", action: null };
  else if (identityKey === null && referenceRef === null || localReference !== null) presentation = { kind: null, text: "", action: null };
  else if (pending || failures.size > 0 || local.error || retainedLocal.error || localRead.error || referenceRef !== null)
    presentation = { kind: null, text: "", action: null };

  const referenceWanted = open && !composing && referenceRef !== null && !localRow?.authored_by_viewer;
  const names = referenceWanted
    ? reference.status === "ready" ? "Answered" : failures.has("Reference") ? "Failed" : "Waiting"
    : identityKey === null ? "Idle" : best !== null ? "Answered" : failures.has("Direct") ? "Failed" : "Waiting";
  const texts = !wantsLexical ? "Idle"
    : hybridData !== null || (!wantsHybrid && lexicalData !== null) ? "Answered"
    : failures.has("Lexical") || failures.has("Hybrid") ? "Failed" : "Waiting";
  const deviceAsked = open && !composing && (localRef !== null || query.intent.kind === "Search" && localSearchApplies(query.searchQuery));
  const device = !deviceAsked ? "Idle"
    : local.error || retainedLocal.error || localRead.error ? "Failed"
    : local.pending || retainedLocal.pending || localRead.pending ? "Waiting" : "Answered";

  return {
    sources: { device, names, texts } as const,
    usage,
    preview,
    revalidateResource(item: ResourceItem) {
      if (reference.status === "ready" && reference.data === item) {
        reference.revalidate({ passive: true });
        return;
      }
      // The row keeps the exact item object from the phase that supplied its facts.
      const phases = [[hybrid, hybridData], [lexical, lexicalData], [direct, directData]] as const;
      const source = phases.find(([, data]) =>
        data?.resources.some(row => row.item === item) || data?.saved.some(row => row.item === item)
          || data?.passages.some(row => row.item === item));
      source?.[0].revalidate({ passive: true });
    },
    reference: referenceRef !== null && reference.status === "ready" && !reference.data.authored_by_viewer ? reference.data : null,
    referenceFailed: localReference === null && referenceRef !== null && reference.status === "failed",
    local: localShown,
    // Admit new matches only after the held rows are checked at the preview's revision.
    localArrivals,
    missingLocal,
    localValidationReady,
    localReference,
    localReferenceMissing: localRef !== null && localRead.data !== null && !localRow?.authored_by_viewer && reference.status === "ready" && reference.data.authored_by_viewer,
    readFailures,
    localFailures: [
      {key: "reference", error: localRead.error, occurrence: localRead.occurrence, pending: localRead.pending, retry: localRead.retry},
      {key: "preview", error: local.error, occurrence: local.occurrence, pending: local.pending, retry: local.retry},
      {key: "admission", error: retainedLocal.error, occurrence: retainedLocal.occurrence, pending: retainedLocal.pending, retry: retainedLocal.retry},
    ],
    progress: presentation,
    retrySearch: () => { if (local.error) local.retry(); if (retainedLocal.error) retainedLocal.retry(); if (localRead.error) localRead.retry(); for (const source of failures) retry(source); },
    retryRelated: () => retry("Hybrid"),
    busy: pending,
    pending,
    retrying,
    retry,
    remember,
  };
}
