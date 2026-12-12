"use client";

import { useMemo, useRef, useState, type ReactNode, type CSSProperties } from "react";
import { Fact, Failed } from "@/components/feedback/Fact";
import { Ruling } from "@/components/feedback/Ruling";
import MetadataResearchActions from "@/components/media/MetadataResearchActions";
import MetadataResearchResult from "@/components/media/MetadataResearchResult";
import ButtonLink from "@/components/ui/ButtonLink";
import ResourceList from "@/components/ui/ResourceList";
import { useBusyActionIds } from "@/lib/actions/ResourceActionsProvider";
import type { ApiError } from "@/lib/api/client";
import { usePaneFreeServerValue, useServerValue, type Visit } from "@/lib/api/serverState";
import { useObservationDemand } from "@/lib/api/useObservationDemand";
import type { Schema } from "@/lib/api/wire";
import { SourceIssuesNotice } from "@/lib/documentReader/chrome/Contents";
import { fetchImportDetail, fetchImportHistory, type HistoryEntry, type ImportHistory, type ImportDetail, type ImportItem } from "@/lib/imports/api";
import { useImportCommands } from "@/lib/imports/commands";
import { eventLine, importFailureCopy, importLine, momentText, recoveryLine, registerDay, relatedSourceOutcomeLine, speaking, stageLabel, UNAVAILABLE_LINE, UPLOAD_REJECTED_LABEL } from "@/lib/imports/copy";
import { useImports } from "@/lib/imports/ImportsProvider";
import { encodeImportsUrl } from "@/lib/imports/query";
import { METADATA_FAILURE_COPY, earlierMetadataRuns, metadataOperationName, metadataOperationSummary, metadataRetryBlockedCopy } from "@/lib/media/mediaMetadataCopy";
import { requirePaneRuntime, usePaneIsActive, usePaneIsPresented, usePaneRuntime } from "@/lib/panes/paneRuntime";
import { activateTargetLink } from "@/lib/panes/targetLinkActivation";
import { useRenderEnvironment } from "@/lib/renderEnvironment/provider";
import type { WorkspaceTarget } from "@/lib/workspace/targetActivation";
import { definePaneVisitDataKey, PaneRefreshAnchor } from "@/lib/workspace/paneReturnMemento";
import { useVariableIndex } from "@/lib/collections/variableIndex";
import { INDEX_WINDOW_THRESHOLD } from "@/lib/collections/measuredIndexWindow";
import { assertNever } from "@/lib/assertNever";
import { ImportCommandControl, ImportObligationActions, ImportRemovalMenu, useDismissAction } from "./ImportActions";
import styles from "./ImportInspector.module.css";

const RECORD = definePaneVisitDataKey<Visit<ImportHistory>>("Imports.Record");
const NO_EVENTS: readonly HistoryEntry[] = [];
const gone = (error: ApiError | null) => error?.code === "E_IMPORT_NOT_FOUND" || error?.code === "E_INVALID_REQUEST";

