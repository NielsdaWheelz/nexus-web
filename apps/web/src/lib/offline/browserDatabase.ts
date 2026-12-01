import type { PinKey, PinManifest, PinRow } from "./pins";

export const CHUNK_SIZE = 512 * 1024;

export interface SavedPin extends PinRow {
  readonly lifetime: string;
  readonly pendingManifestId: string | null;
  readonly localId: string | null;
}

export interface BrowserLease {
  readonly id: string;
  readonly clientId: string;
  readonly lifetime: string;
  readonly manifestId: string;
}

export const pinKey = (key: PinKey) => [key.ref, key.selection];
export const mediaDatabaseName = (accountId: string) => `nexus-device-media-${accountId}`;

export function openMediaDatabase(accountId: string): Promise<IDBDatabase> {
  const opening = indexedDB.open(mediaDatabaseName(accountId), 1);
  opening.onupgradeneeded = () => {
    const database = opening.result;
    database.createObjectStore("pins");
    database.createObjectStore("editions");
    database.createObjectStore("objects");
    database.createObjectStore("chunks");
    database.createObjectStore("leases");
    database.createObjectStore("staging");
    database.createObjectStore("catalog");
  };
  return idbValue(opening).then(database => {
    database.onversionchange = () => database.close();
    return database;
  });
}

export function idbValue<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function mediaTransaction<T>(
  database: IDBDatabase,
  stores: string[],
  mode: IDBTransactionMode,
  run: (transaction: IDBTransaction) => Promise<T>,
): Promise<T> {
  const transaction = database.transaction(stores, mode, mode === "readwrite" ? { durability: "strict" } : undefined);
  const complete = new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error("download transaction aborted"));
  });
  try {
    const [value] = await Promise.all([run(transaction), complete]);
    return value;
  } catch (error) {
    try { transaction.abort(); } catch { /* already closed */ }
    throw error;
  }
}

export async function collectMedia(database: IDBDatabase): Promise<void> {
  await mediaTransaction(database, ["pins", "editions", "objects", "chunks", "leases", "staging"], "readwrite", async transaction => {
    const [pins, leases, manifestIds] = await Promise.all([
      idbValue<SavedPin[]>(transaction.objectStore("pins").getAll()),
      idbValue<BrowserLease[]>(transaction.objectStore("leases").getAll()),
      idbValue(transaction.objectStore("editions").getAllKeys()),
    ]);
    const retained = new Set([...pins.map(pin => pin.localId), ...leases.map(lease => lease.manifestId)]);
    const digests = new Set<string>();
    const editions = transaction.objectStore("editions");
    for (const id of manifestIds) {
      if (!retained.has(String(id))) { editions.delete(id); continue; }
      const manifest = await idbValue<PinManifest>(editions.get(id));
      for (const member of manifest.components) if (member.digest !== null) digests.add(member.digest);
    }
    const pending = new Set(pins.map(pin => pin.pendingManifestId));
    const staging = transaction.objectStore("staging");
    const staged = await idbValue<string[]>(staging.getAll());
    const stagedKeys = await idbValue(staging.getAllKeys());
    for (const [offset, id] of staged.entries()) {
      const digest = stagedKeys[offset];
      if (pending.has(id)) digests.add(String(digest));
      else staging.delete(digest);
    }
    const objects = transaction.objectStore("objects");
    const chunks = transaction.objectStore("chunks");
    for (const key of await idbValue(objects.getAllKeys())) {
      if (!digests.has(String(key))) objects.delete(key);
    }
    for (const key of await idbValue(chunks.getAllKeys())) {
      if (Array.isArray(key) && !digests.has(String(key[0]))) chunks.delete(key);
    }
  });
}
