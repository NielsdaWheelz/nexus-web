// Android’s workspace bridge carries pin commands, receipts and invalidations;
// the download index is one fixed local read, never a frame. Where the object is absent
// (desktop, Android < 14) downloads are "not supported on this device".
//
// request {id, op, ...args} -> reply {id, ok: true, revision} | {id, ok: false, error}
// push    {revision}, always before the receipt of the mutation that caused it.
// Revisions are process-monotone decimal strings: an older or other-account index read is
// dropped, and a causal caller waits until the index it can read covers its receipt.
import { useSyncExternalStore } from "react";
import type { PinRow } from "./pins";
import { WIRE_HEADER } from "@/lib/api/client";
import { useFailedReadRepair } from "@/lib/api/serverState";
import { publishChange } from "@/lib/api/changes";
import { WIRE_REVISION } from "@/lib/api/wire.gen";
import {
  expectArray, expectBoolean, expectCanonicalRfcUuid, expectExactRecord, expectNonnegativeInteger,
  expectNullableString, expectOneOf, expectRecord, expectString,
} from "@/lib/validation";

export interface LocalIndex {
  readonly account_id: string;
  readonly revision: string;
  readonly policy: "UnmeteredOnly" | "AnyConnected";
  readonly auth_required: boolean;
  /** Accepted reading saves; unrelated to server observation and index revisions. */
  readonly consumption_revision: number;
  readonly pins: readonly PinRow[];
}

/** Loading is `index === null && error === null`; a failed read keeps the last good index. */
export interface LocalContentState {
  readonly index: LocalIndex | null;
  readonly retiredLeases?: ReadonlySet<string>;
  readonly error: { readonly code: string; readonly message: string } | null;
}

interface Port {
  postMessage(frame: string): void;
  onmessage: ((event: { readonly data: unknown }) => void) | null;
}
type Reply = { readonly id: number; readonly ok: true; readonly revision: string };
type Frame =
  | { readonly revision: string; readonly retiredLeases: readonly string[] }
  | Reply
  | { readonly id: number; readonly ok: false; readonly error: string };

const port = typeof window === "undefined"
  ? undefined
  : (window as Window & { nexusLocalContent?: Port }).nexusLocalContent;

export const localContentAvailable = port !== undefined;

const EMPTY: LocalContentState = { index: null, error: null };
let state: LocalContentState = EMPTY;
let binding: { readonly accountId: string; readonly indexPath: string } | null = null;
let lifetime = 0;
let announced: bigint | null = null;
let reading = false;
let nextId = 1;
const listeners = new Set<() => void>();
const pending = new Map<number, {
  readonly resolve: (reply: Reply) => void;
  readonly reject: (error: Error) => void;
}>();
const waits = new Set<{ readonly revision: bigint; readonly resolve: () => void; readonly reject: (error: Error) => void }>();

function publish(next: LocalContentState): void {
  if (next.index !== null && next.index.consumption_revision !== state.index?.consumption_revision)
    publishChange("Consumption");
  state = { ...next, retiredLeases: next.retiredLeases ?? state.retiredLeases };
  for (const wait of waits) {
    if (next.index !== null && BigInt(next.index.revision) >= wait.revision) {
      waits.delete(wait);
      wait.resolve();
    }
  }
  for (const listener of listeners) listener();
}

function announce(revision: string): void {
  const value = BigInt(revision);
  if (announced === null || value > announced) announced = value;
  void readIndex();
}

function rejectWaits(code: string): void {
  for (const wait of waits) wait.reject(new Error(code));
  waits.clear();
}

const REVISION = /^(0|[1-9][0-9]{0,18})$/;
function expectRevision(raw: unknown, name: string): string {
  const value = expectString(raw, name);
  if (!REVISION.test(value)) throw new TypeError(`${name} must be a decimal revision`);
  return value;
}