function Field({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  return <div><dt>{label}</dt><dd>{children}</dd></div>;
}

function Moment({ value }: { readonly value: string }) {
  const display = useRenderEnvironment();
  return <time dateTime={value}>{momentText(value, display).toLowerCase()}</time>;
}

/** Its surface's lifetime mounts both detail and record; the digest alone wakes them. */
export default function ImportInspector({ importRef }: { readonly importRef: string }) {
  const { digest, revision } = useImports();
  const observing = useObservationDemand(usePaneIsPresented());
  const detail = usePaneFreeServerValue({ key: `/imports/${encodeURIComponent(importRef)}`,
    stale: `${revision}:${digest}`, enabled: observing, load: signal => fetchImportDetail(importRef, signal) });
  const active = usePaneIsActive();
  if (detail.status === "loading") return <Ruling />;
  if (gone(detail.error)) return <Fact line={{ fact: UNAVAILABLE_LINE }} speak={active} />;
  if (detail.status === "failed") return <Failed error={detail.error} noun="import details" retry={{ run: detail.refetch, busy: detail.retrying }} />;
  return <>
    {detail.error === null ? null : <Failed error={detail.error} noun="updated import details" retry={{ run: detail.refetch, busy: detail.refreshing }} />}
    <Detail key={importRef} detail={detail.data} revalidate={() => detail.revalidate({ passive: true })} />
  </>;
}

/** A standing fact elaborates the cause and retry policy rather than repeating its row. */
function obligationFact(item: ImportItem, key: "source" | "search", at: (value: string) => string): string {
  const slot = item.obligations[key]!;
  switch (slot.classification) {
    case "NeedsAttention": return slot.failure_code === null
      ? key === "source" ? "this source couldn’t be read. no automatic retry." : "search preparation stopped. no automatic retry."
      : `${importFailureCopy(slot.failure_code).label}. no automatic retry.`;
    case "Complete": throw new Error("Settled obligation has no standing fact");
    case "Active": break;
    default: return assertNever(slot.classification);
  }
  if (key === "search") return "nexus is preparing search for the saved text.";
  if (slot.waiting_reason === "AwaitingUploadConfirmation") return "nexus is waiting for the original file.";
  if (slot.next_retry_at !== null) return `nexus will try again at ${at(slot.next_retry_at)}.`;
  if (slot.status === "Queued") return item.can_read ? "nexus hasn’t started the refresh." : "nexus hasn’t started reading this source.";
  if (item.media_kind === "podcast_episode") return "nexus is preparing a transcript.";
  if (slot.progress?.kind === "Counted") return `reading ${slot.progress.unit.toLowerCase()} ${slot.progress.completed} of ${slot.progress.total}.`;
  const stage = slot.progress?.stage ?? slot.stage;
  switch (stage) {
    case "Validate": return "nexus is checking the file’s contents.";
    case "Finalize": return "nexus is preparing a readable copy.";
    case "Upload": case "Extract": case "SourceProcessing": return item.can_read ? "nexus is updating the saved source." : "nexus is reading the source.";
    case "Index": case "Metadata": throw new Error("Source obligation has another owner's stage");
    default: return assertNever(stage);
  }
}

function Detail({ detail, revalidate }: { readonly detail: ImportDetail; readonly revalidate: () => void }) {
  const display = useRenderEnvironment();
  const runtime = requirePaneRuntime(usePaneRuntime(), "ImportInspector");
  const { item, source_issues: issues, related_imports: related, pending_captures: captures, original_source: original, email_source: email } = detail;
  const dismiss = useDismissAction(item);
  const metadata = item.obligations.metadata;
  const operation = metadata?.operation ?? null;
  const metadataUnsettled = metadata !== null && (metadata.unfinished_count > 0 || operation?.status === "failed" || operation?.status === "held");
  const at = (value: string) => new Intl.DateTimeFormat(display.displayLocale, { timeZone: display.displayTimeZone, timeStyle: "short" }).format(new Date(value)).toLowerCase();
  const primary = speaking(item);
  const title = item.can_read || item.can_play ? item.title : item.pointer ?? item.title;
  return <div className={styles.inspector}>
    <header className={styles.identity}>
      <h2>{title}</h2>
      {item.arrived_at === null ? null : <p>arrived {registerDay(item.arrived_at, new Date(), display.displayTimeZone)} at {at(item.arrived_at)}.</p>}
    </header>
    {(["source", "search"] as const).map(key => {
      const slot = item.obligations[key];
      if (slot === null || slot.classification === "Complete") return null;
      const restriction = recoveryLine(slot);
      return <section key={key} className={styles.section}>
        <h3>{key}{item.dismissed.includes(key) ? <span className={styles.dismissed}> dismissed</span> : null}</h3>
        <Fact line={{ fact: obligationFact(item, key, at) }} />
        {restriction === null ? null : <p>{restriction}</p>}
        {slot.recovery?.kind === "RetryUpload" && item.original_filename !== null ? <p>choose the original file: {item.original_filename}</p> : null}
        <div className={styles.actions}>
          <ImportObligationActions item={item} obligation={key} revalidate={revalidate} />
          {dismiss === null ? null : <ImportCommandControl action={dismiss} revalidate={revalidate} />}
        </div>
      </section>;
    })}
    {metadataUnsettled ? <MetadataSection item={item} standing revalidate={revalidate} /> : null}
    {captures.length === 0 ? null : <section className={styles.section}><h3>pending captures</h3>
      {captures.map(capture => <PendingCapture key={capture.session_id} capture={capture} revalidate={revalidate} />)}
    </section>}
    {related.map(relation => {
      const sibling = relation.item;
      const line = importLine(sibling, display);
      const outcome = relatedSourceOutcomeLine(item, relation);
      const target: WorkspaceTarget = { href: `/imports?${encodeImportsUrl({ selected: sibling.ref })}`, secondaryActivation: { surfaceId: "import-detail" } };
      return <section key={sibling.ref} className={styles.section}>
        <h3>related {relation.relation}</h3><p>{sibling.can_read || sibling.can_play ? sibling.title : sibling.pointer ?? sibling.title}</p>
        {outcome === null ? null : <p>{outcome}</p>}
        {line === null ? null : <p>{line.text}</p>}
        <ButtonLink href={target.href} data-workspace-rich-target="true"
          onClick={event => activateTargetLink({ event, runtime, target })} onKeyDown={event => activateTargetLink({ event, runtime, target })}>view {relation.relation} import</ButtonLink>
      </section>;
    })}
    {issues.length === 0 ? null : <section className={styles.section}><h3>source quality</h3><SourceIssuesNotice issues={issues} /></section>}
    {metadataUnsettled ? null : <MetadataSection item={item} standing={false} revalidate={revalidate} />}
    <section className={styles.section}><h3>record</h3><Record importRef={item.ref} /></section>
    <section className={styles.section}><h3>particulars</h3>
      {email === null ? null : <div className={styles.email}><h4>received by email</h4>
        <p>{email.sender_name === null ? `from ${email.sender_address}` : `from ${email.sender_name} <${email.sender_address}>`}</p>
        {email.sent_at === null ? null : <p>sent <Moment value={email.sent_at} /></p>}
      </div>}
      <dl className={styles.particulars}>
        {original === null ? item.pointer === null || item.pointer === item.original_filename ? null : <Field label="source"><code>{item.pointer}</code></Field>
          : <Field label="source"><a href={original.source_url} target="_blank" rel="noopener noreferrer"><code>{original.source_label}</code></a></Field>}
        {item.original_filename === null ? null : <Field label="file"><code>{item.original_filename}</code></Field>}
        <Field label="ref"><code>{item.ref}</code></Field>
        {primary === null ? null : <Field label="stage"><code>{stageLabel(primary.stage)}</code></Field>}
        {primary?.code == null ? null : <Field label="code"><code>{primary.code}</code></Field>}
        <Field label="accepted"><Moment value={item.accepted_at} /></Field>
        <Field label="updated"><Moment value={item.updated_at} /></Field>
      </dl>
    </section>
  </div>;
}

function MetadataSection({ item, standing, revalidate }: { readonly item: ImportItem; readonly standing: boolean; readonly revalidate: () => void }) {
  const display = useRenderEnvironment();
  const dismiss = useDismissAction(item);
  const metadata = item.obligations.metadata;
  if (metadata === null || item.media_id === null) return null;
  const operation = metadata.operation;
  const unfinished = metadata.unfinished_operation;
  const purpose = operation?.purpose ?? metadata.retry.purpose;
  const failed = operation?.status === "failed" || operation?.status === "held";
  const earlier = earlierMetadataRuns(metadata);
  const at = (value: string) => momentText(value, display).toLowerCase();
  let fact: string | null = `no recorded ${metadataOperationName(purpose)}.`;
  if (failed) fact = `${METADATA_FAILURE_COPY[operation.code]}. no automatic retry.`;
  else if (standing) {
    if (unfinished === null) throw new Error("Unsettled metadata has no operation");
    switch (unfinished.status) {
      case "held": fact = `${METADATA_FAILURE_COPY[unfinished.code]}. no automatic retry.`; break;
      case "waiting": fact = unfinished.until === null ? "nexus is waiting to try this research again." : `nexus will try again at ${at(unfinished.until)}.`; break;
      case "queued": fact = purpose === "title" ? "nexus hasn’t started finding a title." : "nexus hasn’t started researching this work’s bibliography."; break;
      case "running": fact = purpose === "title" ? "nexus is finding a title for the saved source." : "nexus is researching this work’s bibliography."; break;
      case "recovering": fact = `nexus is recovering the interrupted ${metadataOperationName(purpose)}.`; break;
      default: assertNever(unfinished);
    }
  } else if (operation !== null) fact = operation.status === "completed" && operation.outcome.purpose === "bibliography" ? null : `${metadataOperationSummary(operation, at)}.`;
  return <section className={styles.section}>
    <h3>{metadataOperationName(purpose)}{item.dismissed.includes("metadata") ? <span className={styles.dismissed}> dismissed</span> : null}</h3>
    {fact === null ? null : standing ? <Fact line={{ fact }} /> : <p>{fact}</p>}
    <MetadataResearchResult operation={operation} />
    {earlier > 0 ? <p>{earlier} earlier metadata {earlier === 1 ? "run remains" : "runs remain"} unfinished</p> : null}
    {unfinished !== null && unfinished.job_id !== operation?.job_id ? <p>{metadataOperationSummary(unfinished, at)} · <Moment value={unfinished.created_at} /></p> : null}
    {metadata.retry.status === "blocked" && !(metadata.retry.reason === "active" && unfinished !== null) ? <p>{metadataRetryBlockedCopy(metadata.retry)}</p> : null}
    <div className={styles.actions}><MetadataResearchActions mediaId={item.media_id} title={item.title} view={metadata} />
      {!standing || dismiss === null ? null : <ImportCommandControl action={dismiss} revalidate={revalidate} />}
    </div>
  </section>;
}

function PendingCapture({ capture, revalidate }: { readonly capture: Schema<"PendingCapture">; readonly revalidate: () => void }) {
  const commands = useImportCommands();
  const busy = useBusyActionIds(`upload:${capture.session_id}`).has("RemoveUpload");
  let label: string;
  switch (capture.state) {
    case "AwaitingBytes": label = "waiting for the upload."; break;
    case "CapabilityExpired": label = "upload timed out."; break;
    case "VerificationFailed": label = capture.failure_code === null ? UPLOAD_REJECTED_LABEL : importFailureCopy(capture.failure_code).label; break;
    default: return assertNever(capture.state);
  }
  return <div><p>{label} · <Moment value={capture.accepted_at} /></p>
    <ImportRemovalMenu title="capture" action={{ verb: "DiscardCapture", reason: busy ? "removing." : undefined,
      run: () => commands.discardCapture(capture.session_id, revalidate) }} revalidate={revalidate} />
  </div>;
}

/** Attempt membership and event order come from the retained narration, never current jobs. */
function attempts(entries: readonly HistoryEntry[]) {
  const groups = new Map<string, { label: string; entries: HistoryEntry[] }>();
  for (const entry of entries) {
    const facts = entry.facts;
    const [id, label] = facts.kind === "MetadataOperation" ? [`Metadata:${facts.operation.job_id}`, metadataOperationName(facts.operation.purpose)]
      : "generation" in facts ? [`Upload:${facts.generation}`, `upload attempt ${facts.generation}`]
        : "source_attempt_id" in facts ? [`Source:${facts.source_attempt_id}`, "source attempt"]
          : [`Index:${facts.revision}`, `search index revision ${facts.revision}`];
    const group = groups.get(id) ?? { label, entries: [] };
    groups.set(id, group);
    group.entries.push(entry);
    if ("attempt_no" in facts) group.label = `source attempt ${facts.attempt_no}`;
  }
  return [...groups];
}

function Record({ importRef }: { readonly importRef: string }) {
  const { digest, revision } = useImports();
  const observing = useObservationDemand(usePaneIsPresented());
  const history = useServerValue({ key: `/imports/${encodeURIComponent(importRef)}/history`, stale: `${revision}:${digest}`,
    enabled: observing, visit: RECORD, load: signal => fetchImportHistory(importRef, signal) });
  const scope = `ImportRecord:${importRef}`;
  const readList = useRef<HTMLUListElement>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const records = history.status === "ready" && !gone(history.error) ? history.data.entries : NO_EVENTS;
  const {ids, entries} = useMemo(() => {
    const entries = new Map<string, string | HistoryEntry>();
    for (const [id, group] of attempts(records)) {
      entries.set(`attempt:${id}`, group.label);
      for (const entry of group.entries) entries.set(entry.id, entry);
    }
    return {ids: [...entries.keys()], entries};
  }, [records]);
  const pinned = useMemo(() => new Set(focused === null ? [] : [focused]), [focused]);
  const windowed = records.length > INDEX_WINDOW_THRESHOLD;
  const index = useVariableIndex({scope, ids, list: readList, estimate: 30, pinned, windowed});
  if (history.status === "loading") return <Ruling />;
  if (gone(history.error)) return <Fact line={{ fact: UNAVAILABLE_LINE }} />;
  if (history.status === "failed") return <Failed error={history.error} noun="record" retry={{ run: history.refetch, busy: history.retrying }} />;
  return <>
    {history.error === null ? null : <Failed error={history.error} noun="updated record" retry={{ run: history.refetch, busy: history.refreshing }} />}
    {records.length === 0 ? <Fact line={{ fact: "no events recorded." }} /> :
      <PaneRefreshAnchor identity={scope} value={ids} ready>
        <div data-pane-return-scope={scope}>
          <ResourceList ref={readList} ariaLabel="import history" windowed={windowed} height={index.height}>
            {index.slots.map(({id, rank, top, size}) => {
              const entry = entries.get(id);
              const style = top === undefined ? undefined : {position: "absolute", insetInline: 0, top, blockSize: size, overflow: size === undefined ? undefined : "clip"} as CSSProperties;
              if (entry === undefined) return <li key={id} role="presentation" aria-hidden="true" style={style} />;
              if (typeof entry === "string") return <li key={id} role="presentation" className={styles.attempt} ref={index.measure} style={style}
                data-index={rank} data-collection-row-id={id}><h4>{entry}</h4></li>;
              return <li key={id} className={styles.event} ref={index.measure} style={style} data-index={rank} data-collection-row-id={id}
                onFocus={() => setFocused(id)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(null); }}>
                <span>{eventLine(entry)}</span><Moment value={entry.occurred_at} />
                <MetadataResearchResult operation={entry.facts.kind === "MetadataOperation" ? entry.facts.operation : null} />
              </li>;
            })}
          </ResourceList>
        </div>
      </PaneRefreshAnchor>}
  </>;
}
