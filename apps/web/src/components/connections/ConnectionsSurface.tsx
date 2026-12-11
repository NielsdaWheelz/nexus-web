"use client";

import {admissionReason, UNKNOWN_OUTCOME_REASON} from "@/lib/api/failure";
import * as Icon from "@/lib/ui/icons";

// User links, mentions and embeds are local authored facts and render from the
// device store online and offline. Server facts render in their own section,
// which may fail without hiding local writing. Until anything has shown, the body
// is a ruling; a local storage failure says so until its rows have shown, and a
// defect in any local read throws to the boundary.
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Fact } from "@/components/feedback/Fact";
import { Hold, useOutcome, useResendFeedback } from "@/components/feedback/Feedback";
import { Ruling } from "@/components/feedback/Ruling";
import type { CommandVerb } from "@/components/feedback/stage";
import AuthoredReadFailure from "@/components/notes/AuthoredReadFailure";
import LocalOutline from "@/components/notes/LocalOutline";
import Button from "@/components/ui/Button";
import ResourceOutlineList from "@/components/resources/ResourceOutlineList";
import ResourceOutlineRow from "@/components/resources/ResourceOutlineRow";
import { useThingMenu } from "@/components/menus/useThingMenu";
import OverflowMenuButton from "@/components/ui/OverflowMenuButton";
import { useActionRuntime } from "@/lib/actions/ResourceActionsProvider";
import { useAuthoredAvailability } from "@/lib/authored/provider";
import { useResourceDraft } from "@/lib/resourceGraph/useResourceDraft";
import { resolvePaneRouteModel } from "@/lib/panes/paneRouteModel";
import { usePaneScrollMotion, usePaneVisitWorkScope, type ReturnOrder } from "@/lib/workspace/paneReturnMemento";
import { useLatestWorkspace } from "@/lib/workspace/store";
import { outcomeUnknown } from "@/lib/api/client";
import { modeledApiError } from "@/lib/api/serverState";
import { handleUnauthenticatedApiError } from "@/lib/auth/UnauthenticatedApiBoundary";
import { fetchDiscoveryScanStatus, requestDiscoveryScan, type DiscoveryScanStatus } from "@/lib/connectionDiscovery";
import { INDEX_WINDOW_THRESHOLD, type RankedIndex } from "@/lib/collections/measuredIndexWindow";
import { useVariableIndex } from "@/lib/collections/variableIndex";
import type { QueryResult } from "@nexus/authored/types";
import { useAuthoredQuery } from "@/lib/notes/hooks";
import { useCapturedIndex } from "@/lib/notes/capturedIndex";
import { useRankedAuthoredWindow } from "@/lib/notes/rankedAuthoredWindow";
import type { Thing } from "@/lib/menus/subject";
import { useAuthoredThing } from "@/lib/menus/useAuthoredThing";
import { isAuthoredStorageFailure } from "@/lib/notes/runtime";
import { directLinkSource } from "@/lib/resourceGraph/links";
import { formatResourceRef, resourceTypeLabel, type ResourceRef } from "@/lib/resourceGraph/resourceRef";
import { CONNECTION_DISCOVERY_SOURCE_SCHEMES } from "@/lib/resources/resourceCapabilities";
import { useIntervalPoll } from "@/lib/useIntervalPoll";
import { WORK_OBSERVATION_MS } from "@/lib/api/observationPolicy";
import { useObservationDemand } from "@/lib/api/useObservationDemand";
import { usePaneIsPresented } from "@/lib/panes/paneRuntime";
import RemoteConnections, { useRemoteConnections } from "./RemoteConnections";
import { useConnectionAttachments } from "./useConnectionAttachments";
import styles from "./ConnectionsSurface.module.css";

type MentionDescription = Extract<NonNullable<QueryResult<"mentions">["mentions"]>, {kind: "description"}>;

