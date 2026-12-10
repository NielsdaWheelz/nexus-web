import {uploadOwedImage, readOrFetchImage} from "./imageTransfer";
/** Stable same-origin SharedWorker, named by account and format. Every SQL read,
 * local commit and incoming command passes one queue, across all browser tabs.
 * A window holds the account WebLock from preparation through exact settlement,
 * including failed-save retry. Begin and commit recheck its authoritative clientId
 * plus an ephemeral port lease; a delayed retired port cannot borrow a new holder.
 * An already admitted SQL commit finishes before the next queued preparation read.
 * This needs no cross-port ordering assumption or durable mutation ledger. */
import { changedResourceRefs } from "@nexus/authored/queries";
import { ready } from "@nexus/authored/rules";
import { FORMAT_REVISION, indexValue, isCapturedIndexQuery, type CommitFrame, type AuthoredQuery, type StateSelection } from "@nexus/authored/types";
import { ApiError, readResponse } from "@/lib/api/client";
import { WIRE_REVISION } from "@/lib/api/wire.gen";
import { isAbortError } from "@/lib/errors";
import {browserImageRecoveryFrozen, setBrowserAccountMode} from "./binding";
import { openDatabase } from "./sqlite";
import { Persistence } from "./persistence";
import { Sync } from "./sync";
import { LOCAL_WORKER_REVISION } from "./workerProtocol";
import { syncStatus } from "./status";

interface WorkerScope { onconnect: ((event: MessageEvent) => void) | null; close(): void }
const scope = self as unknown as WorkerScope;
// Dispatch can retry a failed startup load.
void ready().catch(() => undefined);
const ports = new Set<MessagePort>();
const admitted = new WeakSet<MessagePort>();
const indexOrders = new WeakMap<MessagePort, Set<string>>();
let persistence: Persistence | null = null;
let sync: Sync | null = null;
let account: string | null = null;
let retired = false;
let commandsPaused = false;
let frozen = false;
let recoveryEpoch = crypto.randomUUID();
let imageLifetime = new AbortController();
const imageReads = new WeakMap<MessagePort,Map<string,AbortController>>();
const deferred: (() => void)[] = [];
let preparation: { port: MessagePort; lease: string; holder: string } | null = null;
let queue: Promise<unknown> = Promise.resolve();
function serialize<T>(operation: () => Promise<T>): Promise<T> {
  const next = queue.then(operation);
  queue = next.catch(() => undefined);
  return next;
}
function changed(corpusChanged = false, resourceRefs: readonly string[] | null = null, commandOwner: MessagePort | null = null) {
  for (const port of ports) if (admitted.has(port)) port.postMessage({ kind: "changed", corpus_changed: corpusChanged,
    resource_refs: resourceRefs, owns_commit: port === commandOwner,
    pending: sync?.facts.pending ?? false, status: sync ? syncStatus(sync.facts) : "preparing", detail: sync?.detail ?? null, failure: sync?.facts.failure ?? null });
}
/** `readResponse` takes any abort for its caller's, and here the caller may not have aborted:
 * Firefox rejects `text()` with AbortError when `response`'s deadline passes mid-body. That is
 * a body that died, as it is in Chromium, so it reads as one. */
