"use client";

/** Installed catalog memory and refresh owner. Native owns durable publication;
 * this owner binds one account, replaces whole indexes and retires late file reads.
 * Readers see the index projected over this device's listening facts; the raw
 * snapshot's observations go to native so it can adopt resets it lacks.
 * Remote writes never await this work. No catalog state enters browser storage. */
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ApiError, apiFetch, isApiError, WIRE_HEADER } from "@/lib/api/client";
import { useChangeStamp } from "@/lib/api/changes";
import { WIRE_REVISION } from "@/lib/api/wire.gen";
import { isAbortError } from "@/lib/errors";
import { installedApp, remoteReady } from "@/lib/native/admission";
import { useRemoteAdmission } from "@/lib/native/admissionHooks";
import { readCatalogStatus, refreshCatalog, subscribeCatalogStatus } from "@/lib/native/client";
import type { CatalogStatus } from "@/lib/native/contracts";
import { isRecord } from "@/lib/validation";
import { currentListening, liveGroupCovers, observeConsumption, unstamped, useListening, type StampedRead } from "@/lib/consumption/listening";
import { useLocalContent } from "@/lib/offline/localContent";
import { catalogObservations, indexCatalog, projectCatalog, type CatalogIndex, type OfflineCatalog } from "./selectors";
import type { CatalogRead, CatalogSource } from "./types";
import type { ServerValue } from "@/lib/api/serverState";
import { idbValue, mediaTransaction, openMediaDatabase } from "@/lib/offline/browserDatabase";
import { readBrowserAdmission } from "@/lib/authored/binding";
import { indexReading } from "@/lib/panes/indexRows";

const CATALOG_FORMAT_VERSION: OfflineCatalog["format_version"] = 6;

