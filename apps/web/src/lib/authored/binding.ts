/** The browser's local account fence. All decisions use one committed view of these records. */
import type { NativeBootstrap } from "@/lib/native/contracts";
import type { WorkspaceState } from "@/lib/workspace/model";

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
  decide: (state: BrowserAdmission, store: IDBObjectStore) => T,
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
      let result: T;
      lifetime.onsuccess = () => {
        // justify-type-assertion: the transaction owner writes these durable records.
        const binding = current.result as BrowserBinding | undefined;
        const token = lifetime.result as string | undefined;
        const state: BrowserAdmission = retiring.result != null ? { kind: "retiring", accountId: retiring.result, lifetime: token ?? null }
          : signedOut.result === true ? { kind: "signed_out", fence: token ?? null }
          : binding && token ? { kind: "bound", binding, lifetime: token }
          : { kind: "needs_entry" };
        try { result = decide(state, store); }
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
  return admissionTransaction("readwrite", (state, store) => {
    if (state.kind === "retiring" && state.accountId === accountId && state.lifetime === lifetime) return;
    if (state.kind !== "bound" || state.lifetime !== lifetime || state.binding.account.account_id !== accountId)
      throw new Error("browser account changed before sign out");
    store.put(accountId, "retiring");
  });
}

export function clearBrowserRetiring(accountId: string): Promise<void> {
  return admissionTransaction("readwrite", (state, store) => {
    if (state.kind !== "retiring" || state.accountId !== accountId)
      throw new Error("local sign out lost its account fence");
    store.delete("retiring");
    store.delete("current");
    store.put(crypto.randomUUID(), "lifetime");
    store.delete("recent_targets");
    store.put(true, "signed_out");
  });
}
