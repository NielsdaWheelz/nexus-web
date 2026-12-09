"use client";
/** Elective signout freezes new local commands, drains its accepted prefix or
 * obtains explicit discard, then retires before purge. Cancel resumes deferred
 * preparation unchanged. A durable retirement marker owns interrupted cleanup. */
import { mediaDatabaseName } from "@/lib/offline/browserDatabase";
import { FORMAT_REVISION } from "@nexus/authored/types";
import { ApiError } from "@/lib/api/client";
import { WIRE_REVISION } from "@/lib/api/wire.gen";
import { observeWorkerUpdate } from "@/lib/native/admission";
import { openAuthoredStore, retireAuthoredAccount } from "./client";
import { setBrowserAccountMode, readBrowserRetiring, clearBrowserRetiring } from "./binding";
import { closeWritingRuntime, discardWritingRuntime, hasUncommittedWriting } from "@/lib/notes/runtime";
async function control(accountId: string, op: "pause_commands" | "retire", paused = false): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const worker = new SharedWorker("/_nexus/authored/worker.js", { type: "module", name: `nexus-authored-${accountId}-format-${FORMAT_REVISION}` });
    const close = () => { clearTimeout(timer); worker.port.postMessage({ id: 3, op: "close" }); worker.port.close(); };
    const timer = setTimeout(() => { close(); reject(new Error("couldn’t close local writing owners. close other nexus tabs and retry sign out.")); }, 30_000);
    worker.port.onmessage = ({ data }) => {
      if (data.kind === "retired" || data.id === 1 && data.ok) {
        if ((data.kind === "retired" ? data.wire_revision : data.result.wire_revision) !== WIRE_REVISION) { close(); observeWorkerUpdate(); reject(new ApiError(426, "E_WIRE_MISMATCH", "close all nexus tabs to update local writing")); return; }
        if (data.kind === "retired") { retireAuthoredAccount(accountId); close(); resolve(); }
        else worker.port.postMessage({ id: 2, op, paused, account_id: accountId, format_revision: FORMAT_REVISION, wire_revision: WIRE_REVISION });
      }
      else if (data.id === 2 && data.ok) { close(); resolve(); }
      else if (data.ok === false) { close(); if (data.status === 426) { observeWorkerUpdate(); reject(new ApiError(426, "E_WIRE_MISMATCH", data.error)); } else reject(new Error(data.error)); }
    };
    worker.port.start(); worker.port.postMessage(op === "retire" ? { id: 2, op, account_id: accountId, format_revision: FORMAT_REVISION, wire_revision: WIRE_REVISION } : { id: 1, op: "hello", account_id: accountId, format_revision: FORMAT_REVISION, wire_revision: WIRE_REVISION });
  });
}
export type BrowserRetirementPending = "another_tab" | "blocked_database";
async function purgeBrowser(accountId: string, alreadyRetired: boolean, onBlocked: () => void): Promise<void> {
  // A live retired receipt follows database close. Reopening that dying worker
  // cannot add a fence; only interrupted startup needs a fresh retirement.
  if (!alreadyRetired) await control(accountId, "retire");
  await discardWritingRuntime(accountId);
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(`nexus-authored-${accountId}`);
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
  await clearBrowserRetiring();
}
export async function finishBrowserRetirement(alreadyRetired: boolean, onPending: (phase: BrowserRetirementPending | null) => void): Promise<boolean> {
  const finish = async () => {
    onPending(null);
    // Recheck after admission: another tab may already have finished removal.
    const account = await readBrowserRetiring();
    if (account === null) return false;
    await purgeBrowser(account, alreadyRetired, () => onPending("blocked_database"));
    // The shell retirement owner outlives the account menu that requested exit.
    try { await fetch("/auth/signout", { method: "POST", credentials: "same-origin", redirect: "manual" }); }
    catch { /* Offline removal is enforced by the durable signed-out marker. */ }
    return true;
  };
  return navigator.locks.request("nexus-authored-account-transition", { ifAvailable: true }, lock => {
    if (lock !== null) return finish();
    onPending("another_tab");
    return navigator.locks.request("nexus-authored-account-transition", finish);
  });
}
export async function prepareAuthoredSignOut(accountId: string, confirm: (message: string | null) => boolean): Promise<boolean> {
  const store = await openAuthoredStore(accountId);
  const browser = !("nexusAuthored" in window);
  let retiring = false;
  let paused = false;
  try {
    if (await store.imageRecoveryFrozen()) throw new Error("recovery is frozen. keep this profile until recovery finishes");
    if (browser) { await control(accountId, "pause_commands", true); paused = true; }
    const replica = await store.readReplica();
    let accepted = replica.command_seq === "0";
    if (!accepted) {
      try { await store.whenUploaded(replica.command_seq, AbortSignal.timeout(3000)); accepted = true; }
      catch { accepted = false; }
    }
    const lanes = ["profile", "cursor", "activity", "playback"] as const;
    const pending = await Promise.all(lanes.flatMap(lane => (["pending", "blocked"] as const).map(status => store.deviceRows(lane, {status}))));
    const nativePending = !browser && await (await import("@/lib/native/client")).pendingNativeDeviceWork();
    const imageDebt = await store.imageDebt();
    const unfinished = imageDebt.owed || imageDebt.refused || !accepted || hasUncommittedWriting() || nativePending || pending.some(rows => rows.length > 0);
    const message = browser || unfinished
      ? unfinished
        ? "some changes haven’t been confirmed as synced. signing out removes them from this device and closes your notes in all nexus tabs.\n\ndiscard these changes and sign out?"
        : "sign out on this device? this closes your notes in all nexus tabs. unfinished changes in those tabs will be discarded."
      : null;
    if (!confirm(message)) return false;
    if (browser) {
      await setBrowserAccountMode(accountId, "retiring"); retiring = true;
      await control(accountId, "retire");
    } else if (unfinished) await discardWritingRuntime(accountId);
    else await closeWritingRuntime(accountId);
    return true;
  } finally {
    try { if (paused && !retiring) await control(accountId, "pause_commands", false); }
    finally { await store.close(); }
  }
}


/** Setup can fail before any store handle exists. Explicit discard still retires
 * all owners and removes its account database; a corrupt store need not open. */
export async function discardFailedAuthoredSetup(accountId: string): Promise<void> {
  if (!window.confirm("sign out on this device? this removes its local notes and any changes that haven’t synced, in every nexus tab.")) return;
  if ("nexusApp" in window) {
    const { sessionSignOut } = await import("@/lib/native/client");
    await discardWritingRuntime(accountId);
    await sessionSignOut(true);
  } else {
    await setBrowserAccountMode(accountId, "retiring");
    await control(accountId, "retire");
  }
}
