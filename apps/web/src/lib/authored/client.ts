"use client";
/** One signed document shares one cached port per account; replacement waits for
 * its previous owner to close. The worker owns SQL and replication. withCommand
 * holds the account WebLock through preparation, uncertain commit and exact retry;
 * the worker independently fences its clientId and ephemeral lease. Closing a tab
 * never retires the account or discards committed pending changes. */
import {browserImageExport} from "./browserImageExport";
import {forgetNoteImages} from "./noteImageCapture";
import { observeWorkerUpdate, observeRemoteFailure } from "@/lib/native/admission";
import { ApiError } from "@/lib/api/client";
import { WIRE_REVISION } from "@/lib/api/wire.gen";
import { readBrowserAdmission } from "./binding";
import { LOCAL_WORKER_REVISION } from "./workerProtocol";
import { openNativeAuthoredStore } from "./native";
import { uploadStall } from "./status";
import { schedulePassiveOutlineReads, scheduleReplication } from "./schedule";
import type { SyncStep } from "./sync";
import { FORMAT_REVISION, type AuthoredStore, type SyncFailure, type SyncStatus, type SyncListener } from "@nexus/authored/types";
import { invalidatesQuery } from "@nexus/authored/queries";
import { ready } from "@nexus/authored/rules";

/** Existing host admission refusals are recoverable setup conditions. */
export class AuthoredSetupError extends Error {
  constructor(readonly reason: "SharedWorker" | "WriterUnavailable" | "Unbound" | "PendingUpgrade") { super("authored setup unavailable"); }
}
export class AuthoredWorkerStoppedError extends Error {
  readonly code = "E_AUTHORED_WORKER_STOPPED";
}
const retiredAccounts = new Set<string>();
export function retireAuthoredAccount(accountId: string): void {
  retiredAccounts.add(accountId); accounts.delete(accountId); forgetNoteImages(accountId);
  window.dispatchEvent(new Event("nexus:authored-retired"));
}
const protocol = { local_revision: LOCAL_WORKER_REVISION, wire_revision: WIRE_REVISION, format_revision: FORMAT_REVISION };
function matchesProtocol(value: Record<string, unknown> | null | undefined) {
  return value?.local_revision === LOCAL_WORKER_REVISION && value.wire_revision === WIRE_REVISION && value.format_revision === FORMAT_REVISION;
}
function mismatch() {
  return new ApiError(426, "E_WIRE_MISMATCH", "close all nexus tabs to update local writing");
}
function accountWorker(accountId: string) {
  if (typeof SharedWorker === "undefined") throw new AuthoredSetupError("SharedWorker");
  try {
    return new SharedWorker("/_nexus/authored/worker.js", { type: "module", name: `nexus-authored-${accountId}-format-${FORMAT_REVISION}` });
  } catch (error) {
    if (error instanceof DOMException && (error.name === "SecurityError" || error.name === "NotSupportedError")) throw new AuthoredSetupError("WriterUnavailable");
    throw error;
  }
}
/** Check a non-mutating handshake before retiring an old worker. Retirement itself must
 * remain possible when corruption prevents its database from opening. */