export default function ConnectionsSurface({ owner, resourceLabel, refreshKey = 0 }: {
  owner: { readonly kind: "Authored"; readonly id: string; readonly scheme: "page" | "note_block" | "highlight" }
    | { readonly kind: "Server"; readonly thing: Extract<Thing, { kind: "Library" | "Feed" | "Contributor" }>; readonly revalidate: () => void };
  resourceLabel: string | null;
  refreshKey?: number;
}) {
  const resourceRef: ResourceRef = owner.kind === "Authored" ? owner
    : owner.thing.kind === "Library" ? { scheme: "library", id: owner.thing.library.id }
    : owner.thing.kind === "Feed" ? { scheme: owner.thing.feed.kind === "podcast" ? "podcast" : "feed", id: owner.thing.feed.id }
    : { scheme: "contributor", id: owner.thing.id };
  const selfRef = formatResourceRef(resourceRef);
  const section = useRef<HTMLElement>(null);
  const availability = useAuthoredAvailability();
  const preparing = availability.kind === "opening" || availability.kind === "preparing";
  useEffect(() => {
    if (preparing) window.dispatchEvent(new Event("nexus:authored-needed"));
  }, [preparing]);
  const attachments = useConnectionAttachments(selfRef);
  const [refreshTick, setRefreshTick] = useState(0);
  const reload = useCallback(() => setRefreshTick((value) => value + 1), []);
  const remote = useRemoteConnections(selfRef, `${refreshKey}:${refreshTick}`);
  const self = useAuthoredQuery({ kind: "resource", ref: selfRef });
  const record = self.data?.rows[0]?.resource ?? null;
  const authored = useAuthoredThing(record);
  const { more } = useThingMenu(() => {
    const title = record?.title || resourceLabel || resourceTypeLabel(resourceRef.scheme);
    return { head: { title }, link: directLinkSource(selfRef, title), open: null, here: [],
      ...(owner.kind === "Authored" ? { thing: authored.thing(), revalidate: authored.revalidate }
        : { thing: owner.thing, revalidate: owner.revalidate }) };
  }, { returnFocus: () => section.current });
  const scannable = (CONNECTION_DISCOVERY_SOURCE_SCHEMES as readonly string[]).includes(resourceRef.scheme);
  const scan = useDiscoveryScan({ selfRef, enabled: scannable, onSettled: reload });
  const scanReasonId = useId();

  return (
    <section ref={section} tabIndex={-1} className={styles.section} aria-label="Connections"
      {...attachments.dropProps}>
      <div className={styles.header}>
        <h2 className={styles.title}>Connections</h2>
        <div className={styles.headerActions}>
          <OverflowMenuButton {...more} aria-label="more actions for connections" />
          {attachments.control}
          {scannable ? <Button type="button" iconOnly aria-label="Find connections" onClick={scan.start} aria-disabled={scan.blocked || undefined} aria-busy={scan.busy || undefined} aria-describedby={scan.reason ? scanReasonId : undefined} icon={<Icon.Search size={14} aria-hidden="true" />} /> : null}
        </div>
      </div>
      {scan.reason ? <span id={scanReasonId} className="sr-only">{scan.reason}</span> : null}
      {scan.held}
      {availability.kind === "ready" ? <LocalConnections selfRef={selfRef} self={self} remote={remote} />
        : availability.kind === "unavailable" ? <Fact line={{fact: "couldn’t open your local connections.", reason: availability.reason}} />
        : remote.status === "loading" || (remote.status === "ready" && remote.data.edge_ids.length === 0) ? <Ruling /> : null}
      <RemoteConnections ownerRef={selfRef} occurrencePrefix={`connections:${selfRef}`} list={remote} onChanged={reload} />
    </section>
  );
}

