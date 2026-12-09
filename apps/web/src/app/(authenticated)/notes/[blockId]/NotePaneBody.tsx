"use client";
/** A note keeps its mounted pane while local publication catches its displayed
 * account watermark. An account with a published replica reads its own edits. */
import { lazy, Suspense, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { useAuthoredAccountId, useAuthoredAvailability } from "@/lib/authored/provider";
import { NoteViewEntryContext, readNoteView, type NoteView } from "@/lib/authored/noteView";
import { captureNoteSelection, restoreNoteSelection, type NoteViewSelection } from "@/lib/authored/noteViewSelection";
import { usePaneIsActive, usePaneParam, usePaneRuntime, usePaneSearchParams } from "@/lib/panes/paneRuntime";
import {SelectedReadPlacementContext, SelectedReadSlot} from "@/lib/workspace/selectedReadPlacement";
import { usePaneReturnReady } from "@/lib/workspace/paneReturnMemento";
import { Failed, Fact } from "@/components/feedback/Fact";
import { Ruling } from "@/components/feedback/Ruling";
import {useUsablePaint} from "@/lib/workspace/useUsablePaint";
import type {OpenReadLink} from "@/components/resources/ResourceReference";
import NoteReadPage from "@/lib/authored/NoteReadPage";
import {activateTargetLink} from "@/lib/panes/targetLinkActivation";
import {isApiError} from "@/lib/api/client";
import { installedApp } from "@/lib/native/admission";
import { useReaderProfile } from "@/lib/reader/ReaderProfileContext";
import { readerType } from "@/lib/reader/typography";
import AuthoredReadFailure from "@/components/notes/AuthoredReadFailure";
const noPlacement = () => null;
const noSubscription = () => () => {};
const LocalNote = lazy(() => import("./LocalNote"));

export default function NotePaneBody() {
  const blockId = usePaneParam("blockId"), via = usePaneSearchParams().get("via");
  const account = useAuthoredAccountId(), pane = usePaneRuntime();
  if (!blockId || !pane) throw new Error("note requires an account, visit and block");
  return <Note key={JSON.stringify([account, pane.visitId, blockId, via])} account={account} visit={pane.visitId} block={blockId} via={via}/>;
}

function Note({account, visit, block, via}: {account: string; visit: string; block: string; via: string | null}) {
  const availability = useAuthoredAvailability();
  const store = availability.kind === "ready" ? availability.store : null;
  const active = usePaneIsActive(), entry = useContext(NoteViewEntryContext);
  const type = readerType(useReaderProfile()), runtime = usePaneRuntime();
  const open: OpenReadLink = (href,event,labelHint) => { activateTargetLink({runtime,event,target:{href,labelHint}}); };
  const [received, setPage] = useState<Exclude<NoteView, {kind: "changed"}> | null>(null);
  const [request, setRequest] = useState<{cursor: string | null}>({cursor: null});
  const [error, setError] = useState<unknown>(null);
  const [reading, setReading] = useState(false);
  const first = useRef(true);
  const head = useRef("0");
  const committedLocal = useRef(false);
  const hasShown = useRef(false);
  const candidate = useContext(SelectedReadPlacementContext);
  const placement = (active || hasShown.current) && entry?.accountId === account && entry.blockId === block && entry.via === via
    && candidate?.matches(entry, visit) ? candidate : null;
  const transferred = useSyncExternalStore(placement?.subscribe ?? noSubscription, placement?.getSnapshot ?? noPlacement, noPlacement);
  const page = placement ? transferred : received;
  const [local, setLocal] = useState<"note" | "missing" | null>(null), [presented, setPresented] = useState(false);
  const [localError, setLocalError] = useState<unknown>(null), [attempt, retry] = useState(0);
  const remote = useRef<HTMLDivElement>(null);
  const selection = useRef<{saved: NoteViewSelection; find(id: string): HTMLElement | null} | null>(null);
  const focusedLink = useRef<HTMLAnchorElement | null>(null);
  const scroll = useRef<{pane: HTMLElement; top: number} | null>(null);
  const mayFetch = active && !placement && !installedApp && !local && (store === null || hasShown.current);
  useEffect(() => {
    if (!mayFetch) return;
    const controller = new AbortController();
    const {signal} = controller;
    const issued = first.current && request.cursor === null && entry?.accountId === account && entry.blockId === block && entry.via === via
      ? entry.claim(visit) : null;
    const load = async () => {
      setReading(true); setError(null);
      const view = await (issued ?? readNoteView(account, block, via, request.cursor, signal));
      if (signal.aborted || committedLocal.current) return;
      if (hasShown.current) head.current = view.head_cursor;
      first.current = false;
      setPage(view);
    };
    void load().catch(cause => {
      if (signal.aborted || committedLocal.current) return;
      first.current = false;
      if (isApiError(cause) && (cause.status === 401 || cause.status === 403)) { setPage(null); head.current = "0"; hasShown.current = false; }
      setError(cause);
      window.dispatchEvent(new Event("nexus:authored-needed"));
    })
      .finally(() => { if (!signal.aborted) setReading(false); });
    return () => controller.abort();
  }, [mayFetch, entry, request, account, block, via, visit]);
  const canShow = availability.kind !== "opening";
  useLayoutEffect(() => {
    if (!active || !page || !transferred && (!canShow || store && !hasShown.current) || local) return;
    hasShown.current = true;
    head.current = page.head_cursor;
  }, [active, canShow, page, transferred, store, local]);

  // Compare only the server's applied prefix, read atomically with the target.
  // No read from staging can grant the editor. Publishing the local source is
  // one-way for the lifetime of this visit, including local read failures.
  useEffect(() => {
    if (!store || !active || local) return;
    let live = true, checking = false, again = false;
    setLocalError(null);
    const check = async () => {
      if (checking) { again = true; return; }
      checking = true;
      try {
        do {
          again = false;
          const ref = `note_block:${block}`;
          let missing = false;
          if (placement || hasShown.current || via !== null) {
            const selection = {refs: [ref], link_ids: via === null ? [] : [via], source_refs: [], anchor_ids: []};
            // A link's endpoints are immutable. Resolve its peer first, then read
            // liveness, body and the applied feed prefix in a single transaction.
            if (via !== null) {
              const edge = (await store.readStates({...selection, refs: []})).links[0];
              if (edge) selection.refs.push(edge.endpoint_a === ref ? edge.endpoint_b : edge.endpoint_a);
            }
            const {replica, states} = await store.readSnapshot(selection);
            if (!live || committedLocal.current) return;
            if (replica.account_id !== account) throw new Error("note promotion crossed accounts");
            if (!replica.provisioning_complete || BigInt(replica.server_cursor) < BigInt(head.current)) continue;
            if (via !== null) {
              const {isVisible} = await import("@nexus/authored/merge");
              const edge = states.links[0];
              missing = !edge || ![edge.endpoint_a, edge.endpoint_b].includes(ref)
                || !isVisible(edge.add_vv, edge.remove_vv)
                || states.resources.some(row => row.ref !== ref && !isVisible(row.touch_vv, row.delete_vv));
            }
            if (!live || committedLocal.current) return;
            if (placement ? !placement.freezeIfCovered(replica.server_cursor) : BigInt(replica.server_cursor) < BigInt(head.current)) continue;
          }
          if (!live) return;
          committedLocal.current = true;
          setLocal(missing ? "missing" : "note");
          return;
        } while (again);
      } catch (cause) { if (live) setLocalError(cause); }
      finally { checking = false; }
    };
    const stop = store.sync_status(() => { void check(); });
    return () => { live = false; stop(); };
  }, [store, active, block, via, account, local, attempt, placement]);
  const localUsable = useCallback((find: (id: string) => HTMLElement | null) => {
    if (presented) return;
    if (remote.current) {
      const pane = remote.current.closest<HTMLElement>("[data-pane-content]");
      if (pane) scroll.current = {pane, top: pane.scrollTop};
      const saved = captureNoteSelection(remote.current);
      if (saved) selection.current = {saved, find};
      const anchor = document.activeElement;
      const source = anchor?.closest<HTMLElement>("[data-note-occurrence]");
      if (anchor instanceof HTMLAnchorElement && source && remote.current.contains(source)) {
        const field = find(source.dataset.noteOccurrence!);
        const target = field?.closest("[data-outline-row]") ?? field;
        const links = (scope: Element) => [...scope.querySelectorAll<HTMLAnchorElement>("a[href]")].filter(link => link.href === anchor.href);
        focusedLink.current = target ? links(target)[links(source).indexOf(anchor)] ?? null : null;
      }
    }
    setPresented(true);
  }, [presented]);
  useLayoutEffect(() => {
    if (!presented) return;
    if (document.activeElement === document.body && focusedLink.current?.isConnected) focusedLink.current.focus({preventScroll: true});
    focusedLink.current = null;
    const pending = selection.current;
    if (pending) { selection.current = null; restoreNoteSelection(pending.saved, pending.find); }
    if (scroll.current) { scroll.current.pane.scrollTop = scroll.current.top; scroll.current = null; }
  }, [presented]);
  const waiting = availability.kind === "unavailable" ? availability.reason : null;
  const showRemote = local !== "missing" && !presented && page !== null && (transferred !== null || canShow && (!store || hasShown.current));
  usePaneReturnReady(local === "missing" || presented || showRemote || error !== null || localError !== null);
  useUsablePaint(active && (local === "missing" || presented || showRemote));
  return <>
    {local === "missing" && <Fact line={{fact: "this note is no longer available."}}/>}
    {!presented && local !== "missing" && <div {...type} ref={remote}>
      {placement && (showRemote || !local) ? <SelectedReadSlot placement={placement} entry={entry} visit={visit} open={open} waiting={waiting}/> : showRemote ? <NoteReadPage page={page} open={open} waiting={waiting}
        reading={reading} navigate={cursor => setRequest({cursor})}/>
        : !error && !localError && !local && <Ruling/>}
      {error !== null && !store && <Failed noun="this note" error={error} retry={{run: () => setRequest({...request})}}/>}
      {localError !== null && <AuthoredReadFailure noun="this note" error={localError} retry={() => retry(n => n + 1)}/>}
    </div>}
    {local === "note" && <div style={!presented && showRemote ? {position: "absolute", visibility: "hidden", pointerEvents: "none", width: "100%"} : undefined}>
      <Suspense fallback={showRemote ? null : <Ruling/>}><LocalNote onUsable={localUsable}/></Suspense>
    </div>}
  </>;
}
