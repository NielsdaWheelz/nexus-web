/** Native adapter uses the same shared semantic kernel. Kotlin admits only
 * closed SQL transactions and fixed foreground transport operations. */
import { bindingQueries, changedResourceRefs, excerptQuery, invalidatesQuery, searchQuery, sourceAliasQuery, pageTitle, foldedFields, type CompiledQuery } from "@nexus/authored/queries";
import { decodeBytes } from "@nexus/authored/documents";
import { validateBindings } from "@nexus/authored/identity";
import { isLocalFeedEcho, mergeAcceptedFeed, mergeChanges } from "@nexus/authored/merge";
import { emptyCorpus, FORMAT_REVISION, MAX_IMAGE_BYTES, type AuthoredQuery, type AuthoredStore, type CapturedImage, type CommitFrame, type CommitPreparation, type CommitResult, type Corpus, type Change, type FeedChange, type MergeResult, type ReplicaState, type StateSelection, type QueryResult, type OutlineWindowSlice, type CommandKey, type SyncListener } from "@nexus/authored/types";
import type { ScopeInputsPage, ScopeProgress, ScopeTextPage, ScopeNormalizationInterval, ScopeRawChunk, ScopeNormalizationObservation, NormalizedScopeChunk } from "@nexus/authored/scope";
import { decodeOutlineWindow, selectionFor } from "./persistence";
import { nativeQueryPlans, nativeSearchPlan } from "./nativeQuery";
import { Sync } from "./sync";
import {imageReadUnavailable, type ImageAttempt, type ImageDebt} from "./imageTransfer";
import { schedulePassiveOutlineReads, scheduleReplication } from "./schedule";
import { setNativeForeground } from "@/lib/native/foreground";
import { ApiError } from "@/lib/api/client";
import { WIRE_REVISION } from "@/lib/api/wire.gen";
import { observeWorkerUpdate } from "@/lib/native/admission";
import { syncStatus, uploadStall } from "./status";
const NATIVE_AUTHORED_REVISION = 1;
type Port = { postMessage(frame: string | ArrayBuffer): void; onmessage: ((event: { data: string | ArrayBuffer }) => void) | null };
const DIRECT_REQUEST_BYTES = 3 * 1024 * 1024;
type NativeCommitResult = (Extract<CommitResult, {kind: "committed"}> & {pending: boolean}) | Extract<CommitResult, {kind: "stale"}>;
function preparedForCommit(account: string, frame: CommitFrame, preparation?: CommitPreparation): CommitPreparation | undefined {
  if (!preparation || preparation.change !== frame.change) return;
  const {replica, selection} = preparation.snapshot;
  if (replica.account_id !== account || replica.replica_id !== frame.replica_id || replica.store_revision !== frame.expected_store_revision) return;
  // Permanent semantic keys can name a different primary id. Resolve them through the native index.
  if (selection.incident_refs?.length || bindingQueries(frame.change).length) return;
  const touched = selectionFor(frame.change);
  for (const key of ["refs", "link_ids", "anchor_ids", "source_refs"] as const) {
    const observed = new Set(selection[key]), required = new Set(touched[key]);
    if (observed.size !== required.size || [...required].some(id => !observed.has(id))) return;
  }
  return preparation;
}
let nextId = 0;
let installedPort: Port | null = null;
let sendingInput: {port: Port; done: AbortSignal} | null = null;
let recentPick: {account:string; sha256:string; length:number} | null = null;
let protocolFailure: ApiError | null = null;
let foregroundRevision = BigInt(-1);
function receiveForeground(active: boolean, revision: string) {
  if (BigInt(revision) < foregroundRevision) return;
  foregroundRevision = BigInt(revision); setNativeForeground(active);
}
const pending = new Map<number, { op: string; resolve(value: Record<string, unknown>): void; reject(error: Error): void }>();
/** protocol refusal retires this document's channel, never native storage. */
function refuseNativeProtocol(): ApiError {
  const failure = protocolFailure ?? new ApiError(426, "E_WIRE_MISMATCH", "update nexus to open local writing");
  protocolFailure = failure;
  if (installedPort !== null) installedPort.onmessage = null;
  installedPort = null;
  recentPick = null;
  for (const waiting of pending.values()) waiting.reject(failure);
  pending.clear();
  observeWorkerUpdate();
  return failure;
}
function nativePort(): Port {
  if (protocolFailure !== null) throw protocolFailure;
  const port = (window as Window & { nexusAuthored?: Port }).nexusAuthored;
  if (!port) throw new Error("native authored storage unavailable");
  if (installedPort !== port) {
  installedPort = port;
  recentPick = null;
  port.onmessage = ({ data }) => {
    if (data instanceof ArrayBuffer) {
      if (data.byteLength < 4) {refuseNativeProtocol(); return;}
      const length = new DataView(data).getUint32(0);
      if (length > 2048 || length + 4 >= data.byteLength || data.byteLength-4-length > MAX_IMAGE_BYTES) {refuseNativeProtocol(); return;}
      try {
        const header = JSON.parse(new TextDecoder().decode(new Uint8Array(data,4,length)));
        const mime = header.mime;
        if (!Number.isSafeInteger(header.id)) {refuseNativeProtocol(); return;}
        const waiting = pending.get(header.id);
        if (!waiting) return;
        const bytes = new Uint8Array(data,4+length);
        if (waiting.op === "pick_image") {
          if (Object.keys(header).length !== 3 || mime !== "application/octet-stream" || typeof header.sha256 !== "string" || !/^[a-f0-9]{64}$/u.test(header.sha256)) {refuseNativeProtocol(); return;}
          waiting.resolve({mime, bytes, sha256:header.sha256});
        } else {
          if (waiting.op !== "read_image" || Object.keys(header).length !== 2 || !["image/png","image/jpeg","image/webp"].includes(mime)) {refuseNativeProtocol(); return;}
          waiting.resolve({mime, bytes});
        }
      } catch {refuseNativeProtocol();}
      return;
    }
    const reply = JSON.parse(data);
    if (reply.kind === "authored_foreground") { receiveForeground(reply.active, reply.revision); return; }
    const waiting = pending.get(reply.id);
    if (waiting === undefined) return;
    if (waiting.op === "read_image" && reply.ok && reply.result !== null) {refuseNativeProtocol(); return;}
    if (reply.ok) { waiting.resolve(reply.result); return; }
    const { message, status, code } = reply.error;
    const invariant = code === "E_AUTHORED" && status === 500;
    waiting.reject(Object.assign(new Error(message), invariant ? { code } : { status, code }));
  };
  }
  return port;
}
async function frame<T>(op: string, input: Record<string, unknown> = {}, signal?: AbortSignal, timeout: number | null = 30_000, bytes?: Uint8Array, transport?: {port:Port; posted?:()=>void}): Promise<T> {
  signal?.throwIfAborted();
  const id = ++nextId;
  const port = transport?.port ?? nativePort();
  return new Promise<T>((resolve, reject) => {
    const cleanup = () => { clearTimeout(timer); signal?.removeEventListener("abort", abort); pending.delete(id); };
    const cancel = (reason: unknown) => {
      cleanup(); reject(reason);
      try { port.postMessage(JSON.stringify({ id: ++nextId, op: "cancel", target_id: id })); }
      catch (error) { reportError(error); }
    };
    const abort = () => cancel(signal?.reason ?? new DOMException("cancelled", "AbortError"));
    const timer = timeout === null ? undefined : setTimeout(() => cancel(Object.assign(new Error("native authored operation did not acknowledge completion"), { status: 504 })), timeout);
    pending.set(id, { op, resolve: value => { cleanup(); resolve(value as T); }, reject: error => { cleanup(); reject(error); } });
    signal?.addEventListener("abort", abort, { once: true });
    try {
      const json = JSON.stringify({id, op, ...input});
      if (bytes) {
        const header = new TextEncoder().encode(json), payload = new Uint8Array(4+header.length+bytes.byteLength);
        new DataView(payload.buffer).setUint32(0,header.length);
        payload.set(header,4); payload.set(bytes,4+header.length);
        port.postMessage(payload.buffer);
      } else port.postMessage(json);
      transport?.posted?.();
    } catch (error) { cleanup(); reject(error); }
  });
}