/** Strict at the native boundary: malformed bytes are a typed local error, never an empty index. */
function decodeIndex(raw: unknown): LocalIndex {
  const value = expectExactRecord(raw, ["account_id", "revision", "policy", "auth_required", "consumption_revision", "pins"], "downloads");
  return {
    account_id: expectCanonicalRfcUuid(value.account_id, "account_id"),
    revision: expectRevision(value.revision, "revision"),
    policy: expectOneOf(value.policy, ["UnmeteredOnly", "AnyConnected"] as const, "policy"),
    auth_required: expectBoolean(value.auth_required, "auth_required"),
    consumption_revision: expectNonnegativeInteger(value.consumption_revision, "consumption_revision"),
    pins: expectArray(value.pins, (raw, i) => {
      const name = `pins[${i}]`;
      const row = expectExactRecord(raw, ["ref", "selection", "intent_id", "title", "edition", "overlay", "scope", "manifest_id", "state", "error"], name);
      const ref = expectString(row.ref, `${name}.ref`);
      const prefix = ref.startsWith("media:") ? "media:" : ref.startsWith("x_capture:") ? "x_capture:" : null;
      if (!prefix) throw new TypeError("invalid pin ref");
      return {
        ref: `${prefix}${expectCanonicalRfcUuid(ref.slice(prefix.length), `${name}.ref`)}`,
        selection: expectOneOf(row.selection, ["publication", "episode", "transcript"] as const, `${name}.selection`),
        intent_id: expectCanonicalRfcUuid(row.intent_id, `${name}.intent_id`),
        title: expectString(row.title, `${name}.title`),
        edition: expectNullableString(row.edition, `${name}.edition`),
        overlay: expectNullableString(row.overlay, `${name}.overlay`),
        scope: expectNullableString(row.scope, `${name}.scope`),
        manifest_id: expectNullableString(row.manifest_id, `${name}.manifest_id`),
        state: expectOneOf(row.state, ["queued", "downloading", "ready", "partial", "failed"] as const, `${name}.state`),
        error: expectNullableString(row.error, `${name}.error`),
      };
    }, "pins"),
  };
}

async function fetchIndex(path: string): Promise<LocalIndex | { readonly code: string; readonly message: string }> {
  const io = { code: "E_LOCAL_CONTENT_IO", message: "downloads couldn’t be read" };
  let response: Response;
  let body: unknown;
  try {
    response = await fetch(path, { cache: "no-store", headers: { [WIRE_HEADER]: String(WIRE_REVISION) } });
    body = await response.json();
  } catch {
    return io;
  }
  try {
    if (response.ok) return decodeIndex(body);
    const error = expectExactRecord(expectExactRecord(body, ["error"], "error body").error, ["code", "message"], "error");
    return { code: expectString(error.code, "error.code"), message: expectString(error.message, "error.message") };
  } catch {
    return { code: "E_LOCAL_CONTENT_INVALID", message: "downloads couldn’t be read" };
  }
}

/** One flight; it reads until the index covers the newest announcement. */
async function readIndex(): Promise<void> {
  if (reading || binding === null) return;
  reading = true;
  for (const listener of listeners) listener();
  const mine = lifetime;
  const { accountId, indexPath } = binding;
  try {
    while (announced !== null && (state.index === null || BigInt(state.index.revision) < announced)) {
      const wanted = announced;
      const read = await fetchIndex(indexPath);
      if (mine !== lifetime) return;
      if (!("revision" in read)) {
        publish({ index: state.index, error: read });
        rejectWaits(read.code);
        return;
      }
      // A retired account's index never replaces this document's; retirement clears its waits.
      if (read.account_id !== accountId) return;
      if (state.index === null || BigInt(read.revision) >= BigInt(state.index.revision)) publish({ index: read, error: null });
      if (BigInt(read.revision) < wanted && announced === wanted) {
        // Native announced a revision its own index does not cover.
        publish({ index: state.index, error: { code: "E_LOCAL_CONTENT_INVALID", message: "downloads couldn’t be read" } });
        rejectWaits("E_LOCAL_CONTENT_INVALID");
        return;
      }
    }
  } finally {
    if (mine === lifetime) {
      reading = false;
      for (const listener of listeners) listener();
    }
  }
}

