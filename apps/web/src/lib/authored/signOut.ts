"use client";
/** Elective signout freezes new local commands, drains its accepted prefix or
 * obtains explicit discard, then retires before purge. Cancel resumes deferred
 * preparation unchanged. A durable retirement marker owns interrupted cleanup. */
import { mediaDatabaseName } from "@/lib/offline/browserDatabase";
import { authoredBrowserDatabase } from "./workerProtocol";
import { AuthoredSetupError, controlAuthoredAccount as control, openAuthoredStore } from "./client";
import { browserAccountTransition, markBrowserRetiring, readBrowserAdmission, clearBrowserRetiring } from "./binding";
import { closeWritingRuntime, discardWritingRuntime, hasUncommittedWriting, isAuthoredStorageFailure } from "@/lib/notes/runtime";
const retirementEvent = "nexus:browser-account-retiring";
export type BrowserRetirementPending = "blocked_database";

export type BrowserRetirementNotice = { accountId: string; lifetime: string | null };
export function watchBrowserRetirement(retire: (notice: BrowserRetirementNotice) => void): () => void {
  const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(retirementEvent);
  const receive = ({ detail }: CustomEvent<BrowserRetirementNotice>) => retire(detail);
  if (channel !== null) channel.onmessage = ({ data }: MessageEvent<BrowserRetirementNotice>) => retire(data);
  window.addEventListener(retirementEvent, receive as EventListener);
  return () => { channel?.close(); window.removeEventListener(retirementEvent, receive as EventListener); };
}

function announceRetirement(notice: BrowserRetirementNotice) {
  if (typeof BroadcastChannel !== "undefined") {
    const channel = new BroadcastChannel(retirementEvent);
    channel.postMessage(notice);
    channel.close();
  }
  window.dispatchEvent(new CustomEvent(retirementEvent, { detail: notice }));
}

async function purgeBrowser(accountId: string, onBlocked: () => void): Promise<void> {
  if (typeof SharedWorker !== "undefined" && navigator.locks) {
    await control(accountId, "retire").catch(error => {
      if (!(error instanceof AuthoredSetupError)) throw error;
    });
  }
  await discardWritingRuntime(accountId);
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(authoredBrowserDatabase(accountId));
    request.onsuccess = () => resolve(); request.onerror = () => reject(request.error);
    // onblocked does not cancel deletion. Keep this request and the account
    // transition lock until success/error; releasing either queues a second delete.
    request.onblocked = onBlocked;
  });
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(mediaDatabaseName(accountId));
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = onBlocked;
  });
  await clearBrowserRetiring(accountId);
}
export async function finishBrowserRetirement(onPending: (phase: BrowserRetirementPending | null) => void): Promise<void> {
  const finish = async () => {
    const state = await readBrowserAdmission();
    if (state.kind !== "retiring") return;
    await purgeBrowser(state.accountId, () => onPending("blocked_database"));
    try { await fetch("/auth/signout", { method: "POST", credentials: "same-origin", redirect: "manual" }); }
    catch { /* The local fence owns offline completion. */ }
  };
  if (navigator.locks) await navigator.locks.request(browserAccountTransition, finish);
  else await finish();
}

export async function prepareAuthoredSignOut(accountId: string, confirm: (message: string | null) => boolean, lifetime?: string): Promise<boolean> {
  const browser = !("nexusAuthored" in window);
  if (browser && lifetime === undefined) {
    if (!confirm("sign out of nexus?")) return false;
    const response = await fetch("/auth/signout", { method: "POST", credentials: "same-origin", redirect: "manual" });
    if (!response.ok && response.type !== "opaqueredirect") throw new Error("couldn’t sign out online");
    announceRetirement({ accountId, lifetime: null });
    window.location.replace("/login");
    return true;
  }
  const prepare = async () => {
    const store = await openAuthoredStore(accountId).catch(error => {
      if (browser && (error instanceof AuthoredSetupError || isAuthoredStorageFailure(error))) return null;
      throw error;
    });
    let paused = false;
    let fenced = false;
    try {
      if (browser && store !== null) {
        paused = true;
        await control(accountId, "pause_commands", true);
      }
      let unfinished = true;
      if (store !== null) {
        const replica = await store.readReplica();
        let accepted = replica.command_seq === "0";
        if (!accepted) {
          try { await store.whenUploaded(replica, AbortSignal.timeout(3000)); accepted = true; }
          catch { accepted = false; }
        }
        const lanes = ["profile", "cursor", "activity", "playback"] as const;
        const pending = await Promise.all(lanes.flatMap(lane => (["pending", "blocked"] as const).map(status => store.deviceRows(lane, { status }))));
        const nativePending = !browser && await (await import("@/lib/native/client")).pendingNativeDeviceWork();
        unfinished = !accepted || hasUncommittedWriting() || nativePending || pending.some(rows => rows.length > 0);
      }
      if (!confirm(unfinished
        ? "some changes haven’t been confirmed as synced. signing out removes them from this device.\n\ndiscard these changes and sign out?"
        : browser ? "sign out on this device? this closes your notes in all nexus tabs. unfinished changes in those tabs will be discarded." : null)) return false;
      if (browser && lifetime !== undefined) {
        await markBrowserRetiring(accountId, lifetime);
        fenced = true;
        announceRetirement({ accountId, lifetime });
      } else if (unfinished) await discardWritingRuntime(accountId);
      else await closeWritingRuntime(accountId);
      return true;
    } finally {
      try { if (paused && !fenced) await control(accountId, "pause_commands", false).catch(reportError); }
      finally { await store?.close(); }
    }
  };
  if (browser && navigator.locks) return navigator.locks.request(browserAccountTransition, prepare);
  return prepare();
}