export type NativeNoteImagePick =
  | {kind:"original"; bytes:ArrayBuffer; mime:string}
  | {kind:"cancelled"}
  | {kind:"refused"; reason:"too_large" | "malformed"};

export async function pickNativeNoteImage(account: string, signal: AbortSignal): Promise<NativeNoteImagePick> {
  const result = await frame<unknown>("pick_image", {account_id:account}, signal, null);
  signal.throwIfAborted();
  if (result && typeof result === "object") {
    if ("bytes" in result && result.bytes instanceof Uint8Array && "mime" in result && typeof result.mime === "string" &&
        "sha256" in result && typeof result.sha256 === "string") {
      recentPick = {account, sha256:result.sha256, length:result.bytes.byteLength};
      return {kind:"original", bytes:result.bytes.slice().buffer, mime:result.mime};
    }
    if ("kind" in result && result.kind === "cancelled") return {kind:"cancelled"};
    if ("kind" in result && result.kind === "refused" && "reason" in result && (result.reason === "too_large" || result.reason === "malformed"))
      return {kind:"refused", reason:result.reason};
  }
  throw refuseNativeProtocol();
}
function base64(bytes: Uint8Array): string { return btoa(String.fromCharCode(...bytes)); }
function unbase64(value: string): Uint8Array { return Uint8Array.from(atob(value), char => char.charCodeAt(0)); }
function projectionLiteral(p: MergeResult["projections"][number]): string[] {
  return [p.ref, ...foldedFields({title: p.kind === "page" ? pageTitle(p.title ?? "", p.local_date) : p.title,
    body: p.body_text, quote: p.selection?.quote_exact})];
}
async function call<T>(op: string, input: Record<string, unknown> = {}, signal?: AbortSignal, projections?: MergeResult["projections"]): Promise<T> {
  const encoder = new TextEncoder();
  let bytes = encoder.encode(JSON.stringify({ op, ...input }));
  if (projections?.length) {
    // Keep a canonical commit admissible even when its derived fields would exceed a native transfer.
    const literal = projections.map(projectionLiteral);
    const suffix = encoder.encode(`,"literal_fields":${JSON.stringify(literal)}}`);
    if (bytes.length - 1 + suffix.length <= 16 * 1024 * 1024) {
      const combined = new Uint8Array(bytes.length - 1 + suffix.length);
      combined.set(bytes.subarray(0,-1)); combined.set(suffix, bytes.length - 1); bytes = combined;
    }
  }
  const port = nativePort();
  while (sendingInput?.port === port) {
    const wake = signal ? AbortSignal.any([signal, sendingInput.done]) : sendingInput.done;
    if (!wake.aborted) await new Promise<void>(resolve => wake.addEventListener("abort", () => resolve(), {once:true}));
    signal?.throwIfAborted();
  }
  const send = <R,>(name: string, fields: Record<string, unknown>, timeout?: number, payload?: Uint8Array, posted?: () => void) => {
    if (nativePort() !== port) throw new Error("native authored channel changed");
    return frame<R>(name, fields, signal, timeout, payload, {port, posted});
  };
  const transfer_id = crypto.randomUUID();
  let releaseInput: (() => void) | undefined;
  try {
    let byte_count: number;
    const timeout = op === "snapshot" || op === "export_images" ? 300_000 : op === "image_upload" ? 245_000 : 30_000;
    if (bytes.byteLength <= DIRECT_REQUEST_BYTES) {
      const binary = bytes.byteLength > 24 * 1024;
      const result = await send<{ kind: "inline"; byte_count: number; base64: string } | { kind: "transfer"; byte_count: number }>(
        "invoke_inline", binary ? {transfer_id} : {transfer_id, base64: base64(bytes)}, timeout, binary ? bytes : undefined);
      if (result.kind === "inline") {
        const raw = unbase64(result.base64);
        if (raw.byteLength !== result.byte_count || raw.byteLength > 24 * 1024) throw new Error("invalid native authored inline framing");
        return JSON.parse(new TextDecoder().decode(raw));
      }
      byte_count = result.byte_count;
    } else {
      // Native reserves the entire input at begin. On this port the next input may follow invoke or discard.
      const done = new AbortController();
      const reservation = {port, done:done.signal};
      sendingInput = reservation;
      releaseInput = () => {
        if (sendingInput === reservation) sendingInput = null;
        done.abort();
        releaseInput = undefined;
      };
      await send("begin", { transfer_id, byte_count: bytes.byteLength });
      for (let offset = 0; offset < bytes.byteLength; offset += 24 * 1024) await send("chunk", { transfer_id, offset, base64: base64(bytes.subarray(offset, offset + 24 * 1024)) });
      ({ byte_count } = await send<{ byte_count: number }>("invoke", { transfer_id }, timeout, undefined, releaseInput));
    }
    const output = new Uint8Array(byte_count);
    for (let offset = 0; offset < byte_count;) {
      const chunk = await send<{ base64: string; next_offset: number }>("read", { transfer_id, offset });
      const raw = unbase64(chunk.base64);
      if (chunk.next_offset !== offset + raw.byteLength || raw.byteLength === 0) throw new Error("invalid native authored result framing");
      output.set(raw, offset); offset = chunk.next_offset;
    }
    return JSON.parse(new TextDecoder().decode(output));
  } catch (error) {
    void frame("discard_transfer", { transfer_id }, undefined, 30_000, undefined, {port}).catch(reportError);
    throw error;
  } finally { releaseInput?.(); }
}

