"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { OpenReadLink } from "@/components/resources/ResourceReference";
import { isApiError } from "@/lib/api/client";
import { readerType } from "@/lib/reader/typography";
import NoteReadPage from "./NoteReadPage";
import LibraryReadPage from "@/lib/libraries/LibraryReadPage";
import type { startLibraryView } from "@/lib/libraries/entryRead";
import { SelectedReadHome, type createSelectedReadPlacement } from "@/lib/workspace/selectedReadPlacement";
import { useUsablePaint } from "@/lib/workspace/useUsablePaint";
import { readNoteView, type startNoteView } from "./noteView";
import styles from "./browserWorkspace.module.css";

export type EarlyRead =
  | { kind: "note"; entry: ReturnType<typeof startNoteView>; placement: ReturnType<typeof createSelectedReadPlacement>; local: boolean; proceed(): void; open: OpenReadLink }
  | { kind: "libraries"; entry: ReturnType<typeof startLibraryView>; proceed(): void; open: OpenReadLink };

export default function BrowserEarlyRead({ early }: { early: EarlyRead }) {
  return early.kind === "note"
    ? <EarlyNote entry={early.entry} placement={early.placement} local={early.local} proceed={early.proceed} open={early.open} />
    : <EarlyLibraries entry={early.entry} proceed={early.proceed} open={early.open} />;
}

function EarlyNote({ entry, placement, local, proceed, open }: {
  entry: ReturnType<typeof startNoteView>;
  placement: ReturnType<typeof createSelectedReadPlacement>;
  local: boolean;
  proceed(): void;
  open: OpenReadLink;
}) {
  const page = useSyncExternalStore(placement.subscribe, placement.getSnapshot, placement.getSnapshot);
  const waiting = useSyncExternalStore(placement.subscribe, placement.getWaiting, placement.getWaiting);
  const [cursor, setCursor] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [reading, setReading] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    const load = async () => {
      setReading(true);
      setFailed(false);
      const view = await (cursor === null && attempt === 0 ? entry.result : readNoteView(entry.accountId, entry.blockId, cursor, signal));
      if (!signal.aborted) placement.show(view);
    };
    void load().catch(error => {
      if (signal.aborted) return;
      if (isApiError(error) && (error.status === 401 || error.status === 403)) placement.show(null);
      setFailed(true);
    })
      .finally(() => { if (!signal.aborted) setReading(false); });
    return () => controller.abort();
  }, [attempt, cursor, entry, placement]);
  useUsablePaint(page !== null, proceed);
  useEffect(() => { if (failed && page === null) proceed(); }, [failed, page, proceed]);
  return <SelectedReadHome placement={placement} className={styles.firstRead}>
    {page !== null ? <div {...readerType}><NoteReadPage page={page} remoteImageAccount={entry.accountId} open={(...args) => { if (!placement.open(...args)) open(...args); }} waiting={waiting ?? (local ? null : "device storage is unavailable in this tab.")}
      reading={reading} navigate={setCursor} /></div>
      : !failed ? <p role="status">opening note…</p> : null}
    {failed ? <p role="status">couldn’t open this note. <button type="button" onClick={() => setAttempt(n => n + 1)}>retry</button></p> : null}
  </SelectedReadHome>;
}

function EarlyLibraries({ entry, proceed, open }: {
  entry: ReturnType<typeof startLibraryView>;
  proceed(): void;
  open: OpenReadLink;
}) {
  const [data, setData] = useState<{
    libraries: Awaited<typeof entry.libraries>;
    invitations: Awaited<typeof entry.invitations>;
  } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    void Promise.all([entry.libraries, entry.invitations]).then(([libraries, invitations]) => {
      if (live) setData({ libraries, invitations });
    }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [entry]);

  useUsablePaint(data !== null, proceed);
  useEffect(() => { if (failed) proceed(); }, [failed, proceed]);
  return <main ref={entry.mountEarly} className={styles.firstRead}>
    {data ? <LibraryReadPage {...data} open={open} /> : <p role="status">{failed ? "couldn’t open your libraries." : "opening libraries…"}</p>}
  </main>;
}