async function answer<T>(result: Response, signal: AbortSignal): Promise<T> {
  try { return await readResponse<T>(result); }
  catch (error) { throw isAbortError(error) && !signal.aborted ? new ApiError(0, "E_NETWORK", "authored body interrupted") : error; }
}
async function response(path: string, body: unknown | null, signal: AbortSignal) {
  let result: Response;
  const deadline = AbortSignal.timeout(path === "/api/authored/snapshot" ? 280_000 : 30_000);
  const requestSignal = AbortSignal.any([signal, deadline]);
  try { result = await fetch(path, { signal: requestSignal, method: body === null ? "GET" : "POST", credentials: "same-origin", cache: "no-store", headers: { "X-Nexus-Wire": String(WIRE_REVISION), "X-Nexus-Account": account!, ...(body === null ? {} : { "Content-Type": "application/json" }) }, body: body === null ? null : JSON.stringify(body) }); }
  catch (error) { throw Object.assign(new Error("authored network unavailable", { cause: error }), { status: deadline.aborted && !signal.aborted ? 504 : 0 }); }
  if (!result.ok) await answer(result, signal); // throws the answer's status and code
  return result;
}
async function operation(port: MessagePort, op: string, input: Record<string, unknown>) {
  if (op === "protocol") return {local_revision: LOCAL_WORKER_REVISION, wire_revision: WIRE_REVISION, format_revision: FORMAT_REVISION};
  if ((op === "hello" || op === "retire" || op === "pause_commands") && (input.local_revision !== LOCAL_WORKER_REVISION || input.wire_revision !== WIRE_REVISION || input.format_revision !== FORMAT_REVISION))
    throw new ApiError(426, "E_WIRE_MISMATCH", "close all nexus tabs to update local writing");
  if (op === "retire") {
    if (input.format_revision !== FORMAT_REVISION || typeof input.account_id !== "string" || account !== null && account !== input.account_id) throw new Error("authored retirement account or format mismatch");
    if (frozen || await browserImageRecoveryFrozen(input.account_id)) throw new Error("recovery is frozen. keep this profile until recovery finishes");
    retired = true; sync?.close(); imageLifetime.abort();
    await persistence?.db.close();
    for (const current of ports) current.postMessage({ kind: "retired", local_revision: LOCAL_WORKER_REVISION, wire_revision: WIRE_REVISION });
    for (const current of ports) current.close();
    ports.clear(); scope.close(); return null;
  }
  if (op === "hello") {
    if (input.format_revision !== FORMAT_REVISION || typeof input.account_id !== "string") throw new Error("authored worker format mismatch");
    if (account !== null && account !== input.account_id) throw new Error("authored worker account mismatch");
    if (retired) throw new Error("authored account retired");
    if (!persistence) {
      account = input.account_id;
      const opened = new Persistence(await openDatabase(account).catch(cause => {
        throw Object.assign(new Error("couldn’t open the local notes database", {cause}), {code: "E_AUTHORED_LOCAL"});
      }));
      try { await opened.initialize(account); frozen = await browserImageRecoveryFrozen(account); }
      catch (error) { await opened.db.close(); throw error; }
      persistence = opened;
      sync = new Sync(persistence, {
        imageDebt: () => serialize(() => opened.imageDebt()),
        imageUpload: (after,signal) => uploadOwedImage(opened, String(input.account_id), after, signal, serialize),
        json: async <T>(path: string, body: unknown | null, signal: AbortSignal) => answer<T>(await response(path, body, signal), signal),
        snapshot: async signal => {
          const result = await response("/api/authored/snapshot", null, signal);
          if (!result.body) throw new Error("authored snapshot stream missing");
          const body = result.body.getReader();
          return new ReadableStream<Uint8Array>({
            pull: async controller => {
              try {
                const { value, done } = await body.read();
                if (done) controller.close(); else controller.enqueue(value);
              } catch (error) { throw signal.aborted ? error : new ApiError(0, "E_NETWORK", "authored snapshot interrupted"); }
            },
            cancel: reason => body.cancel(reason),
          });
        },
      }, serialize, changed, () => {
        for (const port of ports) if (admitted.has(port)) port.postMessage({ kind: "evidence_changed" });
      });
      if (frozen) sync.close();
      const state = await persistence.replica();
      sync.facts.ready = state.provisioning_complete;
      sync.facts.cursor = state.server_cursor;
      sync.facts.pending = await persistence.hasPending();
    }
    admitted.add(port);
    return { local_revision: LOCAL_WORKER_REVISION, provisioned: sync!.facts.ready, pending: sync!.facts.pending, wire_revision: WIRE_REVISION, format_revision: FORMAT_REVISION, status: syncStatus(sync!.facts), detail: sync!.detail, failure: sync!.facts.failure };
  }
  if (op === "close") {
    for (const read of imageReads.get(port)?.values() ?? []) read.abort();
    imageReads.delete(port);
    ports.delete(port);
    port.close();
    const orders = indexOrders.get(port);
    indexOrders.delete(port);
    if (orders?.size) await persistence?.db.run(
      "DELETE FROM captured_index_orders WHERE token IN (SELECT value FROM json_each(?))", [JSON.stringify([...orders])]);
    return null;
  }
  if (!admitted.has(port)) throw new ApiError(426, "E_WIRE_MISMATCH", "close all nexus tabs to update local writing");
  if (!persistence || retired) throw new Error("authored account is closed");
  if (frozen && ["command_begin","device_change","commit","pause_commands","retry_refused_images"].includes(op)) throw new Error("writing is frozen for image recovery");
  switch (op) {
    case "image_recovery_state": return frozen;
    case "freeze_images_recovery": {
      if (commandsPaused) throw new Error("sign out is already in progress");
      if (!frozen) {
        await setBrowserAccountMode(account!, "frozen");
        frozen = true; recoveryEpoch = crypto.randomUUID(); sync!.close();
        imageLifetime.abort(); imageLifetime = new AbortController();
      }
      return recoveryEpoch;
    }
    case "resume_image_recovery": {
      await sync!.stopped();
      return serialize(async () => {
        if (!persistence || retired || !frozen) return;
        await setBrowserAccountMode(account!, "resume");
        frozen = false; imageLifetime.abort(); imageLifetime = new AbortController(); sync!.resumeAfterRecovery();
      });
    }
    case "image_recovery_next": {
      if (!frozen || input.epoch !== recoveryEpoch) throw new Error("this recovery export is no longer frozen");
      const [row] = await persistence.db.all("SELECT id,reason FROM authored_images WHERE id>? ORDER BY id LIMIT 1",[String(input.after)]);
      if (!row) return null;
      const image = await persistence.image(String(row.id));
      if (!image) throw new Error("frozen image is missing");
      return {...image,conflict:row.reason === "E_AUTHORED_IMAGE_CONFLICT"};
    }
    case "retry_refused_images": {
      await persistence.db.run("UPDATE authored_images SET transfer='owed',reason=NULL WHERE transfer='refused' AND reason<>'E_AUTHORED_IMAGE_CONFLICT'");
      const [row] = await persistence.db.all("SELECT changes() AS count");
      return {queued:Number(row.count)>0};
    }
    case "image_debt": return persistence.imageDebt();
    case "cancel_image_read":
      imageReads.get(port)?.get(String(input.token))?.abort();
      return null;
    case "read_image": {
      const db = persistence, owner = account!, token = String(input.token);
      const reads = imageReads.get(port) ?? new Map<string,AbortController>();
      const read = new AbortController();
      reads.set(token,read);
      imageReads.set(port,reads);
      try {
        const signal = AbortSignal.any([imageLifetime.signal,read.signal]);
        const image = frozen ? await serialize(() => {signal.throwIfAborted(); return db.image(String(input.image_id));}) : await readOrFetchImage(db, owner, String(input.image_id), Number(input.width), Number(input.height), String(input.sha256), signal, serialize);
        signal.throwIfAborted();
        if (image && (image.width !== input.width || image.height !== input.height || image.sha256 !== input.sha256)) throw new Error("image differs from the note reference");
        return image;
      } finally {reads.delete(token);}
    }
    case "pause_commands": {
      commandsPaused = input.paused === true;
      if (!commandsPaused) { const waiting = deferred.splice(0); for (const resume of waiting) resume(); }
      return { local_revision: LOCAL_WORKER_REVISION };
    }
    case "command_begin": {
      const held = (await navigator.locks.query()).held?.find(lock => lock.name === `nexus-authored-command-${account}`);
      if (typeof input.holder !== "string" || held?.clientId !== input.holder) throw new Error("authored preparation owner has retired");
      const lease = crypto.randomUUID();
      preparation = { port, lease, holder: input.holder };
      return lease;
    }
    case "command_end": if (preparation?.port === port && preparation.lease === input.lease) preparation = null; return null;
    case "uploaded": {
      const state = await persistence.replica();
      if (input.account_id !== state.account_id || input.replica_id !== state.replica_id || BigInt(String(input.command_seq)) < 0n || BigInt(String(input.command_seq)) > BigInt(state.command_seq)) throw new Error("unknown authored source command");
      return (await persistence.db.all("SELECT command_seq FROM pending_changes WHERE command_seq=?", [BigInt(String(input.command_seq))])).length === 0;
    }
    case "device_rows": {
      if (typeof input.prefix === "string") return persistence.db.all(
        "SELECT key,revision,status,body FROM device_work WHERE lane=? AND substr(key,1,length(?))=? ORDER BY key",
        [String(input.lane),input.prefix,input.prefix]);
      const field = typeof input.key === "string" ? "key" : "status";
      return persistence.db.all(`SELECT key,revision,status,body FROM device_work WHERE lane=? AND ${field}=? ORDER BY key LIMIT 120`,
        [String(input.lane), String(input[field])]);
    }
    case "device_change": {
      const binding = [String(input.lane), String(input.key)];
      const row = input.row as { revision: string; status: string; body: string } | null;
      if (row === null)
        return (await persistence.db.all("DELETE FROM device_work WHERE lane=? AND key=? AND revision=? RETURNING key", [...binding, String(input.expected)])).length === 1;
      const fields = [row.revision, row.status, row.body];
      return (input.expected === null ? await persistence.db.all(
        "INSERT INTO device_work(lane,key,revision,status,body) VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING RETURNING key", [...binding, ...fields])
        : await persistence.db.all("UPDATE device_work SET revision=?,status=?,body=? WHERE lane=? AND key=? AND revision=? RETURNING key", [...fields, ...binding, String(input.expected)]))
        .length === 1;
    }
    case "read_snapshot": return persistence.readSnapshot(input.selection as unknown as StateSelection);
    case "replica": return persistence.replica();
    case "states": return persistence.states(input.selection as unknown as StateSelection);
    case "query": {
      const query = input.query as unknown as AuthoredQuery;
      if (!isCapturedIndexQuery(query) || !("token" in query.at)) return persistence.query(query);
      const {kind, token} = query.at;
      const orders = indexOrders.get(port) ?? new Set<string>();
      if (kind === "retain") {
        indexOrders.set(port, orders);
        orders.add(token);
      } else if (!orders.has(token)) {
        if (kind === "release") return null;
        throw new Error("captured index order has retired");
      }
      const result = await persistence.query(query);
      const captured = indexValue(query, result);
      if (kind === "release" || kind === "retain" && captured?.kind !== "retained") orders.delete(token);
      return result;
    }
    case "commit": {
      const held = (await navigator.locks.query()).held?.find(lock => lock.name === `nexus-authored-command-${account}`);
      if (preparation?.port !== port || preparation.lease !== input.lease || held?.clientId !== preparation.holder) throw new Error("authored preparation retired before local commit");
      sync!.facts.saving = true; changed();
      try {
        const frame = input.frame as unknown as CommitFrame;
        const result = await persistence.commit(frame);
        if (result.kind === "committed") {
          sync!.facts.pending = result.pending;
          changed(true, changedResourceRefs([frame.change]), port);
        }
        return result;
      } finally { sync!.facts.saving = false; changed(); }
    }
    case "sync_step": {
      if (typeof input.refresh !== "boolean" || typeof input.online !== "boolean") throw new Error("invalid authored synchronization request");
      sync!.facts.online = input.online;
      return sync!.step({ refresh: input.refresh });
    }
    default: throw new Error("unknown authored operation");
  }
}
scope.onconnect = event => {
  const port = event.ports[0];
  ports.add(port);
  port.onmessage = async ({ data }) => {
    if (!data || typeof data.id !== "number" || typeof data.op !== "string") return;
    if (data.op !== "protocol" && data.op !== "close" && data.op !== "retire") {
      try { await ready(); }
      catch {
        port.postMessage({id: data.id, ok: false, error: "couldn’t load the reader text rule", status: null, code: "E_AUTHORED_LOCAL"});
        return;
      }
    }
    const submit = () => {
      const answer = async () => {
        if (!ports.has(port)) return;
        if (commandsPaused && (data.op === "command_begin" || data.op === "commit" || data.op === "device_change")) { deferred.push(submit); return; }
        try {
          const result = await operation(port, data.op, data);
          if (data.op !== "close" && data.op !== "retire") {
            const transfer = (data.op === "read_image" || data.op === "image_recovery_next") && result && typeof result === "object" && "bytes" in result && result.bytes instanceof ArrayBuffer ? [result.bytes] : [];
            port.postMessage({ id: data.id, ok: true, result },transfer);
          }
        } catch (error) { port.postMessage({ id: data.id, ok: false, error: error instanceof Error ? error.message : "authored operation failed", status: error instanceof ApiError ? error.status : null, code: error instanceof ApiError ? error.code : error instanceof Error && "code" in error && (error.code === "E_AUTHORED_LOCAL" || error.code === "E_AUTHORED_UPGRADE_PENDING") ? error.code : null }); }
      };
      // Network work reacquires the SQL queue. Ending the matching ephemeral
      // lease touches only the message port's preparation token.
      if (["sync_step","command_end","read_image","cancel_image_read","resume_image_recovery"].includes(data.op)) void answer();
      else void serialize(answer);
    };
    submit();
  };
  port.start();
};