interface State { readonly data: CatalogIndex | null; readonly loading: boolean; readonly status: CatalogStatus | null; readonly error: ApiError | null; readonly completed: number; readonly accepting: boolean }
function createOwner(accountId: string, browserLifetime: string | undefined) {
  const local = installedApp || browserLifetime !== undefined;
  let state: State = { data: null, loading: local, status: null, error: null, completed: 0, accepting: false };
  const listeners = new Set<() => void>();
  let epoch = 0;
  let file: { controller: AbortController; promise: Promise<void> } | null = null;
  let initial: Promise<void> | null = null;
  let unsubscribe: (() => void) | null = null;
  let pushes = 0;
  let stopped = false;
  let lifetime = 0;
  let acceptance: Promise<void> | null = null;
  const publish = (next: State) => { state = next; for (const listener of listeners) listener(); };
  async function desktop<T>(work: (db: IDBDatabase) => Promise<T>) {
    const admission = await readBrowserAdmission();
    if (admission.kind !== "bound" || admission.lifetime !== browserLifetime || admission.binding.account.account_id !== accountId)
      throw new DOMException("catalog account retired", "AbortError");
    const db = await openMediaDatabase(accountId);
    try { return await work(db); } finally { db.close(); }
  }
  function readFile(): Promise<void> {
    file?.controller.abort();
    const controller = new AbortController();
    const generation = ++epoch;
    const promise = (async () => {
      try {
        const envelope = browserLifetime !== undefined
          ? await desktop(db => mediaTransaction(db, ["catalog"], "readonly", async tx =>
              (await idbValue<{ data: OfflineCatalog } | undefined>(tx.objectStore("catalog").get(browserLifetime))) ?? null))
          : await (async (): Promise<{ data: OfflineCatalog } | null> => {
            const response = await fetch("/_nexus/device/catalog.json", { cache: "no-store", signal: controller.signal, headers: { [WIRE_HEADER]: String(WIRE_REVISION) } });
            if (!response.ok && response.status !== 204) {
              const body: unknown = await response.json();
              const error = isRecord(body) && isRecord(body.error) ? body.error : null;
              throw new ApiError(response.status, typeof error?.code === "string" ? error.code : "E_CATALOG_IO", typeof error?.message === "string" ? error.message : "saved catalog couldn’t be opened");
            }
            return response.status === 204 ? null : await response.json();
          })();
        if (controller.signal.aborted || generation !== epoch || stopped) return;
        if (envelope !== null && (envelope.data.account_id !== accountId || envelope.data.wire_revision !== WIRE_REVISION || envelope.data.format_version !== CATALOG_FORMAT_VERSION))
          throw new ApiError(0, "E_CATALOG_INCOMPATIBLE", "saved catalog needs an online rebuild");
        const data = envelope === null ? null : indexCatalog(envelope.data);
        publish({ ...state, data, loading: false, error: null });
      } catch (error) {
        if (controller.signal.aborted || generation !== epoch || stopped || isAbortError(error)) return;
        publish({ ...state, data: null, loading: false, error: isApiError(error) ? error : new ApiError(0, "E_CATALOG_INVALID", "saved catalog couldn’t be opened") });
      } finally { if (file?.controller === controller) file = null; }
    })();
    file = { controller, promise };
    return promise;
  }
  function adoptStatus(status: CatalogStatus) {
    if (stopped) return;
    const previous = state.status?.snapshot?.snapshot_id ?? state.data?.value.snapshot_id ?? null;
    publish({ ...state, status, error: state.data !== null ? null : state.error, completed: state.completed + (state.status?.refreshing && !status.refreshing ? 1 : 0) });
    if ((status.snapshot?.snapshot_id ?? null) !== previous) void readFile();
  }
  function start() {
    if (!local || unsubscribe !== null) return;
    stopped = false;
    const started = ++lifetime;
    unsubscribe = browserLifetime !== undefined ? () => {} : subscribeCatalogStatus(status => { pushes += 1; adoptStatus(status); });
    initial = readFile();
    if (browserLifetime !== undefined) return;
    void initial.then(() => {
      if (stopped || started !== lifetime) return;
      const before = pushes;
      void readCatalogStatus().then(status => { if (started === lifetime && before === pushes) adoptStatus(status); }, error => {
        if (!stopped && started === lifetime && before === pushes) publish({ ...state, error: isApiError(error) ? error : new ApiError(0, "E_CATALOG_IO", "catalog status couldn’t be read") });
      });
    });
  }
  return {
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    get: () => state,
    start,
    stop() { stopped = true; lifetime += 1; epoch += 1; file?.controller.abort(); file = null; initial = null; acceptance = null; state = { ...state, accepting: false }; unsubscribe?.(); unsubscribe = null; },
    async load(signal: AbortSignal) {
      start();
      await initial;
      while (file !== null) { signal.throwIfAborted(); await file.promise; }
      signal.throwIfAborted();
      if (state.error !== null && state.data === null) throw state.error;
      return state.data;
    },
    refresh(): Promise<void> {
      if (!local || stopped || !remoteReady() || document.visibilityState === "hidden") return Promise.resolve();
      if (acceptance !== null) return acceptance;
      const before = pushes;
      const started = lifetime;
      const completed = state.completed;
      publish({ ...state, accepting: true });
      const request = (async () => {
        try {
          if (browserLifetime === undefined) {
            const status = await refreshCatalog();
            if (started === lifetime && before === pushes) adoptStatus(status);
          } else {
            const envelope = await apiFetch<{ data: OfflineCatalog }>("/api/offline-catalog", { signal: AbortSignal.timeout(30_000) });
            if (envelope.data.account_id !== accountId || envelope.data.wire_revision !== WIRE_REVISION || envelope.data.format_version !== CATALOG_FORMAT_VERSION)
              throw new ApiError(0, "E_CATALOG_INCOMPATIBLE", "saved catalog needs an online rebuild");
            if (stopped || started !== lifetime) return;
            await desktop(db => mediaTransaction(db, ["catalog"], "readwrite", async tx => {
              await idbValue(tx.objectStore("catalog").put(envelope, browserLifetime));
            }));
            if (!stopped && started === lifetime) await readFile();
          }
        }
        catch (error) { if (!stopped && started === lifetime && before === pushes) publish({ ...state, error: isApiError(error) ? error : new ApiError(0, "E_CATALOG_IO", "catalog couldn’t be updated") }); }
        finally {
          if (started === lifetime) acceptance = null;
          if (!stopped && started === lifetime) publish({ ...state, accepting: false,
            completed: state.completed + (state.completed === completed && !state.status?.refreshing ? 1 : 0) });
        }
      })();
      acceptance = request;
      return request;
    },
  };
}
type Owner = ReturnType<typeof createOwner>;
const Context = createContext<Owner | null>(null);

