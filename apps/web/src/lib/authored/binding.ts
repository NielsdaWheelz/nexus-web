/** Confirmed browser identity and workspace metadata. This is account authority
 * for local access; expiring credentials only suspend remote work. */
import type { NativeBootstrap } from "@/lib/native/contracts";
import type { WorkspaceState } from "@/lib/workspace/model";
export type BrowserBinding = Pick<NativeBootstrap, "account" | "reader_profile" | "workspace">;
export const browserSettingsRefreshLock = "nexus-browser-settings-refresh";
export async function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("nexus-authored-binding", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("binding");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}
export async function readBrowserBinding(): Promise<BrowserBinding | null> {
  const db = await database();
  try { return await new Promise((resolve, reject) => {
    const request = db.transaction("binding", "readonly").objectStore("binding").get("current");
    request.onsuccess = () => resolve(request.result ?? null); request.onerror = () => reject(request.error);
  }); } finally { db.close(); }
}
export async function writeBrowserBinding(binding: BrowserBinding, expectedLifetime: string): Promise<void> {
  const db = await database();
  try { await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("binding", "readwrite", { durability: "strict" });
    const store = tx.objectStore("binding");
    const retiring = store.get("retiring");
    const signedOut = store.get("signed_out");
    const current = store.get("current");
    const lifetime = store.get("lifetime");
    lifetime.onsuccess = () => {
      const existing = current.result as BrowserBinding | undefined;
      if (retiring.result != null || signedOut.result === true || lifetime.result !== expectedLifetime || existing && existing.account.account_id !== binding.account.account_id) { tx.abort(); return; }
      if (!existing) store.put(binding, "current");
    };
    tx.oncomplete = () => resolve(); tx.onabort = () => reject(tx.error); tx.onerror = () => reject(tx.error);
  }); } finally { db.close(); }
}
export async function saveBrowserWorkspace(accountId: string, workspace: WorkspaceState) {
  const db = await database();
  try { await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("binding", "readwrite", { durability: "strict" });
    const store = tx.objectStore("binding");
    const current = store.get("current");
    const retiring = store.get("retiring");
    retiring.onsuccess = () => {
      const binding = current.result as BrowserBinding | undefined;
      if (retiring.result != null || binding?.account.account_id !== accountId) { tx.abort(); return; }
      store.put({ ...binding, workspace }, "current");
    };
    tx.oncomplete = () => resolve(); tx.onabort = () => reject(tx.error ?? new Error("browser account retired before workspace save")); tx.onerror = () => reject(tx.error);
  }); } finally { db.close(); }
}

/** update confirmed settings without overwriting a concurrently saved workspace. */
export async function saveBrowserSettings(
  settings: Pick<BrowserBinding, "account" | "reader_profile"> | { account: Pick<BrowserBinding["account"], "account_id" | "cards_new_per_day"> },
  expectedLifetime: string,
): Promise<void> {
  const db = await database();
  try { await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("binding", "readwrite", { durability: "strict" });
    const store = tx.objectStore("binding");
    const current = store.get("current");
    const retiring = store.get("retiring");
    const signedOut = store.get("signed_out");
    const lifetime = store.get("lifetime");
    lifetime.onsuccess = () => {
      // justify-type-assertion: binding.ts alone writes this account-scoped record.
      const binding = current.result as BrowserBinding | undefined;
      if (retiring.result != null || signedOut.result === true || lifetime.result !== expectedLifetime || binding?.account.account_id !== settings.account.account_id) { tx.abort(); return; }
      store.put({ ...binding, ...settings, account: { ...binding.account, ...settings.account } }, "current");
    };
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error("browser account changed before settings refresh"));
    tx.onerror = () => reject(tx.error);
  }); } finally { db.close(); }
}

/** Retirement and recovery claim the same binding before either may proceed.
 * This fence survives a cold worker whose SQL store cannot open. */
