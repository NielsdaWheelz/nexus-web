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
import { Leaf } from "@/components/notes/Leaf";
import { useLocalOutlineRoot, type LocalOutlineHandle } from "@/components/notes/LocalOutline";
import { useResourceInspector } from "@/components/resource-inspector/useResourceInspector";
import { useAuthoredAccountId } from "@/lib/authored/provider";
import { useAuthoredPaneMenu } from "@/lib/menus/useAuthoredThing";
import { useAuthoredQuery } from "@/lib/notes/hooks";
import { usePaneChrome } from "@/lib/panes/paneChrome";
import { requirePaneRuntime, usePaneEntryDelivery, usePaneParam, usePaneRuntime } from "@/lib/panes/paneRuntime";
import { canonicalResourceRef } from "@/lib/sharing/targets";
import { usePaneInputLease, usePaneReturnReady, usePaneVisitData } from "@/lib/workspace/paneReturnMemento";
import { useInteractionOwner } from "@/lib/ui/overlay";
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
  const canonicalId = pageId === "new" ? null : pageId;
  const id = canonicalId ?? createdId;
  return <PageContent key={id} id={id} newPage={canonicalId === null} />;
}

function PageContent({id, newPage}: {id: string; newPage: boolean}) {
  const {delivery} = usePaneEntryDelivery();
  // The first save changes the address while this authoring visit keeps its editor and receipt.
  const [authoring] = useState(newPage);
  const inputLease = usePaneInputLease();
  const interaction = useInteractionOwner();
  const [arrival, setArrival] = useState<{ activation: string; valid(): boolean } | null>(null);
  useEffect(() => {
    if (delivery?.entry.kind !== "FocusPageField") return;
    setArrival({activation: delivery.activationId, valid: inputLease()});
  }, [delivery, inputLease]);
  const mayFocus = interaction === null && arrival !== null && arrival.activation === delivery?.activationId ? arrival.valid : null;
  // The paper's type stands under the editor, ruling and refusal.
  return <Leaf>{authoring
    ? <PageAuthoring id={id} newPage={newPage} mayFocus={mayFocus} />
    : <PageEditing id={id} source={{kind: "canonical"}} mayFocus={mayFocus} />}
  </Leaf>;
}

function PageAuthoring({id, newPage, mayFocus}: {id: string; newPage: boolean; mayFocus: (() => boolean) | null}) {
  const {visitId, materializePage} = requirePaneRuntime(usePaneRuntime(), "PageAuthoring");
  const accountId = useAuthoredAccountId();
  const {delivery, claim} = usePaneEntryDelivery();
  const ref = `page:${id}`;
  const read = useAuthoredQuery({kind: "resource", ref});
  const page = read.data?.rows.find(row => row.resource.kind === "page")?.resource ?? null;
  const prelude = useMemo<Intent[]>(() => newPage && page === null
    ? [{kind: "create_page", ref, title: "", local_date: null}] : [], [newPage, page, ref]);
  const ready = read.data !== null;
  const visible = page !== null;
  const gone = ready && !visible && !newPage;
  usePaneReturnReady(ready || read.error !== null);
  useEffect(() => {
    if (newPage && visible) materializePage({visitId, page: {accountId, id}});
  }, [newPage, visible, materializePage, visitId, accountId, id]);
  useEffect(() => {
    if (!delivery) return;
    const kind = delivery.entry.kind;
    if (kind === "FocusPageField" && (gone || read.error !== null) ||
      gone && (kind === "EditPageTitle" || kind === "AppendNote" || kind === "FocusNote")) claim(delivery);
  }, [claim, delivery, gone, read.error]);
  return ready && !gone
    ? <PageEditing id={id} source={{kind: "authoring", page, prelude}} mayFocus={read.error === null ? mayFocus : null} />
    : <div data-leaf-prose="">{gone ? <Fact line={{fact: "this page is no longer available."}} speak />
      : read.error === null ? <Ruling /> : <AuthoredReadFailure error={read.error} pending={read.pending} retry={read.retry} noun="this page" />}</div>;
}

const TITLE = {label: "page title"};
function PageEditing({id, source, mayFocus}: {
  id: string; source: {kind: "canonical"} | {kind: "authoring"; page: ResourceProjection | null; prelude: readonly Intent[]};
  mayFocus: (() => boolean) | null;
}) {
  const rootRef = `page:${id}`;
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
  const root = useLocalOutlineRoot({rootRef, rootMode: source.kind === "canonical" ? "canonical-page" : "page-authoring",
    prelude: source.kind === "authoring" ? source.prelude : undefined, apiRef: outline, filter, rootField: TITLE, primaryWriting: true, initialRows: 1});
  const page = source.kind === "authoring" ? source.page : root.rootRead.resource;
  const gone = source.kind === "canonical" && root.rootRead.known && page === null;
  usePaneReturnReady(gone || root.ready || root.error !== null);
  const displayTitle = root.rootTitle ?? pageTitle(page?.title ?? "", page?.local_date ?? null);
  const headerMenu = useAuthoredPaneMenu(page, displayTitle, root.controller?.history ?? null);
  usePaneChrome(source.kind === "canonical" && page === null ? null : {workHistory: root.controller?.history,
    displayTitle, headerMenu,
    resourceRef: page !== null ? canonicalResourceRef({ scheme: "page", id }) : undefined,
    query: { kind: "Collation", collation: {
      words: { label: "filter open outline", value: filter, applied: filter, onChange: setFilter,
        onClear: clearFilter, standing: false, onSubmit: null, rows: null, notice: null, verbs: [] },
      dimensions: [], order: null, reset: null,
    } },
  });
  useEffect(() => {
    if (!delivery) return;
    const entry = delivery.entry;
    if (gone) {
      if (entry.kind === "FocusPageField" || entry.kind === "EditPageTitle" || entry.kind === "AppendNote" || entry.kind === "FocusNote") claim(delivery);
      return;
    }
    if (entry.kind === "FocusPageField") {
      if (root.error !== null || (mayFocus !== null && !mayFocus())) { claim(delivery); return; }
      const handle = outline.current;
      if (!mayFocus || !handle || !root.rootReady || (entry.field === "first-line" && !root.ready) || !claim(delivery)) return;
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
  }, [claim, delivery, gone, id, mayFocus, root.rootReady, root.ready, root.error, entryFailed, say, clearFilter]);
  if (entryDefect !== null) throw entryDefect.error;
  return <>
    {page !== null ? <Inspector pageId={id} label={displayTitle} /> : null}
    {gone ? <div data-leaf-prose=""><Fact line={{fact: "this page is no longer available."}} speak /></div>
      : source.kind === "canonical" && root.opening !== "ready" ? <div data-leaf-prose="">{root.error === null ? <Ruling />
        : <AuthoredReadFailure error={root.error} pending={root.pending} retry={root.retry} noun="this page" />}</div> : null}
    {root.rootEditor}
    {root.view}
  </>;
}

function Inspector({pageId, label}: {pageId: string; label: string}) {
  const connections = useMemo(() => <ConnectionsSurface owner={{ kind: "Authored", scheme: "page", id: pageId }} resourceLabel={label} />, [pageId, label]);
  useResourceInspector({ scheme: "page", handle: pageId, bodies: { linkedItems: connections } });
  return null;
}