/** Strict at the native boundary: every frame is a push, a receipt or a refusal. */
function decodeFrame(data: unknown): Frame {
  const value = expectRecord(JSON.parse(expectString(data, "frame")), "frame");
  if (!("id" in value)) return {
    revision: expectRevision(value.revision, "push.revision"),
    retiredLeases: value.retired_leases === undefined ? [] :
      expectArray(value.retired_leases, (id, i) => expectCanonicalRfcUuid(id, `retired_leases[${i}]`), "retired_leases"),
  };
  const id = expectNonnegativeInteger(value.id, "frame.id");
  if (!expectBoolean(value.ok, "frame.ok")) return { id, ok: false, error: expectString(expectExactRecord(value, ["id", "ok", "error"], "frame").error, "frame.error") };
  expectExactRecord(value, ["id", "ok", "revision"], "frame");
  return { id, ok: true, revision: expectRevision(value.revision, "frame.revision") };
}

/** Subscribes the authenticated workspace to its device index.
 * Retirement rejects every pending command and wait; later frames of the retired
 * lifetime are dropped, so no old-account receipt resolves after it. */
export function connectLocalContent(input: { readonly accountId: string; readonly indexPath: string }): () => void {
  if (port === undefined) return () => {};
  const mine = ++lifetime;
  binding = input;
  port.onmessage = (event) => {
    if (mine !== lifetime) return;
    const frame = decodeFrame(event.data);
    if (!("id" in frame)) {
      if (frame.retiredLeases.length > 0) publish({ ...state, retiredLeases: new Set([...state.retiredLeases ?? [], ...frame.retiredLeases]) });
      announce(frame.revision);
      return;
    }
    const reply = pending.get(frame.id);
    pending.delete(frame.id);
    if (frame.ok) reply?.resolve(frame);
    else reply?.reject(new Error(frame.error));
  };
  void localCall("hello").then((reply) => announce(reply.revision), () => undefined);
  return () => {
    if (mine !== lifetime) return;
    lifetime += 1;
    binding = null;
    announced = null;
    reading = false;
    port.onmessage = null;
    for (const command of pending.values()) command.reject(new Error("Retired"));
    pending.clear();
    rejectWaits("Retired");
    state = EMPTY;
    for (const listener of listeners) listener();
  };
}

/** Rejects with `Error(code)`, e.g. `Storage`, `Unsupported`, `NotFound`, `Invalid`, `Retired`. */
export function localCall(
  op: string,
  args: Record<string, unknown> = {},
): Promise<Reply> {
  if (port === undefined) return Promise.reject(new Error("Unsupported"));
  if (binding === null) return Promise.reject(new Error("Retired"));
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    port.postMessage(JSON.stringify({ ...args, id, op }));
  });
}

/** A durable receipt survives failed observation. Retirement without a receipt leaves acceptance
 * unknown; a failed index read always carries the receipt proving acceptance. */
export class LocalMutationObservationError extends Error {
  constructor(readonly observation:
    | { readonly kind: "ReadFailed"; readonly receipt: string }
    | { readonly kind: "Retired"; readonly receipt: string | null }) {
    super("Local mutation observation failed");
    this.name = "LocalMutationObservationError";
  }
}

/** Actively reads until the index covers an accepted mutation; never sends the mutation again. */
export async function readLocalContent(receipt: string): Promise<void> {
  if (binding === null) throw new Error("Retired");
  const revision = BigInt(receipt);
  if (state.index !== null && BigInt(state.index.revision) >= revision) return;
  await new Promise<void>((resolve, reject) => {
    waits.add({ revision, resolve, reject });
    announce(receipt);
  });
}

/** Resolves once the readable index covers the mutation's durable receipt. */
export async function localMutation(op: string, args: Record<string, unknown>): Promise<void> {
  const mine = lifetime;
  let receipt: string;
  try { receipt = (await localCall(op, args)).revision; }
  catch (error) {
    if (mine !== lifetime) throw new LocalMutationObservationError({ kind: "Retired", receipt: null });
    throw error;
  }
  if (mine !== lifetime) throw new LocalMutationObservationError({ kind: "Retired", receipt });
  try { await readLocalContent(receipt); }
  catch {
    throw new LocalMutationObservationError({ kind: mine === lifetime ? "ReadFailed" : "Retired", receipt });
  }
}

export function currentLocalContent(): LocalContentState {
  return state;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useLocalContent(): LocalContentState {
  const state = useSyncExternalStore(subscribe, currentLocalContent, () => EMPTY);
  const running = useSyncExternalStore(subscribe, () => reading, () => false);
  useFailedReadRepair(state.error !== null, running, () => { void readIndex(); });
  return state;
}