export async function controlAuthoredAccount(accountId: string, op: "pause_commands" | "retire", paused = false): Promise<void> {
  const worker = accountWorker(accountId);
  const port = worker.port;
  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("couldn’t close local writing owners. close other nexus tabs and retry sign out.")), 30_000);
      const finish = (error?: Error) => { clearTimeout(timeout); if (error) reject(error); else resolve(); };
      worker.onerror = () => finish(new AuthoredSetupError("WriterUnavailable"));
      port.onmessage = ({ data }) => {
        if (data.kind === "retired") {
          if (data.local_revision !== LOCAL_WORKER_REVISION || data.wire_revision !== WIRE_REVISION) { finish(mismatch()); return; }
          retireAuthoredAccount(accountId); finish(); return;
        }
        if (data.id === 1 && (!data.ok || !matchesProtocol(data.result))) { finish(mismatch()); return; }
        if (data.ok === false) { finish(data.status === 426 ? mismatch() : new Error(data.error)); return; }
        if (data.id === 1) worker.onerror = () => finish(new Error("lost contact with local writing owners"));
        if (data.id === 1 && op === "pause_commands") port.postMessage({id: 2, op: "hello", account_id: accountId, ...protocol});
        else if (data.id === 1 || data.id === 2 && matchesProtocol(data.result)) port.postMessage({id: 3, op, paused, account_id: accountId, ...protocol});
        else if (data.id === 2 || data.id === 3 && data.result?.local_revision !== LOCAL_WORKER_REVISION) finish(mismatch());
        else if (data.id === 3) finish();
      };
      port.start(); port.postMessage({id: 1, op: "protocol"});
    });
  } catch (error) { if (error instanceof ApiError && error.status === 426) observeWorkerUpdate(); throw error; }
  finally { port.postMessage({id: 4, op: "close"}); port.close(); }
}
const accounts = new Map<string, { promise: Promise<AuthoredStore>; startReplication(): void; users: number; closing: Promise<void> | null }>();
/** First useful content releases bulk replication only for the currently opened store. */
export function startBrowserReplication(accountId: string): void { accounts.get(accountId)?.startReplication(); }
const stoppedAccounts = new Set<string>();
/** Whether the account's store in this document has stopped: nothing it holds can commit until
 * nexus restarts. Read it beside the `sync_status` change that announces the stop. */
export const authoredStoreStopped = (accountId: string) => stoppedAccounts.has(accountId);
export async function openAuthoredStore(accountId: string): Promise<AuthoredStore> {
  if (retiredAccounts.has(accountId)) throw new AuthoredSetupError("Unbound");
  let owner = accounts.get(accountId);
  if (owner?.closing) { await owner.closing; return openAuthoredStore(accountId); }
  if (!owner) {
    let startReplication = () => {};
    const usable = new Promise<void>(resolve => { startReplication = resolve; });
    const opening = openStore(accountId, usable);
    const rule = ready().catch(cause => {
      throw Object.assign(new Error("couldn’t load the reader text rule", {cause}), {code: "E_AUTHORED_LOCAL"});
    });
    const promise = Promise.all([opening, rule]).then(([store]) => {
      store.sync_status(observeSyncUpdate);
      return store;
    }, error => {
      void opening.then(store => store.close()).catch(() => undefined);
      throw error;
    });
    owner = { startReplication, promise, users: 0, closing: null };
    accounts.set(accountId, owner);
    const current = owner;
    void owner.promise.catch(() => { if (accounts.get(accountId) === current) accounts.delete(accountId); });
  }
  owner.users++;
  let store: AuthoredStore;
  try { store = await owner.promise; }
  catch (error) {
    owner.users--;
    if (error instanceof Error && "code" in error && error.code === "E_AUTHORED_UPGRADE_PENDING") throw new AuthoredSetupError("PendingUpgrade");
    throw error;
  }
  if (accounts.get(accountId) !== owner) {
    if (--owner.users === 0) await store.close();
    throw new AuthoredSetupError("Unbound");
  }
  const current = owner;
  let released = false;
  return { ...store, close: async () => {
    if (released) return;
    released = true; current.users--;
    if (current.users === 0 && accounts.get(accountId) === current) {
      current.closing = store.close();
      try { await current.closing; } finally { if (accounts.get(accountId) === current) accounts.delete(accountId); }
    }
  } };
}
/** A 426 the sync transport met is this document's update state too. It never reloads:
 * a reload cannot replace a shared worker another tab holds. */