/** Canonical local text repairs old installations or a write whose derived sidecar did not fit.
 * A large field crosses in pieces and is normalized as a whole, preserving NFC and final sigma. */
async function repairLiteralFields() {
  const {revision, items} = await call<{revision: string; items: {ref: string; fields: [string,string,string] | null}[]}>("literal_inputs");
  const small: string[][] = [];
  for (const {ref, fields} of items) {
    if (fields !== null) { small.push([ref, ...foldedFields({title: fields[0],body: fields[1],quote: fields[2]})]); continue; }
    const ticket = crypto.randomUUID();
    for (const field of ["title","body","quote"] as const) {
      const decoder = new TextDecoder(), text: string[] = [];
      for (let offset = 0;;) {
        const piece: {changed: boolean; chunk: string | null} = await call("literal_piece", {revision, ref, field, offset});
        if (piece.changed) return;
        const bytes = decodeBytes(piece.chunk!);
        text.push(decoder.decode(bytes, {stream: true})); offset += bytes.length;
        if (bytes.length < 65536) break;
      }
      text.push(decoder.decode());
      const [folded] = foldedFields({title: text.join("")});
      for (let offset = 0;;) {
        let end = Math.min(folded.length, offset + 65536);
        if (end < folded.length && /[\uD800-\uDBFF]/u.test(folded[end-1]!)) end--;
        const last = end === folded.length;
        const {accepted} = await call<{accepted: boolean}>("literal_part", {ticket, revision, ref, field, offset, text: folded.slice(offset,end), last});
        if (!accepted) return;
        if (last) break;
        offset = end;
      }
    }
  }
  if (small.length) await call("literal_install", {revision, items: small});
}

