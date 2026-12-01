import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { apiFetch, isApiError, requestWithDeadline } from "@/lib/api/client";
import { readBrowserAdmission } from "@/lib/authored/binding";
import { CHUNK_SIZE, collectMedia, idbValue, mediaDatabaseName, mediaTransaction, openMediaDatabase, pinKey, type BrowserLease, type SavedPin } from "./browserDatabase";
import { pinRoute, validateManifest, type EditionLease, type PinCheck, type PinHead, type PinKey, type PinManifest, type PinMember, type PinRow } from "./pins";

const HOUR = 60 * 60 * 1000;
const CHECK_TIMEOUT = 20_000;
const BATCH_SIZE = 64;

export function browserPinOwner(accountId: string, lifetime: string) {
  const lifetimeSignal = new AbortController();
  const signal = lifetimeSignal.signal;
  const listeners = new Set<() => void>();
  const name = mediaDatabaseName(accountId);
  const channel = new BroadcastChannel(name);
  let rows: readonly PinRow[] | null = null;
  let retired = new Set<string>();
  let available = false;
  let storageError = false;
  let running = false;
  let readGeneration = 0;
  let requested = false;
  let pendingRetry: ReturnType<typeof setTimeout> | undefined;
  let retryMs = 2_000;
  let pendingOnly = false;
  let force = false;
  const pendingKeys = new Set<string>();
  const repairs = new Set<string>();
  let snapshot: {
    rows: readonly PinRow[] | null; retired: ReadonlySet<string>; available: boolean; storageError: boolean;
  } = { rows, retired, available, storageError };

  function publish() {
    snapshot = { rows, retired, available, storageError };
    for (const listener of listeners) listener();
  }

  async function admitted() {
    signal.throwIfAborted();
    const current = await readBrowserAdmission();
    if (current.binding?.account.account_id !== accountId || current.lifetime !== lifetime)
      throw new DOMException("download account retired", "AbortError");
  }

  async function open<T>(run: (database: IDBDatabase) => Promise<T>): Promise<T> {
    await admitted();
    const database = await openMediaDatabase(accountId);
    try { return await run(database); }
    finally { database.close(); }
  }

  async function readRows() {
    const request = ++readGeneration;
    try {
      const next = await open(database => mediaTransaction(database, ["pins"], "readonly", async transaction =>
        (await idbValue<SavedPin[]>(transaction.objectStore("pins").getAll())).filter(pin => pin.lifetime === lifetime)));
      if (signal.aborted || request !== readGeneration) return;
      rows = next;
      storageError = false;
    } catch {
      if (signal.aborted || request !== readGeneration) return;
      storageError = true;
    }
    publish();
  }

  function changed(ids: readonly string[] = []) {
    if (signal.aborted) return;
    if (ids.length > 0) retired = new Set([...retired, ...ids]);
    channel.postMessage({ lifetime, ids });
    void readRows();
  }

  channel.onmessage = ({ data }) => {
    if (data.lifetime !== lifetime) return;
    retired = new Set([...retired, ...data.ids]);
    void readRows();
  };

  async function changeRow(database: IDBDatabase, pin: SavedPin, state: Pick<PinRow, "state" | "error">, pendingManifestId = pin.pendingManifestId) {
    await admitted();
    return mediaTransaction(database, ["pins"], "readwrite", async transaction => {
      const pins = transaction.objectStore("pins");
      const current = await idbValue<SavedPin | undefined>(pins.get(pinKey(pin)));
      if (current?.intent_id === pin.intent_id) pins.put({ ...current, ...state, pendingManifestId }, pinKey(pin));
    });
  }

  async function stage(database: IDBDatabase, manifest: PinManifest, member: PinMember) {
    const { digest, byte_count: size, mime } = member;
    if (digest === null || size === null || mime === null) throw new Error("incomplete member");
    if (member.role === "audio" && !document.createElement("audio").canPlayType(mime))
      throw new Error("this browser cannot play the recording’s format");
    const stored = await mediaTransaction(database, ["objects"], "readonly", tx => idbValue<number | undefined>(tx.objectStore("objects").get(digest)));
    if (stored === size) return;
    const path = `/api/pins/component?${new URLSearchParams({ manifest_id: manifest.manifest_id, key: member.key })}` as const;
    const jsonType = mime.split(";")[0] === "application/json";
    const hash = sha256.create();
    let offset = 0;
    let index = 0;
    if (!jsonType) {
      await mediaTransaction(database, ["chunks"], "readonly", async tx => {
        const chunks = tx.objectStore("chunks");
        while (offset + CHUNK_SIZE < size) {
          const chunk = await idbValue<Uint8Array | undefined>(chunks.get([digest, index]));
          if (chunk?.length !== CHUNK_SIZE) break;
          hash.update(chunk);
          offset += chunk.length;
          index++;
        }
      });
    }
    await mediaTransaction(database, ["staging"], "readwrite", async tx => {
      await idbValue(tx.objectStore("staging").put(manifest.manifest_id, digest));
    });
    const start = offset;
    const etag = `"${digest}"`;
    let corrupt = false;
    try {
      await apiFetch(path, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(30 * 60_000)]),
        headers: start === 0 ? undefined : { Range: `bytes=${start}-`, "If-Range": etag },
      }, async (response, current) => {
        if (!response.body || response.headers.get("content-type")?.split(";")[0] !== mime.split(";")[0] ||
            response.headers.get("etag") !== etag || response.status !== (start === 0 ? 200 : 206) ||
            (start > 0 && response.headers.get("content-range") !== `bytes ${start}-${size - 1}/${size}`)) {
          corrupt = true;
          await response.body?.cancel();
          throw new Error("download member validation failed");
        }
        const reader = response.body.getReader();
        const buffered: Uint8Array[] = [];
        let used = 0;
        let chunk = new Uint8Array(CHUNK_SIZE);
        let json = "";
        const decoder = jsonType ? new TextDecoder("utf-8", { fatal: true }) : null;
        async function flush() {
          await mediaTransaction(database, ["chunks"], "readwrite", async tx => {
            const store = tx.objectStore("chunks");
            for (const block of buffered) store.put(block, [digest!, index++]);
          });
          buffered.length = 0;
        }
        try {
          for (let next = await reader.read(); !next.done; next = await reader.read()) {
            signal.throwIfAborted();
            if (!current()) throw new DOMException("download account retired", "AbortError");
            offset += next.value.byteLength;
            if (offset > size) { corrupt = true; throw new Error("download member exceeds declared length"); }
            hash.update(next.value);
            if (decoder) json += decoder.decode(next.value, { stream: true });
            for (let position = 0; position < next.value.length;) {
              const count = Math.min(CHUNK_SIZE - used, next.value.length - position);
              chunk.set(next.value.subarray(position, position + count), used);
              used += count;
              position += count;
              if (used === CHUNK_SIZE) {
                buffered.push(chunk);
                if (buffered.length === 8) await flush();
                chunk = new Uint8Array(CHUNK_SIZE);
                used = 0;
              }
            }
          }
          if (offset !== size) throw new Error("download member ended early");
          if (bytesToHex(hash.digest()) !== digest) { corrupt = true; throw new Error("download bytes could not be verified"); }
          if (decoder) JSON.parse(json + decoder.decode());
          if (used > 0) buffered.push(chunk.slice(0, used));
          if (buffered.length > 0) await flush();
          await mediaTransaction(database, ["objects", "staging"], "readwrite", async tx => {
            tx.objectStore("objects").put(size, digest);
          });
        } finally {
          await reader.cancel().catch(() => undefined);
        }
      });
    } catch (error) {
      if (corrupt) await mediaTransaction(database, ["chunks", "objects", "staging"], "readwrite", async tx => {
        tx.objectStore("chunks").delete(IDBKeyRange.bound([digest, 0], [digest, Number.MAX_SAFE_INTEGER]));
        tx.objectStore("objects").delete(digest);
        tx.objectStore("staging").delete(digest);
      });
      throw error;
    }
  }

  async function download(database: IDBDatabase, pin: SavedPin, head: PinHead) {
    const query = new URLSearchParams({ ref: pin.ref, selection: pin.selection, manifest_id: head.manifest_id });
    const { data: manifest } = await requestWithDeadline({ signal, timeoutMs: CHECK_TIMEOUT, request: attempt =>
      apiFetch<{ data: PinManifest }>(`/api/pins/manifest?${query}`, { signal: attempt }) });
    validateManifest(manifest, accountId, pin, head);
    await changeRow(database, pin, { state: "downloading", error: pin.error === "unverified_access" ? pin.error : null }, manifest.manifest_id);
    changed();
    const components: PinMember[] = [];
    for (const member of manifest.components) {
      if (member.coverage !== "present") { components.push(member); continue; }
      try {
        await stage(database, manifest, member);
        components.push(member);
      } catch (error) {
        if (signal.aborted || (pin.manifest_id !== null && pin.error !== "unverified_access") ||
            ["detail", "episode", "audio", "reader", "pdf"].includes(member.role)) throw error;
        components.push({ ...member, coverage: "unavailable", digest: null, byte_count: null, mime: null });
      }
    }
    const complete = components.every(member => member.coverage !== "unavailable");
    if (!complete && pin.manifest_id !== null && pin.error !== "unverified_access" && manifest.manifest_id !== pin.manifest_id)
      throw new Error("updated download is incomplete");
    const localId = crypto.randomUUID();
    await admitted();
    await mediaTransaction(database, ["pins", "editions", "objects"], "readwrite", async transaction => {
      const pins = transaction.objectStore("pins");
      const current = await idbValue<SavedPin | undefined>(pins.get(pinKey(pin)));
      if (current?.intent_id !== pin.intent_id || current.manifest_id !== pin.manifest_id) return;
      for (const member of components) {
        if (member.coverage !== "present") continue;
        const size = await idbValue<number | undefined>(transaction.objectStore("objects").get(member.digest!));
        if (size !== member.byte_count) throw new Error("verified download member is missing");
      }
      transaction.objectStore("editions").put({ ...manifest, components }, localId);
      pins.put({ ...current, ...head, title: manifest.title, localId, pendingManifestId: null, error: null,
        state: complete ? "ready" : "partial" } satisfies SavedPin, pinKey(current));
    });
  }

  async function suspend(database: IDBDatabase, pin: SavedPin, reason: "withdrawn" | "removed" | "unknown"): Promise<SavedPin | null> {
    const result = await mediaTransaction(database, ["pins", "editions", "leases"], "readwrite", async transaction => {
      const pins = transaction.objectStore("pins");
      const current = await idbValue<SavedPin | undefined>(pins.get(pinKey(pin)));
      if (current?.intent_id !== pin.intent_id) return { ids: [], next: null };
      const editions = transaction.objectStore("editions");
      const [manifestIds, manifests] = await Promise.all([
        idbValue(editions.getAllKeys()), idbValue<PinManifest[]>(editions.getAll()),
      ]);
      const affected = new Set(manifests.flatMap((manifest, i) =>
        manifest.ref === pin.ref && manifest.selection === pin.selection &&
        (reason === "withdrawn" || manifest.scope === pin.scope) ? [String(manifestIds[i])] : []));
      const leases = transaction.objectStore("leases");
      const retired = (await idbValue<BrowserLease[]>(leases.getAll())).filter(lease => affected.has(lease.manifestId));
      for (const lease of retired) leases.delete(lease.id);
      if (reason !== "unknown") for (const id of affected) editions.delete(id);
      if (reason === "withdrawn") {
        pins.delete(pinKey(pin));
        return { ids: retired.map(lease => lease.id), next: null };
      }
      const next: SavedPin = reason === "unknown"
        ? { ...current, error: "unverified_access" }
        : { ...current, scope: null, edition: null, overlay: null, manifest_id: null, localId: null, state: "queued", error: null, pendingManifestId: null };
      pins.put(next, pinKey(pin));
      return { ids: retired.map(lease => lease.id), next };
    });
    changed(result.ids);
    if (reason !== "unknown") await collectMedia(database);
    return result.next;
  }

  async function check(database: IDBDatabase, pendingPass: boolean, immediate: boolean) {
    if (!pendingPass) {
      const admitted = await mediaTransaction(database, ["catalog"], "readwrite", async tx => {
        const store = tx.objectStore("catalog");
        const previous = await idbValue<number | undefined>(store.get("pin_check"));
        if (!immediate && previous !== undefined && Date.now() - previous < 15 * 60_000) return false;
        store.put(Date.now(), "pin_check");
        return true;
      });
      if (!admitted) return;
    }
    const pins = await mediaTransaction(database, ["pins"], "readonly", tx => idbValue<SavedPin[]>(tx.objectStore("pins").getAll()));
    const owned = pins.filter(pin => pin.lifetime === lifetime);
    const ownedKeys = new Set(owned.map(pin => JSON.stringify(pinKey(pin))));
    for (const key of pendingKeys) if (!ownedKeys.has(key)) pendingKeys.delete(key);
    const active = pendingPass ? owned.filter(pin => pendingKeys.has(JSON.stringify(pinKey(pin)))) : owned;
    for (const pin of active) pendingKeys.delete(JSON.stringify(pinKey(pin)));
    for (let index = 0; index < active.length; index += BATCH_SIZE) {
      const batch = active.slice(index, index + BATCH_SIZE);
      const entries = batch.map(pin => ({ ref: pin.ref, selection: pin.selection, known_edition: pin.edition,
        known_overlay: pin.overlay, installed_scope: pin.scope, repair: repairs.has(pin.intent_id) }));
      const result = await requestWithDeadline({ signal, timeoutMs: CHECK_TIMEOUT, request: attempt =>
        apiFetch<{ data: { entries: PinCheck[] } }>("/api/pins/check", { method: "POST", body: JSON.stringify({ entries }), signal: attempt }) });
      if (result.data.entries.length !== batch.length) throw new Error("incomplete download check");
      for (const [offset, answer] of result.data.entries.entries()) {
        let pin = batch[offset];
        repairs.delete(pin.intent_id);
        if (answer.ref !== pin.ref || answer.selection !== pin.selection) throw new Error("download check changed order");
        if (answer.status === "withdrawn") { await suspend(database, pin, "withdrawn"); continue; }
        if (pin.scope !== null && answer.installed_scope_allowed === null) {
          const suspended = await suspend(database, pin, "unknown");
          if (!suspended || answer.head === null) {
            if (suspended) pendingKeys.add(JSON.stringify(pinKey(pin)));
            continue;
          }
          pin = suspended;
        }
        if (pin.scope !== null && answer.installed_scope_allowed === false) {
          const replacement = await suspend(database, pin, "removed");
          if (!replacement) continue;
          pin = replacement;
        }
        if (pin.error === "unverified_access" && answer.installed_scope_allowed === true) {
          await changeRow(database, pin, { state: pin.state, error: null });
          pin = { ...pin, error: null };
        }
        if (answer.status === "pending") { pendingKeys.add(JSON.stringify(pinKey(pin))); continue; }
        if (answer.head === null || answer.head.manifest_id === pin.manifest_id && pin.state !== "queued" && pin.state !== "downloading") continue;
        try { await download(database, pin, answer.head); await collectMedia(database); }
        catch (error) {
          if (signal.aborted) throw error;
          await changeRow(database, pin, { state: "failed", error: pin.error === "unverified_access" ? pin.error : error instanceof DOMException && error.name === "QuotaExceededError" ? "storage" : "transfer" });
        }
      }
    }
    if (!pendingPass) await checkOtherScopes(database, pins);
    changed();
    if (pendingKeys.size > 0 && pendingRetry === undefined) {
      pendingRetry = setTimeout(() => { pendingRetry = undefined; schedule("pending"); }, retryMs);
      retryMs = Math.min(5 * 60_000, retryMs * 2);
    } else if (pendingKeys.size === 0) retryMs = 2_000;
  }

  async function checkOtherScopes(database: IDBDatabase, currentPins: readonly SavedPin[]) {
    const leases = await mediaTransaction(database, ["editions", "leases"], "readonly", async tx => {
      const editions = tx.objectStore("editions");
      const leases = await idbValue<BrowserLease[]>(tx.objectStore("leases").getAll());
      const byManifest = new Map<string, { edition: PinManifest; leases: string[] }>();
      for (const lease of leases) {
        const id = lease.manifestId;
        if (lease.lifetime !== lifetime) continue;
        const existing = byManifest.get(id);
        if (existing) { existing.leases.push(lease.id); continue; }
        const edition = await idbValue<PinManifest | undefined>(editions.get(id));
        if (edition && !currentPins.some(pin => pin.ref === edition.ref && pin.selection === edition.selection && pin.scope === edition.scope))
          byManifest.set(id, { edition, leases: [lease.id] });
      }
      return [...byManifest.values()];
    });
    for (let offset = 0; offset < leases.length; offset += BATCH_SIZE) {
      const batch = leases.slice(offset, offset + BATCH_SIZE);
      const entries = batch.map(({ edition }) => ({ ref: edition.ref, selection: edition.selection, known_edition: edition.edition,
        known_overlay: edition.overlay, installed_scope: edition.scope }));
      const { data } = await requestWithDeadline({ signal, timeoutMs: CHECK_TIMEOUT, request: attempt =>
        apiFetch<{ data: { entries: PinCheck[] } }>("/api/pins/check", { method: "POST", body: JSON.stringify({ entries }), signal: attempt }) });
      if (data.entries.length !== batch.length) throw new Error("incomplete leased scope check");
      const revoked = data.entries.flatMap((answer, i) => {
        const item = batch[i];
        if (answer.ref !== item.edition.ref || answer.selection !== item.edition.selection) throw new Error("leased scope check changed order");
        return answer.installed_scope_allowed === true && answer.status !== "withdrawn" ? [] : item.leases;
      });
      if (revoked.length === 0) continue;
      await mediaTransaction(database, ["leases"], "readwrite", async tx => {
        for (const id of revoked) tx.objectStore("leases").delete(id);
      });
      changed(revoked);
      await collectMedia(database);
    }
  }

  function schedule(reason: "foreground" | "pending" | "now" = "now") {
    if (signal.aborted || !available || !navigator.onLine || document.visibilityState !== "visible") return;
    if (reason === "now") force = true;
    if (running) {
      requested = true;
      if (reason !== "pending") pendingOnly = false;
      return;
    }
    running = true;
    pendingOnly = reason === "pending";
    const immediate = force;
    force = false;
    void navigator.locks.request(name, { signal }, () => open(db => check(db, reason === "pending", immediate))).catch(error => {
      if (!signal.aborted && !isApiError(error)) reportError(error);
    }).finally(() => {
      running = false;
      if (requested) {
        requested = false;
        schedule(force ? "now" : pendingOnly ? "pending" : "foreground");
      }
    });
  }
  const reconnect = () => schedule("now");
  const foreground = () => schedule("foreground");

  function workerCommand<T>(command: Record<string, unknown>): Promise<T> {
    const worker = navigator.serviceWorker.controller;
    if (worker === null) return Promise.reject(new Error("download router is not mounted"));
    return new Promise((resolve, reject) => {
      const reply = new MessageChannel();
      const timer = setTimeout(() => { reply.port1.close(); reject(new Error("download router did not answer")); }, 5000);
      reply.port1.onmessage = event => {
        clearTimeout(timer);
        reply.port1.close();
        if (event.data.ok) resolve(event.data.value);
        else reject(new Error("download router refused the request"));
      };
      worker.postMessage({ ...command, lifetime }, [reply.port2]);
    });
  }

  return {
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    get: () => snapshot,
    refresh: reconnect,
    start() {
      const storageReady = async () => {
        try { available = await navigator.storage.persisted() && !!navigator.serviceWorker.controller; }
        catch { available = false; }
        if (signal.aborted) return;
        await readRows();
        schedule();
      };
      navigator.serviceWorker.addEventListener("controllerchange", storageReady);
      void storageReady();
      window.addEventListener("online", reconnect);
      document.addEventListener("visibilitychange", foreground);
      const timer = setInterval(foreground, HOUR);
      return () => {
        lifetimeSignal.abort();
        channel.close();
        clearInterval(timer);
        clearTimeout(pendingRetry);
        navigator.serviceWorker.removeEventListener("controllerchange", storageReady);
        window.removeEventListener("online", reconnect);
        document.removeEventListener("visibilitychange", foreground);
      };
    },
    async mutate(op: "pin" | "unpin" | "retry_pin", key: PinKey, title: string, intent: string | null) {
      if (!available) throw new Error("Unsupported");
      await open(database => mediaTransaction(database, ["pins"], "readwrite", async transaction => {
        const pins = transaction.objectStore("pins");
        const before = await idbValue<SavedPin | undefined>(pins.get(pinKey(key)));
        if (op === "pin" && before === undefined) {
          pins.add({ ...key, lifetime, intent_id: crypto.randomUUID(), title, edition: null, overlay: null, scope: null,
            manifest_id: null, localId: null, state: "queued", error: null, pendingManifestId: null } satisfies SavedPin, pinKey(key));
        } else if (before !== undefined && before.intent_id === intent) {
          if (op === "unpin") pins.delete(pinKey(key));
          if (op === "retry_pin") pins.put({ ...before, state: "queued", error: null }, pinKey(key));
        }
      }));
      changed();
      if (op === "retry_pin" && intent !== null) repairs.add(intent);
      if (op === "unpin") void navigator.locks.request(name, { signal }, () => open(collectMedia)).catch(() => undefined);
      else schedule();
    },
    async lease(row: PinRow): Promise<EditionLease> {
      if (row.manifest_id === null || row.error === "unverified_access") throw new Error("edition is unavailable");
      await admitted();
      const id = crypto.randomUUID();
      const manifest = await workerCommand<PinManifest>({ op: "pin_lease", ref: row.ref, selection: row.selection, id });
      const path = pinRoute(id, manifest.edition);
      return { id, manifest, memberUrl: key => `${path}/members/${encodeURIComponent(key)}`,
        release() { void workerCommand({ op: "pin_release", id }).catch(() => undefined); } };
    },
  };
}

export type BrowserPinOwner = ReturnType<typeof browserPinOwner>;