export function CatalogProvider({ accountId, browserLifetime, children }: {
  readonly accountId: string;
  readonly browserLifetime?: string;
  readonly children: ReactNode;
}) {
  const owner = useMemo(() => createOwner(accountId, browserLifetime), [accountId, browserLifetime]);
  const admission = useRemoteAdmission();
  const changes = useChangeStamp("Libraries", "Entries", "Metadata", "Feeds", "PodcastEpisodes", "Lectern", "Notes", "Chats");
  const state = useSyncExternalStore(owner.subscribe, owner.get, owner.get);
  const pending = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastChanges = useRef(changes);
  useEffect(() => { owner.start(); return () => owner.stop(); }, [owner]);
  const refresh = useCallback((change = false) => {
    if (!remoteReady() || document.visibilityState === "hidden") return;
    if (owner.get().accepting || owner.get().status?.refreshing) { if (change) pending.current = true; return; }
    void owner.refresh();
  }, [owner]);
  useEffect(() => {
    if (admission === "Ready") refresh();
  }, [admission, refresh]);
  useEffect(() => {
    const foreground = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", foreground);
    window.addEventListener("online", foreground);
    return () => { document.removeEventListener("visibilitychange", foreground); window.removeEventListener("online", foreground); };
  }, [refresh]);
  useEffect(() => {
    if (changes === lastChanges.current) return;
    lastChanges.current = changes;
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = setTimeout(() => { timer.current = null; refresh(true); }, 30_000);
    return () => { if (timer.current !== null) clearTimeout(timer.current); };
  }, [changes, refresh]);
  // Forwarding filters to media native retains, so a new listening entry or download
  // can make an already-shown catalog observation newly relevant.
  const listening = useListening();
  const downloads = useLocalContent().index;
  useEffect(() => {
    if (state.data !== null) observeConsumption(catalogObservations(state.data));
  }, [state.data, listening.facts, downloads]);
  const completed = useRef(state.completed);
  useEffect(() => {
    if (state.accepting || completed.current === state.completed) return;
    completed.current = state.completed;
    const queued = pending.current;
    pending.current = false;
    if (queued && state.status?.last_error === null && state.error === null) refresh();
  }, [state.accepting, state.completed, state.status, state.error, refresh]);
  return <Context value={owner}>{children}</Context>;
}

/** `data` is the saved index as this device's listening shows it; `raw` is the dated
 * snapshot itself, for relationships the projection may hide (lectern membership). */
export function useCatalogState() {
  const owner = useContext(Context);
  const empty = useMemo<State>(() => ({ data: null, loading: false, status: null, error: null, completed: 0, accepting: false }), []);
  const state = useSyncExternalStore(owner?.subscribe ?? (() => () => {}), owner?.get ?? (() => empty), () => empty);
  const { facts } = useListening();
  const data = useMemo(() => state.data === null ? null : projectCatalog(state.data, facts), [state.data, facts]);
  return { ...state, raw: state.data, data, refresh: owner?.refresh ?? (async () => {}) };
}

/**
 * A pane group's shown source. Lost remote admission returns the whole group to its
 * saved projection; afterwards it promotes only when every part is a complete live
 * read and those reads cover this device's relevant listening (`usePromoteLiveGroup`).
 * A promoted connected group stays live and retains its accepted token. While dated, `stale` follows `Consumption`,
 * so every part rereads once a receipt can raise the floor; live groups keep their
 * ordinary invalidation. Call before the group's reads.
 */