export async function openNativeAuthoredStore(accountId: string): Promise<AuthoredStore> {
  const replica = await nativeHello(accountId);
  let lease: string | null = null;
  let closed = false;
  let queue: Promise<unknown> = Promise.resolve();
  const readPassiveOutline = schedulePassiveOutlineReads();
  const serialize = <T,>(work: () => Promise<T>): Promise<T> => { const next = queue.then(work); queue = next.catch(() => undefined); return next; };
  const queries = new Set<(corpusChanged: boolean, resourceRefs: readonly string[] | null, ownsCommit: boolean) => void>();
  const evidence = new Set<() => void>();
  const closedWaiters = new Set<() => void>();
  const statuses = new Set<SyncListener>();
  const changed = (corpusChanged = false, resourceRefs: readonly string[] | null = null, ownsCommit = false) => {
    for (const listener of statuses) listener(syncStatus(sync.facts), sync.detail, sync.facts.failure, {protected:true, pending:sync.facts.pending});
    for (const listener of queries) listener(corpusChanged, resourceRefs, ownsCommit);
  };
  function queryLocal<Q extends AuthoredQuery>(query: Q): Promise<QueryResult<Q["kind"]>>;
  async function queryLocal(query: AuthoredQuery): Promise<QueryResult<AuthoredQuery["kind"]>> {
    if (query.kind === "outline_windows") {
      const plans = await nativeQueryPlans(query);
      for (;;) {
        const windows: OutlineWindowSlice[] = [];
        let basis: {revision: string; command_seq: string} | null = null;
        for (const plan of plans) {
          const records: Record<string, unknown>[] = [];
          let start: number | null = 0;
          while (start !== null) {
            const part: {revision: string; command_seq: string; records?: Record<string, unknown>[]; next: number | null} =
              await call("outline_read", {plan, start, revision: basis?.revision ?? null});
            if (basis !== null && part.revision !== basis.revision) break;
            basis = {revision: part.revision, command_seq: part.command_seq};
            records.push(...part.records!);
            start = part.next;
          }
          if (start !== null) break;
          windows.push(decodeOutlineWindow(records, query.ref));
        }
        if (windows.length === plans.length && basis !== null)
          return {store_revision: basis.revision, command_seq: basis.command_seq, outline_windows: windows, scope_available: true};
      }
    }
    if (query.kind !== "search" && query.kind !== "search_preview" && query.kind !== "search_admission" && query.kind !== "source_alias" && query.kind !== "excerpt") {
      const plans = await nativeQueryPlans(query);
      for (;;) {
        const value = await call<QueryResult<typeof query.kind> | {literal_repair: true}>("query", {query, plans});
        if (!("literal_repair" in value)) return value;
        await repairLiteralFields();
      }
    }
    for (;;) {
      const before = await call<ReplicaState>("replica");
      const read = async (plan: CompiledQuery) => (await call<{rows: Record<string, unknown>[]}>("search_read", await nativeSearchPlan(plan))).rows;
      const result = query.kind === "excerpt" ? await excerptQuery(read,query) : query.kind === "source_alias" ? await sourceAliasQuery(read, query)
        : await searchQuery(read, query, async (text, expression) => (await call<{score: number|null}>("search_match", {text,expression})).score);
      const after = await call<ReplicaState>("replica");
      if (before.store_revision === after.store_revision) return {store_revision:after.store_revision,...result};
    }
  }
  const changeStates = async (changes: Change[]) => {
    const selection: StateSelection = { refs: [], link_ids: [], anchor_ids: [], source_refs: [] };
    for (const change of changes) {
      const touched = selectionFor(change);
      for (const key of ["refs", "link_ids", "anchor_ids", "source_refs"] as const) selection[key].push(...touched[key]);
      for (const binding of bindingQueries(change)) {
        const known = await queryLocal(binding.query);
        if (known.binding_id !== null) selection[binding.selector].push(known.binding_id);
      }
    }
    for (const key of ["refs", "link_ids", "anchor_ids", "source_refs"] as const) selection[key] = [...new Set(selection[key])];
    return call<Parameters<typeof mergeChanges>[0]>("states", { selection });
  };
  const persistence = {
    replica: () => call<ReplicaState>("replica"),
    hasPending: async () => (await call<{ pending: boolean }>("has_pending")).pending,
    pending: async () => (await call<{ changes: Change[] }>("pending")).changes,
    acknowledge: async (key: CommandKey) => (await call<{pending: boolean}>("acknowledge", key)).pending,
    applyRemote: async (entries: FeedChange[], nextCursor: string): Promise<{replica: ReplicaState; applied: Change[]}> => {
      for (;;) {
        const current = await call<ReplicaState>("replica");
        // Native documents share SQLite. This document may not have observed
        // an entry written by another document on the same replica.
        const applied = entries.map(entry => entry.change);
        if (BigInt(current.server_cursor) >= BigInt(nextCursor)) return {replica: current, applied};
        const changes = entries.filter(entry => BigInt(entry.server_seq) > BigInt(current.server_cursor));
        const incoming = changes.filter(entry => !isLocalFeedEcho(entry, current)).map(entry => entry.change);
        const states = await changeStates(incoming);
        const merged = await mergeAcceptedFeed(accountId, states, incoming);
        const result = await call<ReplicaState | { kind: "stale" }>("apply_remote", {
          expected_store_revision: current.store_revision, expected_server_cursor: current.server_cursor, changes, next_cursor: nextCursor, states: merged,
        }, undefined, merged.projections);
        if (!("kind" in result)) return {replica: result, applied};
      }
    },
    resetProvisioning: async () => { await call("reset_provisioning"); },
    stage: async (states: MergeResult) => {
      const ceiling = 16 * 1024 * 1024 - 1024;
      const encoder = new TextEncoder();
      const empty: MergeResult = {...emptyCorpus(), projections: []};
      const byRef = new Map(states.projections.map(projection => [projection.ref, projection]));
      // Each stage is unpublished until finishProvisioning commits its exact counts.
      const stage = async <T,>(records: readonly T[], corpus: (rows: T[]) => MergeResult,
        project: (row: T) => MergeResult["projections"][number] | undefined) => {
        let rows: T[] = [], projections: MergeResult["projections"] = [], literals: string[][] = [], size = 0;
        const flush = async () => {
          if (rows.length === 0) return;
          await call("stage", {states: {...corpus(rows), projections}, literal_fields: literals});
          rows = []; projections = []; literals = []; size = 0;
        };
        for (const row of records) {
          const projection = project(row);
          const bytes = encoder.encode(JSON.stringify(row)).byteLength +
            (projection === undefined ? 0 : encoder.encode(JSON.stringify(projection)).byteLength) + 2;
          if (bytes > ceiling) throw new RangeError("authored snapshot record exceeds the native transfer limit");
          const literal = projection === undefined ? null : projectionLiteral(projection);
          const literalBytes = literal === null ? 0 : encoder.encode(JSON.stringify(literal)).byteLength + 1;
          const packed = bytes + literalBytes <= ceiling ? bytes + literalBytes : bytes;
          if (size + packed > ceiling) await flush();
          rows.push(row);
          if (projection !== undefined) projections.push(projection);
          if (literal !== null && packed > bytes) literals.push(literal);
          size += packed;
        }
        await flush();
      };
      await stage(states.resources, resources => ({...empty, resources}), row => byRef.get(row.ref));
      await stage(states.work_selections, work_selections => ({...empty, work_selections}), () => undefined);
      await stage(states.todos, todos => ({...empty, todos}), () => undefined);
      await stage(states.habits, habits => ({...empty, habits}), () => undefined);
      await stage(states.habit_checks, habit_checks => ({...empty, habit_checks}), () => undefined);
      await stage(states.cards, cards => ({...empty, cards}), () => undefined);
      await stage(states.card_reviews, card_reviews => ({...empty, card_reviews}), () => undefined);
      await stage(states.passages, passages => ({...empty, passages}), row => byRef.get(`passage_anchor:${row.anchor_id}`));
      await stage(states.source_stubs, source_stubs => ({...empty, source_stubs}), () => undefined);
      await stage(states.links, links => ({...empty, links}), () => undefined);
    },
    finishProvisioning: async (cursor: string, counts: Record<string, number>, lamport: string) => { await call("finish_provisioning", { cursor, counts, lamport }); },
    scopeProgress: () => call<ScopeProgress>("scope_progress"),
    scopeRefs: async (after: string | null) => (await call<{refs: string[]}>("scope_refs", {after})).refs,
    scopeRepairRefs: async (refs: string[]) => (await call<{refs: string[]}>("scope_repair_refs", {refs})).refs,
    scopeNeedsRepair: async () => (await call<{needed: boolean}>("scope_needs_repair")).needed,
    scopeReset: async (revision: string, repair = false) => { await call("scope_reset", {revision,repair}); },
    scopeRevoke: async (refs: string[]) => (await call<{changed: boolean}>("scope_revoke", {refs})).changed,
    scopeMetadata: async (page: ScopeInputsPage, requestedCursor: string | null) => (await call<{accepted: boolean}>("scope_metadata", {page,requested_cursor:requestedCursor})).accepted,
    scopeText: async (page: ScopeTextPage, requestedCursor: string | null) => (await call<{accepted: boolean}>("scope_text", {page,requested_cursor:requestedCursor})).accepted,
    scopeReuse: async (revision: string, readingRef: string) => (await call<{accepted: boolean}>("scope_reuse", {revision,reading_ref:readingRef})).accepted,
    scopeNormalizationNext: async (revision: string, readingRef: string) => (await call<{interval: ScopeNormalizationInterval | null}>("scope_normalization_next", {revision,reading_ref:readingRef})).interval,
    scopeNormalizationRead: async (revision: string, readingRef: string, intervalKey: string, after: number | null) => (await call<{chunk: ScopeRawChunk | null}>("scope_normalization_read", {revision,reading_ref:readingRef,interval_key:intervalKey,after})).chunk,
    scopeNormalizationObservation: (revision: string, readingRef: string, intervalKey: string, after: number | null) => call<ScopeNormalizationObservation>("scope_normalization_observation", {revision,reading_ref:readingRef,interval_key:intervalKey,after}),
    scopeNormalizationReset: async (revision: string, readingRef: string, intervalKey: string) => { await call("scope_normalization_reset", {revision,reading_ref:readingRef,interval_key:intervalKey}); },
    scopeNormalized: async (revision: string, readingRef: string, intervalKey: string, chunks: NormalizedScopeChunk[], normalizedLength: number | null) => (await call<{accepted: boolean}>("scope_normalized", {revision,reading_ref:readingRef,interval_key:intervalKey,chunks,normalized_length:normalizedLength})).accepted,
    scopeTextComplete: async (revision: string, readingRef: string) => (await call<{accepted: boolean}>("scope_text_complete", {revision,reading_ref:readingRef})).accepted,
    scopePublish: async (revision: string, expectedStoreRevision: string) => (await call<{accepted: boolean}>("scope_publish", {revision,expected_store_revision:expectedStoreRevision})).accepted,
  };
  const imageDebt = async ():Promise<ImageDebt> => {
    const result = await call<Record<string,unknown>>("image_debt",{account_id:accountId});
    if (!result || Object.keys(result).length !== 2 || typeof result.owed !== "boolean" || typeof result.refused !== "boolean") throw new Error("invalid native image debt");
    return {owed:result.owed,refused:result.refused};
  };
  const sync = new Sync(persistence, {
    imageUpload: async (after,signal):Promise<ImageAttempt> => {
      const reply = await call<Record<string,unknown>>("image_upload",{account_id:accountId,after:after || null},signal);
      if (!reply || Object.keys(reply).length !== 2) throw new Error("invalid native image transfer result");
      const {id,state} = reply;
      if (id === null && state === "idle") return {id,state};
      if (typeof id === "string" && (state === "confirmed" || state === "refused" || state === "retry")) return {id,state};
      throw new Error("invalid native image transfer result");
    },
    imageDebt,
    json: <T,>(path: string, body: unknown | null, signal: AbortSignal): Promise<T> => {
      if (path === "/api/authored/scope-inputs") return call<T>("scope_inputs", {body}, signal);
      if (path === "/api/authored/scope-text") return call<T>("scope_text_remote", {body}, signal);
      if (path === "/api/authored/replicas") return call<T>("register", {body}, signal);
      if (path === "/api/authored/changes" && body !== null) return call<T>("push", {body}, signal);
      const url = new URL(path, location.origin);
      if (url.pathname === "/api/authored/changes" && body === null) return call<T>("pull", {after:url.searchParams.get("after")}, signal);
      return Promise.reject(new Error("unknown native authored transport operation"));
    },
    snapshot: async signal => {
      await call("snapshot", {}, signal);
      let offset = 0;
      return new ReadableStream<Uint8Array>({ pull: async controller => {
        const chunk = await frame<{ base64: string; next_offset: number; done: boolean }>("snapshot_chunk", { offset }, signal);
        controller.enqueue(unbase64(chunk.base64)); offset = chunk.next_offset;
        if (chunk.done) controller.close();
      }, cancel: async () => { await frame("snapshot_cancel"); } });
    },
  }, serialize, changed, () => { for (const listener of evidence) listener(); });
  const recovery = await call<{frozen:boolean}>("image_recovery_state",{account_id:accountId});
  if (recovery.frozen) sync.close();
  sync.facts.ready = replica.provisioning_complete; sync.facts.cursor = replica.server_cursor; sync.facts.pending = await persistence.hasPending();
  sync.facts.online = navigator.onLine;
  const replication = scheduleReplication(refresh => { sync.facts.online = navigator.onLine; return sync.step({ refresh }); }, reportError);
  type StateRecord = {[K in keyof Corpus]: {kind: K; value: Corpus[K][number]}}[keyof Corpus];
  type SnapshotPage = {replica:ReplicaState; records?:StateRecord[]; next:number|null};
  const readSnapshot = async (selection: StateSelection, first?: SnapshotPage) => {
    for (;;) {
      const states = emptyCorpus();
      let replica: ReplicaState | null = null, start: number | null = 0;
      while (start !== null) {
        const part: SnapshotPage = first ?? await call("read_snapshot", {selection, start, revision: replica?.store_revision ?? null});
        first = undefined;
        if (replica !== null && replica.store_revision !== part.replica.store_revision) break;
        replica = part.replica;
        for (const record of part.records!) {
          switch (record.kind) {
            case "resources": states.resources.push(record.value); break;
            case "links": states.links.push(record.value); break;
            case "passages": states.passages.push(record.value); break;
            case "source_stubs": states.source_stubs.push(record.value); break;
            case "work_selections": states.work_selections.push(record.value); break;
            case "todos": states.todos.push(record.value); break;
            case "habits": states.habits.push(record.value); break;
            case "habit_checks": states.habit_checks.push(record.value); break;
            case "cards": states.cards.push(record.value); break;
            case "card_reviews": states.card_reviews.push(record.value); break;
          }
        }
        start = part.next;
      }
      if (start === null && replica !== null) return {replica, states};
    }
  };
  return {
    wake: () => { replication.wake(); },
    withCommand: async (work, selection) => {
      if (closed) throw new Error("authored account closed");
      const token = crypto.randomUUID();
      try {
        const first = await call<{lease:string} & Partial<SnapshotPage>>("command_begin",
          selection ? {lease:token,selection,start:0,revision:null} : {lease:token});
        if (first.lease !== token) throw new Error("native command lease mismatch");
        lease = token;
        if (!selection) return await work();
        if (!first.replica || first.next === undefined) throw new Error("native command snapshot missing");
        const page = {replica:first.replica, records:first.records, next:first.next};
        const read = () => readSnapshot(selection, page);
        return await work(first.next === null ? await read() : await serialize(read));
      } finally {
        if (lease === token) lease = null;
        await frame("command_end",{lease:token});
      }
    },
    whenUploaded: (key, signal) => new Promise<void>((resolve, reject) => {
      if (key.account_id !== replica.account_id || key.replica_id !== replica.replica_id) { reject(new Error("unknown authored source replica")); return; }
      let done = false;
      const finish = (error: unknown | null) => { if (done) return; done = true; queries.delete(check); signal.removeEventListener("abort", aborted); closedWaiters.delete(aborted); if (error !== null) reject(error); else resolve(); };
      const aborted = () => finish(signal.reason ?? new DOMException("authored store closed", "AbortError"));
      const check = () => { void call<{ uploaded: boolean }>("uploaded", {account_id: key.account_id, replica_id: key.replica_id, command_seq: key.command_seq}).then(result => {
        if (result.uploaded) { finish(null); return; }
        const stall = uploadStall({ status: syncStatus(sync.facts), detail: sync.last_error, failure: sync.facts.failure }, Date.now());
        if (stall !== null) finish(stall);
      }, finish); };
      if (signal.aborted) { aborted(); return; }
      queries.add(check); closedWaiters.add(aborted); signal.addEventListener("abort", aborted, { once: true }); check();
    }),
    readImage: async (image_id,width,height,sha256,signal) => {
      try {
        const image = await frame<{mime:string;bytes:Uint8Array<ArrayBuffer>}|null>("read_image",{account_id:accountId,image_id,width,height,sha256},signal,40_000);
        if (closed) throw new Error("authored account retired");
        return image ? new Blob([image.bytes],{type:image.mime}) : null;
      } catch (error) {
        signal.throwIfAborted();
        if (closed || error === protocolFailure) throw error;
        if (error && typeof error === "object" && "status" in error && typeof error.status === "number" && imageReadUnavailable(error.status)) return null;
        throw error;
      }
    },
    imageDebt,
    retryRefusedImages: async () => {
      const reply = await call<{queued:unknown}>("retry_refused_images",{account_id:accountId});
      if (typeof reply?.queued !== "boolean") throw new Error("invalid native image retry result");
      if (reply.queued) replication.wake();
      return reply.queued;
    },
    imageRecoveryFrozen: async () => (await call<{frozen:boolean}>("image_recovery_state",{account_id:accountId})).frozen,
    exportImagesForRecovery: async () => {
      sync.close(); await sync.stopped();
      const result = await call<{cancelled?:boolean}>("export_images",{account_id:accountId});
      if (result.cancelled) throw new DOMException("export cancelled; this profile remains frozen","AbortError");
    },
    resumeImageRecovery: async () => {
      await call("resume_image_recovery",{account_id:accountId}); sync.resumeAfterRecovery(); replication.wake();
    },
    deviceRows: (lane, filter) => serialize(async () => (await call<{ rows: Awaited<ReturnType<AuthoredStore["deviceRows"]>> }>("device_rows", {lane, ...filter})).rows),
    deviceChange: (lane, key, expected, row) => serialize(async () => (await call<{ changed: boolean }>("device_change", {lane, key, expected, row})).changed),
    readSnapshot: selection => serialize(() => readSnapshot(selection)),
    readReplica: () => serialize(persistence.replica),
    readStates: selection => serialize(() => call("states", { selection })),
    query: query => serialize(() => queryLocal(query)),
    commit: async (frame, preparation) => {
      if (closed) throw new Error("authored account closed");
      const prepared = preparedForCommit(accountId, frame, preparation);
      const token = lease;
      const write = async () => {
        sync.facts.saving = true; changed();
        try {
          const states = prepared?.snapshot.states ?? await changeStates([frame.change]);
          validateBindings(accountId, states, [frame.change]);
          const merged = prepared?.merged ?? mergeChanges(states, [frame.change]);
          const result = await commitNativeFrame(accountId, token, frame, merged);
          if (result.kind === "committed") {
            sync.facts.pending = result.pending;
            changed(true, changedResourceRefs([frame.change]), true);
          }
          replication.wake();
          return result;
        }
        finally { sync.facts.saving = false; changed(); }
      };
      if (!prepared || !token || !frame.images?.length) return serialize(write);
      // This leased merge is fenced by the SQLite revision. Later reads and close still wait for it.
      const writing = Promise.resolve().then(write);
      queue = Promise.allSettled([queue, writing]);
      return writing;
    },
    subscribe<K extends AuthoredQuery["kind"]>(query: AuthoredQuery & {kind: K}, listener: (value: QueryResult<K>) => void, failed: (error: unknown) => void, invalidated?: () => void, passiveOutline?: () => boolean) {
      let live = true, queued = false, generation = 0;
      const read = (corpusChanged: boolean, resourceRefs: readonly string[] | null) => {
        if (closed || !live || !invalidatesQuery(query, corpusChanged, resourceRefs)) return;
        if (generation > 0) invalidated?.();
        if (queued) return;
        const current = ++generation;
        queued = true;
        const run = () => serialize(async () => {
          queued = false;
          return !closed && live ? queryLocal(query) : null;
        });
        const passive = query.kind === "outline_windows" && passiveOutline?.();
        const result = passive ? readPassiveOutline(() => !closed && live ? run() : null) : run();
        void result.then(value => { if (!closed && live && current === generation && value !== null) listener(value); },
          error => { if (!closed && live && current === generation) failed(error); });
      };
      queries.add(read); read(true, null);
      return () => { live = false; queries.delete(read); };
    },
    onResourceChange: (ref, listener) => {
      const notify = (corpus: boolean, refs: readonly string[] | null, ownsCommit: boolean) => {
        if (corpus && !ownsCommit && (refs === null || refs.includes(ref))) listener();
      };
      queries.add(notify);
      return () => { queries.delete(notify); };
    },
    evidence_changed: listener => { evidence.add(listener); return () => { evidence.delete(listener); }; },
    sync_status: listener => { statuses.add(listener); listener(syncStatus(sync.facts), sync.detail, sync.facts.failure, {protected:true, pending:sync.facts.pending}); return () => { statuses.delete(listener); }; },
    close: async () => {
      closed = true; replication.close(); sync.close();
      for (const cancel of closedWaiters) cancel(); closedWaiters.clear();
      queries.clear(); statuses.clear(); evidence.clear();
      await sync.stopped(); await queue;
    },
  };
}
/** Shelf derives the provider identity from native authority, never its URL. */
export async function readNativeAuthoredAccount(): Promise<string> { return (await nativeHello(null)).account_id; }
async function nativeHello(accountId: string | null): Promise<ReplicaState> {
  let replica: ReplicaState & {local_revision: number; wire_revision: number; foreground: boolean; foreground_revision: string};
  try { replica = await call<typeof replica>("hello", {local_revision:NATIVE_AUTHORED_REVISION,wire_revision:WIRE_REVISION,format_revision:FORMAT_REVISION,account_id:accountId}); }
  catch (error) {
    if (error !== null && typeof error === "object" && "status" in error && error.status === 426) throw refuseNativeProtocol();
    if (error !== null && typeof error === "object" && "status" in error && error.status === 403) throw new ApiError(403, "E_ACCOUNT_MISMATCH", "sign in with the account saved on this device");
    throw error;
  }
  if (replica.local_revision !== NATIVE_AUTHORED_REVISION || replica.wire_revision !== WIRE_REVISION || replica.format_revision !== FORMAT_REVISION) throw refuseNativeProtocol();
  if (accountId !== null && replica.account_id !== accountId) throw new ApiError(403, "E_ACCOUNT_MISMATCH", "sign in with the account saved on this device");
  receiveForeground(replica.foreground, replica.foreground_revision);
  return replica;
}