// Only the local body needs the device's authored store to serve synchronous and retained reads.
function LocalConnections({selfRef, self, remote}: {
  selfRef: string;
  self: ReturnType<typeof useAuthoredQuery<"resource">>;
  remote: ReturnType<typeof useRemoteConnections>;
}) {
  const linked = useAuthoredQuery({ kind: "adjacency", ref: selfRef, cursor: null, limit: 1 });
  const mentionSource = useMemo(() => ({kind: "mentions" as const, ref: selfRef}), [selfRef]);
  const captured = useCapturedIndex(mentionSource);
  const currentMentionSource = captured.source === mentionSource;
  const index = currentMentionSource ? captured.observation?.mentions : null;
  const description = index?.kind === "description" ? index : null;
  const mentionError = captured.read.error ?? captured.order.error;
  const mentions = {data: captured.admitted, pending: captured.admitted === null && mentionError === null,
    error: mentionError, retry: captured.read.error ? captured.read.retry : captured.order.retry};
  const returnOrder = useMemo(() => !currentMentionSource || captured.shownOrder === null ? undefined
    : {...captured.shownOrder, prefix: []}, [captured.shownOrder, currentMentionSource]);
  const embedded = self.data?.rows[0]?.resource?.embedded_refs ?? [];
  const local = [self, linked, mentions];
  for (const read of local) if (read.error !== null && !isAuthoredStorageFailure(read.error)) throw read.error;
  const unread = local.find(read => read.error !== null && read.data === null);
  const empty = linked.data?.rows.length === 0 && description?.total === 0 && self.data !== null &&
    embedded.length === 0 && remote.status === "ready" && remote.data.edge_ids.length === 0;
  const shown = Boolean(linked.data?.rows.length || description?.total || embedded.length || remote.status === "ready" && remote.data.edge_ids.length);
  const opening = !shown && unread === undefined && remote.status !== "failed"
    && (local.some(read => read.data === null && read.pending) || remote.status === "loading");

  return (
    <>
      {unread ? <AuthoredReadFailure {...unread} noun="connections"
        retry={() => {self.retry(); linked.retry(); mentions.retry();}}/> : null}
      {opening ? <Ruling /> : empty ? <Fact line={{ fact: "no connections yet." }} /> : null}
      <LocalOutline rootRef={selfRef} occurrencePrefix={`connections:${selfRef}`} />
      <MentionedIn selfRef={selfRef} description={description} revision={currentMentionSource ? captured.revision : null}
        liveRevision={captured.liveRevision} returnOrder={returnOrder} held={currentMentionSource ? captured.held : undefined}/>
      {embedded.length ? <section aria-label="embedded in this note">
        <h3 className={styles.subtitle}>embedded in this note</h3>
        <ResourceOutlineList scope={`embeds:${selfRef}`} ariaLabel="embedded in this note" ancestorRef={selfRef}>
          {embedded.map((ref) => <ResourceOutlineRow key={ref} resourceRef={ref} occurrenceKey={`connections:${selfRef}/embed:${ref}`} incoming={null} />)}
        </ResourceOutlineList>
      </section> : null}
    </>
  );
}

function MentionedIn({selfRef, description, revision, liveRevision, returnOrder, held}: {
  selfRef: string; description: MentionDescription | null; revision: string | null;
  liveRevision: string | null;
  returnOrder: ReturnOrder | undefined;
  held: {revision: string; range(start: number, limit: number): Promise<({ref: string} | null)[] | null>} | undefined;
}) {
  const list = useRef<HTMLUListElement>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const pinned = useMemo(() => new Set(focused === null ? [] : [focused]), [focused]);
  const scope = `mentions:${selfRef}`;
  const motion = usePaneScrollMotion();
  const windowed = (description?.total ?? 0) > INDEX_WINDOW_THRESHOLD;
  const window = useRankedAuthoredWindow({kind: "mentions", ref: selfRef}, revision, description, held);
  const {members, ids, ranked} = useMemo(() => {
    const members = new Map<string, number>();
    if (description === null || revision === null || !windowed) {
      for (const [rank, item] of (description?.items ?? []).entries()) members.set(item.ref, rank);
      return {members, ids: [...members.keys()], ranked: undefined};
    }
    for (const [rank, item] of window.items) members.set(item.ref, rank);
    const ranked: Omit<RankedIndex, "heads"> = {count: description.total, revision, returnOrder, failed: window.error !== null,
      idAt: rank => window.items.get(rank)?.ref, rankOf: ref => members.get(ref) ?? window.positions?.get(ref), request: window.request};
    return {members, ids: [...members.keys()], ranked};
  }, [description, revision, windowed, returnOrder, window.items, window.positions, window.error, window.request]);
  const index = useVariableIndex({scope, ids, ranked, list, estimate: 68, pinned, windowed,
    companionRevision: {shown: revision, live: liveRevision}});
  if (window.error !== null && !isAuthoredStorageFailure(window.error)) throw window.error;
  if (index.count === 0) return null;
  return <section aria-label="mentioned in">
    <h3 className={styles.subtitle}>mentioned in</h3>
    <ResourceOutlineList scope={scope} ariaLabel="mentioned in" ancestorRef={selfRef}
      listProps={{ref: list, style: index.windowed ? {position: "relative", height: index.height, overflowAnchor: "none"} : undefined}}>
      {index.slots.map(({id, rank, top, size}) => {
        const style = top === undefined ? undefined : {position: "absolute", insetInline: 0, top, blockSize: size, overflow: size === undefined ? undefined : "clip"} as const;
        return members.has(id)
          ? <ResourceOutlineRow key={id} resourceRef={id} occurrenceKey={`connections:${selfRef}/mention:${id}`} incoming={null}
              rowRef={index.measure} rootProps={{className: index.windowed ? styles.windowedMention : undefined,
                style, "data-index": rank, "data-collection-row-id": id, "aria-posinset": rank + 1, "aria-setsize": index.count,
                onFocus: () => setFocused(id), onBlur: event => {if (!event.currentTarget.contains(event.relatedTarget)) setFocused(null);}}}/>
          : <li key={id} data-collection-row-id={id} aria-hidden="true" role="presentation" style={style}/>;
      })}
    </ResourceOutlineList>
    {motion === "still" ? <AuthoredReadFailure {...window} noun="these mentions"/> : null}
  </section>;
}

