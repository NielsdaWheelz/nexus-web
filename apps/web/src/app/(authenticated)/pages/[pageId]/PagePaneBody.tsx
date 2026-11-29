"use client";

import { usePaneFilterQuery } from "@/lib/panes/paneFilterRows";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isAuthoredStorageFailure, LocalCommitError } from "@/lib/notes/runtime";
import type { Intent } from "@nexus/authored/commands";
import type { ResourceProjection } from "@nexus/authored/types";
import { pageTitle } from "@nexus/authored/queries";
import ConnectionsSurface from "@/components/connections/ConnectionsSurface";
import { useOutcome } from "@/components/feedback/Feedback";
import { Fact } from "@/components/feedback/Fact";
import { Ruling } from "@/components/feedback/Ruling";
import AuthoredReadFailure from "@/components/notes/AuthoredReadFailure";
import { useLocalOutlineRoot, type LocalOutlineHandle } from "@/components/notes/LocalOutline";
import { useResourceInspector } from "@/components/resource-inspector/useResourceInspector";
import { useAuthoredAccountId } from "@/lib/authored/provider";
import { useAuthoredQuery } from "@/lib/notes/hooks";
import { usePaneChrome } from "@/lib/panes/paneChrome";
import { useReaderProfile } from "@/lib/reader/ReaderProfileContext";
import { readerType } from "@/lib/reader/typography";
import { requirePaneRuntime, usePaneEntryDelivery, usePaneParam, usePaneRuntime, usePaneSearchParams } from "@/lib/panes/paneRuntime";
import { canonicalResourceRef } from "@/lib/sharing/targets";
import { usePaneInputLease, usePaneReturnReady, usePaneVisitData } from "@/lib/workspace/paneReturnMemento";
import { useLatestWorkspace } from "@/lib/workspace/store";
import { hasActiveInteractionOwner } from "@/lib/ui/overlay";
import { NEW_PAGE_IDENTITY, type NewPageIdentity } from "@/lib/panes/pageAuthoring";

export default function PagePaneBody() {
  const accountId = useAuthoredAccountId();
  const pageId = usePaneParam("pageId");
  return <PageAccount key={accountId} pageId={pageId} />;
}

function PageAccount({pageId}: {pageId: string | null}) {
  const accountId = useAuthoredAccountId();
  const retained: NewPageIdentity | null = usePaneVisitData(NEW_PAGE_IDENTITY, (): NewPageIdentity => ({accountId, id: createdId}));
  const [createdId] = useState<string>(() => retained?.accountId === accountId ? retained.id : crypto.randomUUID());
  const identity = pageId === "new" || pageId === null ? createdId : pageId;
  return <PageContent key={identity} createdId={createdId} pageId={pageId === "new" ? null : pageId} />;
}

function PageContent({createdId, pageId}: {createdId: string; pageId: string | null}) {
  const {delivery, claim} = usePaneEntryDelivery();
  const newPage = pageId === null;
  const ref = `page:${pageId ?? createdId}`;
  const read = useAuthoredQuery({kind: "resource", ref});
  const page = read.data?.rows.find(row => row.resource.kind === "page")?.resource ?? null;
  const prelude = useMemo<Intent[]>(() => newPage && page === null
    ? [{kind: "create_page", ref, title: "", local_date: null}] : [], [newPage, page, ref]);
  const ready = read.data !== null;
  const gone = ready && page === null && !newPage;
  const inputLease = usePaneInputLease();
  const latestWorkspace = useLatestWorkspace();
  const [arrival, setArrival] = useState<{ activation: string; valid(): boolean } | null>(null);
  useEffect(() => {
    if (delivery?.entry.kind !== "FocusPageField") return;
    const generation = latestWorkspace().foregroundGeneration, valid = inputLease();
    setArrival({activation: delivery.activationId, valid: () =>
      latestWorkspace().foregroundGeneration === generation && valid() && !hasActiveInteractionOwner()});
  }, [delivery, inputLease, latestWorkspace]);
  useEffect(() => {
    if (!delivery) return;
    const kind = delivery.entry.kind;
    if (kind === "FocusPageField" && (gone || read.error !== null) ||
      gone && (kind === "EditPageTitle" || kind === "AppendNote" || kind === "FocusNote")) claim(delivery);
  }, [claim, delivery, gone, read.error]);
  const mayFocus = read.error === null && arrival !== null && arrival.activation === delivery?.activationId ? arrival.valid : null;
  usePaneReturnReady(ready || read.error !== null);
  // The paper's type stands under every read state, so the ruling, a refusal and the page share one pitch.
  return <div {...readerType(useReaderProfile())}>{!ready
    ? read.error === null ? <Ruling /> : <AuthoredReadFailure error={read.error} pending={read.pending} retry={read.retry} noun="this page" />
    : gone ? <Fact line={{fact: "this page is no longer available."}} speak />
    : <PageEditing rootRef={ref} id={ref.slice("page:".length)} page={page} date={page?.local_date ?? null} newPage={newPage} prelude={prelude} mayFocus={mayFocus} />}</div>;
}

