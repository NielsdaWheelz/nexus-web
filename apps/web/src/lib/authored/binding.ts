/** The browser's local account fence. All decisions use one committed view of these records. */
import type { NativeBootstrap } from "@/lib/native/contracts";
import type { WorkspaceState } from "@/lib/workspace/model";

import { authoredBrowserDatabase } from "./workerProtocol";

export type BrowserBinding = Pick<NativeBootstrap, "account" | "reader_profile" | "workspace">;
export type BrowserAdmission =
  | { kind: "retiring"; accountId: string; lifetime: string | null }
  | { kind: "signed_out"; fence: string | null }
  | { kind: "needs_entry" }
  | { kind: "bound"; binding: BrowserBinding; lifetime: string };

export const browserSettingsRefreshLock = "nexus-browser-settings-refresh";
export const browserAccountTransition = "nexus-authored-account-transition";

export async function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("nexus-authored-binding", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("binding");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

async function admissionTransaction<T>(
  mode: IDBTransactionMode,
  decide: (state: BrowserAdmission, store: IDBObjectStore, frozen: unknown) => T,
): Promise<T> {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction("binding", mode, { durability: "strict" });
      const store = tx.objectStore("binding");
      const retiring = store.get("retiring");
      const signedOut = store.get("signed_out");
      const current = store.get("current");
      const lifetime = store.get("lifetime");
      const recovery = store.get("image_recovery");
      let result: T;
      recovery.onsuccess = () => {
        // justify-type-assertion: the transaction owner writes these durable records.
        const binding = current.result as BrowserBinding | undefined;
        const token = lifetime.result as string | undefined;
        const state: BrowserAdmission = retiring.result != null ? { kind: "retiring", accountId: retiring.result, lifetime: token ?? null }
          : signedOut.result === true ? { kind: "signed_out", fence: token ?? null }
          : binding && token ? { kind: "bound", binding, lifetime: token }
          : { kind: "needs_entry" };
        try { result = decide(state, store, recovery.result); }
        catch (error) { reject(error); tx.abort(); }
      };
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error);
      tx.onerror = () => reject(tx.error);
    });
  } finally { db.close(); }
}

export function readBrowserAdmission(): Promise<BrowserAdmission> {
  return admissionTransaction("readonly", state => state);
}

/** Recovery and retirement share the durable binding fence even if SQL cannot open. */
export function setBrowserAccountMode(accountId: string, mode: "frozen" | "resume"): Promise<void> {
  return admissionTransaction("readwrite", (state, store) => {
    if (state.kind !== "bound" || state.binding.account.account_id !== accountId)
      throw new Error("browser account changed before image recovery");
    if (mode === "frozen") store.put(accountId, "image_recovery");
    else store.delete("image_recovery");
  });
}
export function browserImageRecoveryFrozen(accountId: string): Promise<boolean> {
  return admissionTransaction("readonly", (_state, _store, frozen) => frozen === accountId);
}

export function writeBrowserBinding(binding: BrowserBinding, signInFence: { fence: string | null } | null): Promise<string> {
  return admissionTransaction("readwrite", (state, store) => {
    if (state.kind === "bound" && state.binding.account.account_id === binding.account.account_id) return state.lifetime;
    if (state.kind !== "needs_entry" && !(state.kind === "signed_out" && signInFence?.fence === state.fence))
      throw new Error("browser account changed before workspace entry");
    const lifetime = crypto.randomUUID();
    store.put(binding, "current");
    store.put(lifetime, "lifetime");
    store.delete("signed_out");
    return lifetime;
  });
}

export function saveBrowserWorkspace(accountId: string, lifetime: string, workspace: WorkspaceState): Promise<void> {
  return admissionTransaction("readwrite", (state, store) => {
    if (state.kind !== "bound" || state.lifetime !== lifetime || state.binding.account.account_id !== accountId)
      throw new Error("browser account changed before workspace save");
    store.put({ ...state.binding, workspace }, "current");
  });
}

type BrowserSettings = Pick<BrowserBinding, "account" | "reader_profile"> |
  { account: Pick<BrowserBinding["account"], "account_id" | "cards_new_per_day"> };

export function saveBrowserSettings(settings: BrowserSettings, lifetime: string): Promise<void> {
  return admissionTransaction("readwrite", (state, store) => {
    if (state.kind !== "bound" || state.lifetime !== lifetime || state.binding.account.account_id !== settings.account.account_id)
      throw new Error("browser account changed before settings refresh");
    store.put({ ...state.binding, ...settings, account: { ...state.binding.account, ...settings.account } }, "current");
  });
}

export function markBrowserRetiring(accountId: string, lifetime: string): Promise<void> {
  return admissionTransaction("readwrite", (state, store, frozen) => {
    if (frozen === accountId) throw new Error("recovery is frozen. keep this profile until recovery finishes");
    if (state.kind === "retiring" && state.accountId === accountId && state.lifetime === lifetime) return;
    if (state.kind === "needs_entry") store.put(lifetime, "lifetime");
    else if (state.kind !== "bound" || state.lifetime !== lifetime || state.binding.account.account_id !== accountId)
      throw new Error("browser account changed before sign out");
    store.put(accountId, "retiring");
  });
}

export function clearBrowserRetiring(accountId: string): Promise<void> {
  return admissionTransaction("readwrite", (state, store) => {
    if (state.kind !== "needs_entry" && (state.kind !== "retiring" || state.accountId !== accountId))
      throw new Error("local sign out lost its account fence");
    store.delete("retiring");
    store.delete("image_recovery");
    store.delete("current");
    store.put(crypto.randomUUID(), "lifetime");
    store.delete("recent_targets");
    store.put(true, "signed_out");
  });
}

const retirementEvent = "nexus:browser-account-retiring";

export type BrowserRetirementNotice = { accountId: string; lifetime: string | null };
export function watchBrowserRetirement(retire: (notice: BrowserRetirementNotice) => void): () => void {
  const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(retirementEvent);
  const receive = ({ detail }: CustomEvent<BrowserRetirementNotice>) => retire(detail);
  if (channel !== null) channel.onmessage = ({ data }: MessageEvent<BrowserRetirementNotice>) => retire(data);
  window.addEventListener(retirementEvent, receive as EventListener);
  return () => { channel?.close(); window.removeEventListener(retirementEvent, receive as EventListener); };
}

export function announceRetirement(notice: BrowserRetirementNotice) {
  if (typeof BroadcastChannel !== "undefined") {
    const channel = new BroadcastChannel(retirementEvent);
    channel.postMessage(notice);
    channel.close();
  }
  window.dispatchEvent(new CustomEvent(retirementEvent, { detail: notice }));
}

/** Only a successful negative inventory can bypass SQLite before first read.
 * A database that exists still has to report whether it published a replica. */
export async function browserReplicaAbsent(accountId: string): Promise<boolean> {
  try {
    const databases = await indexedDB.databases();
    return databases.every(db => typeof db.name === "string" && db.name !== authoredBrowserDatabase(accountId));
  } catch { return false; }
}