const DISCOVERY_SCAN_TIMEOUT_MS = 45_000;
type ScanCommand = "StartScan" | "ScanStatus";

type ScanState = {
  phase: "idle" | "requesting" | "polling";
  operation: { command: ScanCommand } | null;
  held: { kind: "Unsure" | "Waiting"; attempt: number } | null;
  deadline: number;
  repairRequired: boolean;
  defect: { error: unknown } | null;
};

/** A visit retains unknown starts while its companion is closed. Acknowledged starts settle
 * their own intent; passive status has no command identity and cannot settle an unknown start.
 * Reopening reveals recovery; the existing visit guard owns deliberate departure. */
function useDiscoveryScan({ selfRef, enabled, onSettled }: {
  selfRef: string; enabled: boolean; onSettled: () => void;
}) {
  const { say, fail } = useOutcome();
  const resendFeedback = useResendFeedback();
  const { ctx } = useActionRuntime();
  const account = ctx.sessionSignal();
  const scope = usePaneVisitWorkScope();
  const workspace = useLatestWorkspace();
  const owned = () => !account.aborted && workspace().state.panes.some(pane => [pane.current_visit, ...pane.history.back, ...pane.history.forward]
    .some(visit => visit.id === scope.visitId && resolvePaneRouteModel(visit.href).routeKey === scope.routeKey));
  const owner = useResourceDraft<ScanState>(`Connections.Scan:${selfRef}`, () => ({ phase: "idle", operation: null, held: null, deadline: 0, repairRequired: false, defect: null }),
    value => ({ changed: false, unconfirmed: value.operation?.command === "StartScan" || value.held?.kind === "Unsure", stopsBrowserWork: false }));
  const observing = useObservationDemand(usePaneIsPresented() && enabled);
  const observation = useRef({ observing, generation: 0 });
  if (observation.current.observing !== observing)
    observation.current = { observing, generation: observation.current.generation + 1 };
  const mounted = useRef(false);
  useLayoutEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const { phase, held, repairRequired } = owner.value;
  const hold = (kind: "Unsure" | "Waiting") => owner.set(current => ({ ...current, phase: "idle", operation: null,
    held: { kind, attempt: current.held?.kind === kind ? current.held.attempt + 1 : 0 } }));
  const controls = useRef({ start: false, check: false });
  const verb = (command: ScanCommand): CommandVerb => ({
    label: command === "StartScan" ? "retry" : "check", commandKey: `Connections.Scan:${selfRef}:${command}`,
    run: () => void begin(command), busy: phase !== "idle",
    disabledReason: command === "StartScan" && repairRequired ? "scan needs a repair" : undefined,
  });
  const start = verb("StartScan");
  const check = verb("ScanStatus");
  const startFeedback = resendFeedback({ line: { fact: "not sure the scan started.", reason: UNKNOWN_OUTCOME_REASON }, resend: start });
  const checkFeedback = resendFeedback({ line: { fact: "still finding connections." }, resend: check });
  const primary = startFeedback.verbs?.[0];
  const statusPrimary = checkFeedback.verbs?.[0];
  controls.current = {
    start: primary !== undefined && "commandKey" in primary && primary.commandKey === start.commandKey && !primary.busy && !primary.disabledReason,
    check: statusPrimary !== undefined && "commandKey" in statusPrimary && statusPrimary.commandKey === check.commandKey && !statusPrimary.busy && !statusPrimary.disabledReason,
  };
  const settle = (state: DiscoveryScanStatus) => {
    if (state.status === "pending" || state.status === "running") return false;
    const unsure = owner.read().held?.kind === "Unsure";
    owner.set(current => ({ ...current, phase: "idle", operation: null,
      held: unsure ? current.held : null, repairRequired: state.status === "held" }));
    if (state.status !== "held" && !unsure && mounted.current) {
      if (state.status === "failed" || state.outcome === "terminal_failed") say({ fact: "the scan didn’t finish." }, [verb("StartScan")]);
      else if (state.outcome === "skipped") say({ fact: "the scan ended without changes." });
      else if (state.outcome === null) say({ fact: "no scan result is available." });
    }
    if (mounted.current) onSettled();
    return true;
  };
  const defect = (failure: { error: unknown }) => owner.set(current => ({ ...current, defect: failure }));
  const failed = (error: unknown, command: ScanCommand) => {
    owner.set(current => ({ ...current, phase: "idle", operation: null }));
    if (handleUnauthenticatedApiError(error)) return;
    const failure = modeledApiError(error, defect);
    if (failure === null) return;
    if (command === "StartScan" && (outcomeUnknown(failure) || owner.read().held?.kind === "Unsure")) hold("Unsure");
    else if (mounted.current) fail(failure, command === "StartScan" ? "couldn’t start the scan." : "couldn’t check the scan.", verb(command));
  };
  async function begin(command: ScanCommand) {
    if (!mounted.current || !owned() || owner.read().phase !== "idle" || !(command === "StartScan" ? controls.current.start : controls.current.check)) return;
    const operation = { command };
    owner.set(current => ({ ...current, phase: "requesting", operation }));
    const current = () => owned() && owner.read().operation === operation;
    try {
      const state = await (command === "StartScan" ? requestDiscoveryScan(selfRef) : fetchDiscoveryScanStatus(selfRef));
      if (!current()) return;
      if (command === "StartScan") owner.set(value => ({ ...value, held: null }));
      if (settle(state)) return;
      owner.set(value => ({ ...value, repairRequired: false, operation: null, phase: "polling", deadline: Date.now() + DISCOVERY_SCAN_TIMEOUT_MS }));
    } catch (error) { if (current()) failed(error, command); }
  }
  // An auxiliary read resumes only an active job; old outcomes are no news and cannot answer a
  // pending start. Its snapshot fence also prevents a late read from replacing deliberate work.
  useEffect(() => {
    if (!observing || owner.read().phase !== "idle") return;
    let cancelled = false;
    const snapshot = owner.read();
    void fetchDiscoveryScanStatus(selfRef).then(state => {
      if (cancelled || !owned() || owner.read() !== snapshot) return;
      if (state.status === "held") {
        owner.set(current => ({ ...current, repairRequired: true,
          held: current.held?.kind === "Unsure" ? current.held : null }));
        return;
      }
      if (state.status === "idle" || state.status === "failed") {
        if (snapshot.repairRequired) owner.set(current => ({ ...current, repairRequired: false }));
        return;
      }
      owner.set(current => ({ ...current, repairRequired: false, phase: "polling", deadline: Date.now() + DISCOVERY_SCAN_TIMEOUT_MS }));
    }, (error: unknown) => { if (!cancelled && owned()) modeledApiError(error, defect); });
    return () => { cancelled = true; };
    // The retained cell and exact source belong to this mount; updates must not restart its read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [observing, selfRef]);
  // justify-polling: user-requested background work has no SSE plane; poll at
  // the work cadence for at most 45s, then hold it with an explicit status read.
  useIntervalPoll({ enabled: observing && phase === "polling", pollIntervalMs: WORK_OBSERVATION_MS, onPoll: async () => {
    const generation = observation.current.generation;
    const snapshot = owner.read();
    const current = () => mounted.current && observation.current.observing && observation.current.generation === generation && owned() && owner.read() === snapshot;
    if (!current() || snapshot.phase !== "polling") return;
    const holdAtDeadline = () => {
      if (snapshot.held?.kind === "Unsure") owner.set(current => ({ ...current, phase: "idle" }));
      else hold("Waiting");
    };
    if (Date.now() >= snapshot.deadline) { holdAtDeadline(); return; }
    try {
      const state = await fetchDiscoveryScanStatus(selfRef);
      if (!current()) return;
      if (settle(state) || Date.now() < snapshot.deadline) return;
      holdAtDeadline();
    } catch (error) { if (current()) failed(error, "ScanStatus"); }
  } });
  if (owner.value.defect) throw owner.value.defect.error;
  return {
    start: () => void begin("StartScan"), blocked: !controls.current.start,
    busy: phase !== "idle" || primary?.busy === true,
    reason: repairRequired ? "scan needs a repair" : primary?.disabledReason ?? (!controls.current.start ? admissionReason() : null),
    held: <>
      {repairRequired ? <Fact line={{ fact: "scan needs a repair." }} verbs={[check]} /> : null}
      {held ? <Hold id={`Connections.Scan:${selfRef}:${held.kind}`} attempt={held.attempt}
        {...(held.kind === "Unsure" ? startFeedback : checkFeedback)} /> : null}
    </>,
  };
}