function PageEditing({rootRef, id, page, date, newPage, prelude, mayFocus}: {
  rootRef: string; id: string; page: ResourceProjection | null;
  date: string | null; newPage: boolean; prelude: readonly Intent[]; mayFocus: (() => boolean) | null;
}) {
  const pane = requirePaneRuntime(usePaneRuntime(), "PagePaneBody");
  const params = usePaneSearchParams();
  const { delivery, claim } = usePaneEntryDelivery();
  const { say } = useOutcome();
  const {query: filter, onQueryChange: setFilter, clearQuery: clearFilter} = usePaneFilterQuery(`open-outline:${rootRef}`);
  const [entryDefect, setEntryDefect] = useState<{ error: unknown } | null>(null);
  // A storage failure is the entry's outcome; a failed commit is the account's words at risk; the rest is a defect.
  const entryFailed = useCallback((fact: string) => (error: unknown) => {
    if (isAuthoredStorageFailure(error)) say({ fact });
    else if (!(error instanceof LocalCommitError)) setEntryDefect({ error });
  }, [say]);
  const outline = useRef<LocalOutlineHandle | null>(null);
  const rootField = useMemo(() => ({label: "page title", placeholder: pageTitle("", date)}), [date]);
  const root = useLocalOutlineRoot({rootRef, workPageRef: date === null ? rootRef : null, prelude, apiRef: outline, filter, rootField, entering: params.get("via") ?? undefined});
  usePaneReturnReady(root.ready || root.error !== null);
  const displayTitle = root.rootTitle ?? pageTitle(page?.title ?? "", date);
  usePaneChrome({workHistory: root.controller?.history,
    displayTitle,
    header: {kind: "Resource", resource: {status: "Ready", creditGroups: []}},
    resourceRef: page !== null && id !== null ? canonicalResourceRef({ scheme: "page", id }) : undefined,
    query: { kind: "Collation", collation: {
      words: { label: "filter open outline", value: filter, applied: filter, onChange: setFilter,
        onClear: clearFilter, standing: false, onSubmit: null, rows: null, notice: null, verbs: [] },
      dimensions: [], order: null, reset: null,
    } },
  });
  useEffect(() => {
    if (newPage && page !== null && id !== null) pane.router.replace(`/pages/${id}`, { activate: false });
  }, [id, newPage, page, pane.router]);
  useEffect(() => {
    if (!delivery) return;
    const entry = delivery.entry;
    if (entry.kind === "FocusPageField") {
      if (root.error !== null || (mayFocus !== null && !mayFocus())) { claim(delivery); return; }
      const handle = outline.current;
      if (!mayFocus || !handle || (entry.field === "title" && !root.rootReady) || !claim(delivery)) return;
      const focus = entry.field === "title" ? handle.focusRoot(undefined, mayFocus) : handle.focusFirst(mayFocus);
      void focus.catch(entryFailed("couldn’t open this page for writing."));
      return;
    }
    if (!root.rootReady) return;
    if (entry.kind === "EditPageTitle") {
      const handle = outline.current;
      if (!handle) return;
      if (!claim(delivery)) return;
      if (entry.pageId !== id) { say({ fact: "this page is no longer available." }); return; }
      void handle.focusRoot(document => ({anchor: 1, head: document.doc.getText("title").length + 1})).catch(entryFailed("couldn’t open this page’s title."));
    } else if (entry.kind === "AppendNote") {
      clearFilter();
      if (outline.current && claim(delivery)) void outline.current.append().catch(entryFailed("couldn’t add a note to this page."));
    } else if (entry.kind === "FocusNote") {
      clearFilter();
      const controller = new AbortController();
      const handle = outline.current;
      if (handle === null) return;
      void handle.focusNote(`note_block:${entry.noteBlockId}`, controller.signal).then(found => {
        if (controller.signal.aborted || !claim(delivery)) return;
        if (!found) { say({ fact: "this note is no longer on this page." }); return; }
      }).catch(error => { if (!controller.signal.aborted) entryFailed("couldn’t open that note in this page.")(error); });
      return () => controller.abort();
    }
  }, [claim, delivery, id, mayFocus, root.rootReady, root.error, entryFailed, say, clearFilter]);
  if (entryDefect !== null) throw entryDefect.error;
  return <>
    {page !== null && id !== null ? <Inspector pageId={id} label={displayTitle} /> : null}
    {root.rootEditor}
    {root.view}
  </>;
}

function Inspector({pageId, label}: {pageId: string; label: string}) {
  const connections = useMemo(() => <ConnectionsSurface resourceRef={{ scheme: "page", id: pageId }} resourceLabel={label} />, [pageId, label]);
  useResourceInspector({ scheme: "page", handle: pageId, bodies: { linkedItems: connections } });
  return null;
}