async function stageNativeImage(account:string,lease:string|null,image:CapturedImage) {
  const {id:image_id,bytes,...attributes} = image;
  if (!lease) throw new Error("image capture requires the active writing command");
  await frame("stage_image",{account_id:account,image_id,lease,...attributes},undefined,30_000,new Uint8Array(bytes));
}

async function commitNativeFrame(account: string, lease: string | null, frame: CommitFrame, merged: MergeResult): Promise<NativeCommitResult> {
  const {images = [], ...record} = frame;
  const hint = recentPick;
  const picked = hint?.account === account ? images.find(image => image.sha256 === hint.sha256 && image.bytes.byteLength === hint.length) : undefined;
  for (const image of images) if (image !== picked) await stageNativeImage(account, lease, image);

  const payload = {...record, image_ids:images.map(image => image.id), states:merged};
  const claim = picked && {account_id:account, image_id:picked.id, mime:picked.mime, width:picked.width,
    height:picked.height, sha256:picked.sha256, length:picked.bytes.byteLength};
  const submit = (picked_image?: typeof claim) => call<NativeCommitResult | {kind:"picked_image_missing"}>("commit", {frame:payload, lease, picked_image}, undefined, merged.projections);
  let result = await submit(claim);
  if (result?.kind === "picked_image_missing") {
    if (!picked || Object.keys(result).length !== 1) throw refuseNativeProtocol();
    if (recentPick === hint) recentPick = null;
    await stageNativeImage(account, lease, picked);
    result = await submit();
  }
  if (result?.kind === "committed") {
    if (typeof result.pending !== "boolean") throw refuseNativeProtocol();
    if (picked && recentPick === hint) recentPick = null;
  } else if (result?.kind !== "stale") throw refuseNativeProtocol();
  return result;
}
