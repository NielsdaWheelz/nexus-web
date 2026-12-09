"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { isApiError } from "@/lib/api/client";
import NoteReadPage from "./NoteReadPage";
import LibraryReadPage from "@/lib/libraries/LibraryReadPage";
import type { startLibraryView } from "@/lib/libraries/entryRead";
import { SelectedReadHome, type createSelectedReadPlacement } from "@/lib/workspace/selectedReadPlacement";
import { useUsablePaint } from "@/lib/workspace/useUsablePaint";
import { readNoteView, type startNoteView } from "./noteView";
import styles from "./browserWorkspace.module.css";

export type EarlyRead =
  | { kind: "note"; entry: ReturnType<typeof startNoteView>; placement: ReturnType<typeof createSelectedReadPlacement>; local: boolean; proceed(): void }
  | { kind: "libraries"; entry: ReturnType<typeof startLibraryView>; proceed(): void };

export default function BrowserEarlyRead({ early }: { early: EarlyRead }) {
  return early.kind === "note"
    ? <EarlyNote entry={early.entry} placement={early.placement} local={early.local} proceed={early.proceed} />
    : <EarlyLibraries entry={early.entry} proceed={early.proceed} />;
}

function EarlyNote({ entry, placement, local, proceed }: {
  entry: ReturnType<typeof startNoteView>;
  placement: ReturnType<typeof createSelectedReadPlacement>;
  local: boolean;
  proceed(): void;
}) {
  const page = useSyncExternalStore(placement.subscribe, placement.getSnapshot, placement.getSnapshot);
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
      let view = await (cursor === null && attempt === 0 ? entry.result : readNoteView(entry.accountId, entry.blockId, entry.via, cursor, signal));
      while (!signal.aborted && view.kind === "changed") {
        view = await readNoteView(entry.accountId, entry.blockId, entry.via, view.restart, signal);
      }
      if (!signal.aborted && view.kind !== "changed") placement.show(view);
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
    {page !== null ? <NoteReadPage page={page} open={placement.open} waiting={local ? null : "device storage is unavailable in this tab."}
      reading={reading} navigate={setCursor} />
      : !failed ? <p role="status">opening note…</p> : null}
    {failed ? <p role="status">couldn’t open this note. <button type="button" onClick={() => setAttempt(n => n + 1)}>retry</button></p> : null}
  </SelectedReadHome>;
}

function EarlyLibraries({ entry, proceed }: {
  entry: ReturnType<typeof startLibraryView>;
  proceed(): void;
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
    {data ? <LibraryReadPage {...data} /> : <p role="status">{failed ? "couldn’t open your libraries." : "opening libraries…"}</p>}
  </main>;
}