export async function setBrowserAccountMode(accountId: string, mode: "retiring" | "frozen" | "resume"): Promise<void> {
  const db = await database();
  try { await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("binding", "readwrite", { durability: "strict" });
    const store = tx.objectStore("binding");
    const current = store.get("current"), retiring = store.get("retiring"), frozen = store.get("image_recovery");
    let reason = "browser account changed";
    frozen.onsuccess = () => {
      if (current.result?.account.account_id !== accountId) { tx.abort(); return; }
      if (mode === "retiring" && frozen.result != null) {
        reason = "recovery is frozen. keep this profile until recovery finishes"; tx.abort(); return;
      }
      if (mode !== "retiring" && retiring.result != null) { reason = "sign out is already in progress"; tx.abort(); return; }
      if (mode === "retiring") store.put(accountId, "retiring");
      else if (mode === "frozen") store.put(accountId, "image_recovery");
      else store.delete("image_recovery");
    };
    tx.oncomplete = () => resolve(); tx.onabort = () => reject(tx.error ?? new Error(reason)); tx.onerror = () => reject(tx.error);
  }); } finally { db.close(); }
}
export async function browserImageRecoveryFrozen(accountId: string): Promise<boolean> {
  const db = await database();
  try { return await new Promise((resolve, reject) => {
    const request = db.transaction("binding", "readonly").objectStore("binding").get("image_recovery");
    request.onsuccess = () => resolve(request.result === accountId); request.onerror = () => reject(request.error);
  }); } finally { db.close(); }
}
export async function readBrowserRetiring(): Promise<string | null> {
  const db = await database();
  try { return await new Promise((resolve, reject) => {
    const request = db.transaction("binding", "readonly").objectStore("binding").get("retiring");
    request.onsuccess = () => resolve(request.result ?? null); request.onerror = () => reject(request.error);
  }); } finally { db.close(); }
}
export async function clearBrowserRetiring(): Promise<void> {
  const db = await database();
  try { await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("binding", "readwrite", { durability: "strict" });
    tx.objectStore("binding").delete("retiring"); tx.objectStore("binding").delete("current"); tx.objectStore("binding").delete("lifetime"); tx.objectStore("binding").delete("recent_targets"); tx.objectStore("binding").put(true, "signed_out");
    tx.oncomplete = () => resolve(); tx.onabort = () => reject(tx.error); tx.onerror = () => reject(tx.error);
  }); } finally { db.close(); }
}

/** A retired browser account requires a new explicit sign-in intent, even if
 * offline signout could not reach the server to clear its HTTP-only cookies. */
export async function browserSignedOut(): Promise<boolean> {
  const db = await database();
  try { return await new Promise((resolve, reject) => {
    const request = db.transaction("binding", "readonly").objectStore("binding").get("signed_out");
    request.onsuccess = () => resolve(request.result === true); request.onerror = () => reject(request.error);
  }); } finally { db.close(); }
}
export async function beginBrowserSignIn(): Promise<void> {
  await navigator.locks.request("nexus-authored-account-transition", async () => {
    // A prior signout must finish its HTTP-only cookie clearing before login.
    const db = await database();
    try { await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("binding", "readwrite", { durability: "strict" });
      tx.objectStore("binding").delete("signed_out");
      tx.oncomplete = () => resolve(); tx.onabort = () => reject(tx.error); tx.onerror = () => reject(tx.error);
    }); } finally { db.close(); }
  });
}

/** Read the binding and capture its lifetime in the same transaction. */
export async function readBrowserAdmission(): Promise<{ binding: BrowserBinding | null; lifetime: string }> {
  const db = await database();
  try { return await new Promise((resolve, reject) => {
    const tx = db.transaction("binding", "readwrite", { durability: "strict" });
    const store = tx.objectStore("binding");
    const current = store.get("current");
    const retiring = store.get("retiring");
    const signedOut = store.get("signed_out");
    const lifetime = store.get("lifetime");
    let result: { binding: BrowserBinding | null; lifetime: string };
    lifetime.onsuccess = () => {
      if (retiring.result != null || signedOut.result === true) { tx.abort(); return; }
      let binding = current.result as BrowserBinding | undefined;
      if (binding && binding.account.cards_new_per_day == null) {
        binding = { ...binding, account: { ...binding.account, cards_new_per_day: 10 } };
        store.put(binding, "current");
      }
      const token = lifetime.result ?? crypto.randomUUID();
      if (lifetime.result == null) store.put(token, "lifetime");
      result = { binding: binding ?? null, lifetime: token };
    };
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(tx.error ?? new Error("browser admission failed"));
    tx.onerror = () => reject(tx.error);
  }); } finally { db.close(); }
}