function observeSyncUpdate(status: SyncStatus) { if (status === "update_required") observeWorkerUpdate(); else if (status === "sign_in_required") observeRemoteFailure(401); }
async function openStore(accountId: string, usable: Promise<void>): Promise<AuthoredStore> {
  if ("nexusAuthored" in window) return openNativeAuthoredStore(accountId);
  const admission = await readBrowserAdmission().catch(cause => {
    throw Object.assign(new Error("couldn’t read the local account binding", {cause}), {code: "E_AUTHORED_LOCAL"});
  });
  if (admission.kind !== "bound" || admission.binding.account.account_id !== accountId || retiredAccounts.has(accountId)) throw new AuthoredSetupError("Unbound");
  stoppedAccounts.delete(accountId);
  if (!navigator.locks?.request || !navigator.locks.query) throw new AuthoredSetupError("WriterUnavailable");
  const worker = accountWorker(accountId);
  const port = worker.port;
  let sequence = 0;
  let closed = false;
  let terminalFailure: Error | null = null;
  let unresponsive = 0;
  let commandLease: string | null = null;
  let detail: string | null = null;
  let status: SyncStatus = "preparing";
  let failure: SyncFailure = null;
  let replication: ReturnType<typeof scheduleReplication> | null = null;
  const readPassiveOutline = schedulePassiveOutlineReads();
  const waiting = new Map<number, { resolve(value: unknown): void; reject(error: Error): void }>();
  const queries = new Set<(corpusChanged: boolean, resourceRefs: readonly string[] | null, ownsCommit: boolean) => void>();
  let protectedStorage = false;
  let pendingChanges = false;
  const notifyStatus = () => { for (const listener of statuses) listener(status, detail, failure, {protected: protectedStorage, pending: pendingChanges}); };
  const evidence = new Set<() => void>();
  const uploadWaiters = new Set<(error?: Error) => void>();
  const statuses = new Set<SyncListener>();
  function failPort(message: string) {
    terminalFailure = new AuthoredWorkerStoppedError(message);
    stoppedAccounts.add(accountId);
    detail = terminalFailure.message; status = "local_error";
    notifyStatus();
    for (const pending of waiting.values()) pending.reject(terminalFailure);
    waiting.clear();
    if (!closed) for (const stop of uploadWaiters) stop(terminalFailure);
  }
  function call<T>(op: string, input: Record<string, unknown> = {}): Promise<T> {
    if (closed) return Promise.reject(new Error("authored store closed"));
    if (terminalFailure !== null) return Promise.reject(terminalFailure);
    const id = ++sequence;
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        waiting.delete(id);
        // A read can spend its whole deadline waiting on the origin. Its timeout
        // says nothing about the SQL owner that still accepts local text edits.
        if (op === "read_image") {
          port.postMessage({id:++sequence,op:"cancel_image_read",token:input.token});
          resolve(null as T); return;
        }
        unresponsive++;
        if (unresponsive >= 2) failPort("the local notes store isn’t responding. keep this page open and copy unfinished writing before restarting nexus.");
        reject(terminalFailure ?? Object.assign(new Error("local notes did not acknowledge completion. keep this page open and retry saving."), {code: "E_AUTHORED_LOCAL"}));
      }, op === "sync_step" ? 300_000 : op === "read_image" ? 40_000 : 30_000);
      waiting.set(id, { resolve: value => { clearTimeout(timer); unresponsive = 0; resolve(value as T); }, reject: error => { clearTimeout(timer); reject(error); } });
      port.postMessage({ id, op, ...input });
    });
  }
  let retentionCheck = 0;
  async function refreshRetention(request = false): Promise<void> {
    const check = ++retentionCheck;
    let granted = false;
    try {
      granted = await navigator.storage?.persisted?.() === true;
      if (!granted && request) {
        granted = await navigator.storage?.persist?.() === true;
        // A browser prompt can refocus the tab before its decision. Read the final grant.
        if (granted && !closed && check !== retentionCheck) return refreshRetention();
      }
    } catch { /* The SQL transaction still owns its own success or failure. */ }
    if (!closed && check === retentionCheck && protectedStorage !== granted) {
      protectedStorage = granted;
      notifyStatus();
    }
  }
  const resumed = () => { if (!document.hidden) void refreshRetention(); };
  port.onmessage = ({ data }) => {
    if (data.kind === "changed") {
      if (terminalFailure !== null) return;
      pendingChanges = data.pending; status = data.status; detail = data.detail ?? null; failure = data.failure;
      notifyStatus();
      for (const query of queries) query(data.corpus_changed, data.resource_refs, data.owns_commit);
    } else if (data.kind === "evidence_changed") {
      if (terminalFailure === null) for (const listener of evidence) listener();
    } else if (data.kind === "retired") {
      window.removeEventListener("pagehide", close);
      window.removeEventListener("pageshow", resumed);
      window.removeEventListener("focus", resumed);
      document.removeEventListener("visibilitychange", resumed);
      replication?.close();
      for (const cancel of uploadWaiters) cancel(); uploadWaiters.clear();
      queries.clear(); statuses.clear(); evidence.clear();
      retireAuthoredAccount(accountId);
      closed = true;
      for (const pending of waiting.values()) pending.reject(new Error("authored account retired"));
      waiting.clear(); port.close();
    } else {
      const pending = waiting.get(data.id);
      waiting.delete(data.id);
      if (data.ok) pending?.resolve(data.result);
      else pending?.reject(typeof data.status === "number" ? new ApiError(data.status, data.code, data.error) : Object.assign(new Error(data.error), {code: data.code}));
    }
  };
  worker.onerror = () => failPort("the local notes store stopped. keep this page open and copy unfinished writing before restarting nexus.");
  port.start();
  let hello: { local_revision: number; provisioned: boolean; pending: boolean; wire_revision: number; format_revision: number; status: SyncStatus; detail: string | null; failure: SyncFailure };
  try {
    hello = await call<typeof hello>("hello", { account_id: accountId, ...protocol });
    if (!matchesProtocol(hello)) throw mismatch();
  } catch (error) {
    port.postMessage({ id: ++sequence, op: "close" }); port.close();
    if (error instanceof ApiError && error.status === 426) observeWorkerUpdate();
    throw error;
  }
  pendingChanges = hello.pending;
  window.addEventListener("pageshow", resumed);
  window.addEventListener("focus", resumed);
  document.addEventListener("visibilitychange", resumed);
  void refreshRetention(true);
  status = hello.status; detail = hello.detail; failure = hello.failure;
  const start = () => {
    if (closed || terminalFailure !== null) return;
    replication = scheduleReplication(refresh => call<SyncStep>("sync_step", { refresh, online: navigator.onLine }), () => failPort("the local notes store stopped responding. keep this page open and copy unfinished writing before restarting nexus."));
  };
  if (hello.provisioned || hello.pending) start();
  else void usable.then(start);
  function close(event?: PageTransitionEvent) {
    if (closed || event?.persisted) return;
    window.removeEventListener("pagehide", close);
    window.removeEventListener("pageshow", resumed);
    window.removeEventListener("focus", resumed);
    document.removeEventListener("visibilitychange", resumed);
    replication?.close();
    port.postMessage({id: ++sequence, op: "close"});
    port.close();
    closed = true;
    // A departing document discards its waiters. Rejecting them wakes its mounted panes.
    if (event) return;
    for (const pending of waiting.values()) pending.reject(new Error("authored store closed"));
    waiting.clear();
    for (const cancel of uploadWaiters) cancel();
    uploadWaiters.clear(); queries.clear(); statuses.clear(); evidence.clear();
  }
  window.addEventListener("pagehide", close);
  return {
    wake: () => { replication?.wake(); },
    withCommand: work => navigator.locks.request(`nexus-authored-command-${accountId}`, async () => {
      if (closed) throw new Error("authored store closed");
      const locks = await navigator.locks.query();
      const holder = locks.held?.find(lock => lock.name === `nexus-authored-command-${accountId}`)?.clientId;
      if (!holder) throw new Error("this browser does not expose shared command ownership");
      commandLease = await call<string>("command_begin", { holder });
      try { return await work(); }
      finally { const lease = commandLease; commandLease = null; await call("command_end", { lease }); }
    }),
    whenUploaded: (key, signal) => new Promise<void>((resolve, reject) => {
      let done = false;
      const finish = (error: unknown | null) => { if (done) return; done = true; queries.delete(check); signal.removeEventListener("abort", aborted); uploadWaiters.delete(stop); if (error !== null) reject(error); else resolve(); };
      const stop = (error: unknown = signal.reason ?? new DOMException("authored store closed", "AbortError")) => finish(error);
      const aborted = () => stop();
      const check = () => { void call<boolean>("uploaded", { account_id: key.account_id, replica_id: key.replica_id, command_seq: key.command_seq }).then(uploaded => {
        if (uploaded) { finish(null); return; }
        const stall = uploadStall({ status, detail, failure }, Date.now(), protectedStorage);
        if (stall !== null) finish(stall);
      }, finish); };
      if (signal.aborted) { aborted(); return; }
      queries.add(check); uploadWaiters.add(stop); signal.addEventListener("abort", aborted, { once: true }); check();
    }),
    readImage: async (id,width,height,sha256,signal) => {
      signal.throwIfAborted();
      const token = crypto.randomUUID(), cancel = () => {if (!closed) port.postMessage({id:++sequence,op:"cancel_image_read",token});};
      signal.addEventListener("abort",cancel,{once:true});
      try {
        const image = await call<import("@nexus/authored/types").CapturedImage|null>("read_image",{image_id:id,width,height,sha256,token});
        signal.throwIfAborted();
        if (closed) throw new Error("authored account retired");
        return image ? new Blob([image.bytes],{type:image.mime}) : null;
      } finally {signal.removeEventListener("abort",cancel);}
    },
    imageDebt: () => call("image_debt"),
    retryRefusedImages: async () => {const {queued} = await call<{queued:boolean}>("retry_refused_images"); if (queued) replication?.wake(); return queued;},
    imageRecoveryFrozen: () => call("image_recovery_state"),
    resumeImageRecovery: async () => {await call("resume_image_recovery"); replication?.wake();},
    exportImagesForRecovery: async () => {
      const epoch = await call<string>("freeze_images_recovery");
      await browserImageExport(accountId, after => call("image_recovery_next",{after,epoch}));
    },
    deviceRows: (lane, filter) => call("device_rows", {lane, ...filter}),
    deviceChange: (lane, key, expected, row) => call("device_change", {lane, key, expected, row}),
    readSnapshot: selection => call("read_snapshot", { selection }),
    readReplica: () => call("replica"),
    readStates: selection => call("states", { selection }),
    query: query => call("query", { query }),
    commit: async frame => { const result = await call<Awaited<ReturnType<AuthoredStore["commit"]>>>("commit", { frame, lease: commandLease }); if (result.kind === "committed") replication?.wake(); return result; },
    subscribe: (query, listener, failed, invalidated, passiveOutline) => {
      let active = true;
      let generation = 0;
      const read = (corpusChanged: boolean, resourceRefs: readonly string[] | null) => {
        if (closed || !active || !invalidatesQuery(query, corpusChanged, resourceRefs)) return;
        if (generation > 0) invalidated?.();
        const current = ++generation;
        const currentRead = () => active && generation === current;
        const run = () => !closed && currentRead() ? call<Parameters<typeof listener>[0]>("query", { query }) : Promise.resolve(null);
        const result = query.kind === "outline_windows" && passiveOutline?.() ? readPassiveOutline(run) : run();
        void result.then(value => {
          if (closed || !currentRead() || value === null) return;
          listener(value);
        }, error => { if (currentRead()) failed(error); });
      };
      queries.add(read); read(true, null);
      return () => { active = false; queries.delete(read); };
    },
    onResourceChange: (ref, listener) => {
      const notify = (corpus: boolean, refs: readonly string[] | null, ownsCommit: boolean) => {
        if (corpus && !ownsCommit && (refs === null || refs.includes(ref))) listener();
      };
      queries.add(notify);
      return () => { queries.delete(notify); };
    },
    evidence_changed: listener => { evidence.add(listener); return () => { evidence.delete(listener); }; },
    sync_status: listener => { statuses.add(listener); listener(status, detail, failure, {protected: protectedStorage, pending: pendingChanges}); return () => { statuses.delete(listener); }; },
    close: async () => close(),
  };
}