export function useLiveGroup(key: string) {
  const admission = useRemoteAdmission();
  const consumption = useChangeStamp("Consumption");
  const [promotion, setPromotion] = useState<{ key: string; stale: string } | null>(null);
  const promoted = promotion?.key ?? null;
  const setPromoted = useCallback((next: string | null) => {
    setPromotion(next === null ? null : { key: next, stale: consumption });
  }, [consumption]);
  const live = promoted === key && admission === "Ready";
  // Promotion changes presentation, not read demand. Keep the token whose
  // complete stamped observation passed the listening floor at promotion.
  return { key, live, stale: live && promotion !== null ? promotion.stale : consumption, admission, promoted, setPromoted };
}

/**
 * Commits the group's promotion before paint, against the listening facts current at
 * commit. `revisions` are the parts' consumption revisions once every part is a
 * complete live read (else null); `relevant` is the group's unfiltered saved media,
 * memoized by its owner. Call after the group's reads.
 */
export function usePromoteLiveGroup(group: ReturnType<typeof useLiveGroup>, revisions: readonly string[] | null, relevant: ReadonlySet<string>) {
  const listening = useListening();
  const { key, admission, promoted, setPromoted } = group;
  const identity = revisions === null ? null : revisions.join(",");
  useLayoutEffect(() => {
    if (admission !== "Ready") {
      if (promoted !== null) setPromoted(null);
      return;
    }
    if (promoted === key || identity === null) return;
    if (liveGroupCovers(currentListening(), mediaId => relevant.has(mediaId), identity.split(","))) setPromoted(key);
  }, [admission, identity, key, listening, promoted, relevant, setPromoted]);
}

function catalogSource(catalog: CatalogIndex): CatalogSource {
  return { kind: "catalog", snapshot_id: catalog.value.snapshot_id, captured_at: catalog.value.captured_at };
}

export function useCatalogRead<T>(selector: (catalog: CatalogIndex) => T | null): CatalogRead<T> | undefined {
  const owner = useContext(Context);
  const state = useCatalogState();
  const selection = useRef(selector);
  selection.current = selector;
  return useMemo<CatalogRead<T> | undefined>(() => owner === null ? undefined : {
    snapshot_id: state.data?.value.snapshot_id ?? null,
    async load(signal: AbortSignal) {
      const raw = await owner.load(signal);
      if (raw === null) return null;
      const data = projectCatalog(raw, currentListening().facts);
      const selected = selection.current(data);
      if (selected === null) throw new ApiError(0, "E_CATALOG_COVERAGE", "not in the saved catalog");
      return { data: selected, source: catalogSource(data) };
    },
  }, [owner, state.data]);
}

/** The saved and server indexes each carry the consumption revision of their own read. */
export function useStampedCatalogRead<T>(select: (catalog: CatalogIndex) => T | null) {
  return useCatalogRead(catalog => {
    const data = select(catalog);
    return data === null ? null : { data, consumption_revision: catalog.value.consumption_revision };
  });
}

/** A dated group shows one selection from the current listening-projected catalog.
 * The pane supplies null when its group is live or the view cannot show saved rows. */
export function useCatalogIndexView<T>(raw: ServerValue<StampedRead<T>>, catalog: CatalogIndex | null,
  select: (catalog: CatalogIndex) => T | null): ServerValue<T> {
  const saved = useMemo(() => {
    if (catalog === null) return null;
    try {
      const data = select(catalog);
      return data === null ? null : { data, source: catalogSource(catalog) };
    } catch (error) {
      if (isApiError(error)) return null;
      throw error;
    }
  }, [catalog, select]);
  return saved === null ? unstamped(raw) : {
    ...raw, ...saved, status: "ready", fresh: false, acceptedStale: null, generation: 0,
    error: raw.status === "loading" ? null : raw.error, refreshing: indexReading(raw),
  };
}
