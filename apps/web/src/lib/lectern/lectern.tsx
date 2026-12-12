"use client";

// The lectern's one owner: the read every surface shares
// (rows, playback activations, capacity, revision) and this tab's one lane of
// lectern writes. Membership intents (add, remove, play next) queue in admission
// order, one per media, and each is sent at the floor its predecessor left: the
// highest revision this tab knows, from a read or its own acknowledgement. A move
// is admitted only on an idle lane at the exact revision on screen. A lost answer
// blocks the lane, and holds at the account, until its retry (past its revision it
// settled, else it is resent) or a read past its revision settles it. A refused
// write's caller hears the refusal. The server refuses a membership write as a
// conflict without identifying its cause. A refused membership write waits for an accepted
// reread before another write uses its floor.

import { admissionTransport, TRANSPORT_LINES, UNKNOWN_OUTCOME_REASON } from "@/lib/api/failure";
import { remoteAdmission, remoteReady, subscribeAdmission } from "@/lib/native/admission";
import type { RemoteAdmission } from "@/lib/native/contracts";
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { Fact, Failed } from "@/components/feedback/Fact";
import { Hold, useOutcome, useResendFeedback } from "@/components/feedback/Feedback";
import type { Verbs, CommandVerb } from "@/components/feedback/stage";
import { invalidateReads, publishChange, useChangeStamp } from "@/lib/api/changes";
import { usePaneFreeServerValue, type ServerValue } from "@/lib/api/serverState";
import {
  compareRevision,
  deliver,
  MoveHold,
  runMove,
  type CollectionOrder,
  type Delivery,
  type MoveEntry,
  type MoveOutcome,
  type OrderRevision,
  type PendingMove,
} from "@/lib/collections/order";
import { admissionRefusal, apiFetch, isApiError, isSameSystemApiDefect, requestWithDeadline, type ApiError } from "@/lib/api/client";
import type { ApiJson, Schema } from "@/lib/api/wire";
import { catalogLine } from "@/lib/catalog/copy";
import type { HeldWrite } from "@/lib/consumption/collectionCommands";
import { refuseLibrary } from "@/lib/libraries/errors";
import { useWorkGuard } from "@/lib/unsavedWork";
import { useRefreshStamp } from "@/lib/consumption/refresh";
import {
  moveLecternItem,
  readLectern,
  writeLecternItem,
  writeCollectionLectern,
  type Lectern,
  type LecternItem,
} from "./api";

export type LecternOutcome = "Acknowledged" | "Unconfirmed" | "Superseded";
/** A collection append the lane refused before sending: another change is unsettled, or the
 * reviewed revision moved. */
export type CollectionRefusal = "Busy" | "Moved";
export type LecternIntent =
  | { readonly kind: "Ensure" }
  | { readonly kind: "Remove" };
export interface LecternPending {
  readonly title: string;
  readonly intent: LecternIntent;
  /** A queued intent reads as sending: the reader sees one "adding…". */
  readonly phase: "Sending" | "Checking" | "Unconfirmed";
  readonly check: () => Promise<LecternOutcome>;
}
export interface LecternReceipt {
  /** The exact acknowledged command; membership alone does not accept a suggestion. */
  readonly intentKind: LecternIntent["kind"];
  readonly order_revision: OrderRevision;
  readonly present: boolean;
}
interface Input {
  readonly mediaId: string;
  readonly title: string;
}
export interface LecternCommands {
  /** Thrown below the account owner, so command recovery survives a defect. */
  readonly defect: { readonly error: unknown } | null;
  /** The floor writes are sent at; null before the first read and after a conflict
   * until a read passes it. */
  readonly revision: OrderRevision | null;
  readonly pending: ReadonlyMap<string, LecternPending>;
  readonly receipts: ReadonlyMap<string, LecternReceipt>;
  /** The one collection append in the lane, whichever collection it targets. */
  readonly collectionPending: { readonly target: Schema<"CollectionLecternRequest">["target"]; readonly title: string; readonly attempt: number; readonly phase: "Sending" | "Checking" | "Unconfirmed"; readonly check: () => Promise<LecternOutcome> } | null;
  /** The unknown collection append, projected by this render owner for the account to hold. */
  readonly collectionFailure: (Omit<HeldWrite, "resend"> & { readonly verbs: Verbs | null }) | null;
  /** Rejects with the transport's error when the server refuses, or admission does. */
  readonly addCollection: (input: { readonly title: string; readonly request: Schema<"CollectionLecternRequest">; readonly onAcknowledged?: () => void }) => Promise<LecternOutcome | CollectionRefusal>;
  readonly ensure: (input: Input) => Promise<LecternOutcome>;
  readonly remove: (input: Input) => Promise<LecternOutcome>;
}
interface Request extends Input {
  readonly intent: LecternIntent;
  phase: "Queued" | "Sending" | "Checking" | "Unconfirmed";
  /** The revision it was sent at; null while queued. */
  expected: OrderRevision | null;
  outcome: Promise<LecternOutcome>;
  settle: (outcome: LecternOutcome) => void;
  reject: (error: unknown) => void;
  /** Attempts that left its outcome unconfirmed; past zero it holds until settled. */
  unconfirmed: number;
}
interface CollectionRequest {
  failed: boolean;
  /** Attempts that left its outcome unconfirmed. */
  unconfirmed: number;
  readonly onAcknowledged: (() => void) | null;
  readonly target: Schema<"CollectionLecternRequest">["target"];
  readonly title: string;
  readonly body: string;
  readonly expected: OrderRevision;
  phase: "Sending" | "Checking" | "Unconfirmed";
  unregister(): void;
}
/** The membership intents, and the order's move (`pending`, the last acknowledged order). */
interface Lane extends MoveEntry {
  readonly requests: Map<string, Request>;
  collection: CollectionRequest | null;
  /** The newest accepted read, as the last commit saw it. */
  read: { readonly revision: OrderRevision; readonly generation: number } | null;
  lastAck: OrderRevision | null;
  /** The accepted-read generation at refusal; a later accepted read releases its floor. */
  conflict: number | null;
  readonly receipts: Map<string, LecternReceipt>;
}
interface Context {
  readonly read: ServerValue<Lectern>;
  /** The shown read's consumption revision, for lectern group promotion. */
  readonly consumptionRevision: string | null;
  readonly commands: LecternCommands;
  readonly order: CollectionOrder;
}
const LecternContext = createContext<Context | null>(null);
const newer = (a: OrderRevision | null, b: OrderRevision | null) =>
  a === null || (b !== null && compareRevision(b, a) > 0) ? b : a;
const past = (read: OrderRevision | null, revision: OrderRevision) =>
  read !== null && compareRevision(read, revision) > 0;
/** The revision writes go at; a refusal fences it until a later read is accepted. */
const floorOf = (lane: Lane, read: OrderRevision | null) =>
  lane.conflict !== null
    ? null
    : newer(newer(read, lane.lastAck), lane.acked?.revision ?? null);

async function settleFencedEnsure(request: Request, refusal: ApiError, signal: AbortSignal) {
  // Removal also fences the lectern. Only the exact media read can establish absence.
  let reason: unknown = refusal;
  try {
    await requestWithDeadline({ signal, timeoutMs: 5_000, request: signal =>
      apiFetch<ApiJson<"/media/{media_id}", "get">>(`/api/media/${request.mediaId}`, { signal }),
    });
  } catch (observed) {
    if (!isApiError(observed) || isSameSystemApiDefect(observed) ||
        observed.status === 404 && (observed.code === "E_NOT_FOUND" || observed.code === "E_MEDIA_NOT_FOUND"))
      reason = observed;
    // justify-ignore-error: the established write refusal survives an inconclusive read.
  }
  if (signal.aborted) request.settle("Superseded");
  else request.reject(reason);
}

export function LecternProvider({ children }: { readonly children: ReactNode }) {
  const [defect, fail] = useState<{ error: unknown } | null>(null);
  const stamped = usePaneFreeServerValue({
    key: "/lectern",
    stale: `${useChangeStamp("Lectern", "Metadata")}|${useRefreshStamp(true, 60_000)}`,
    load: readLectern,
    onDefect: fail,
  });
  const read: ServerValue<Lectern> = stamped.status === "ready" ? { ...stamped, data: stamped.data.data } : stamped;
  const consumptionRevision = stamped.status === "ready" ? stamped.data.consumption_revision : null;
  const outcome = useOutcome();
  const resendFeedback = useResendFeedback();
  const guard = useWorkGuard();
  // Subscribed, so the holds' resends read admission as it stands.
  const admission = useSyncExternalStore(subscribeAdmission, remoteAdmission, remoteAdmission);
  const [lane] = useState<Lane>(() => ({
    requests: new Map(),
    collection: null,
    pending: null,
    read: null,
    lastAck: null,
    conflict: null,
    acked: null,
    receipts: new Map(),
  }));
  const [alive] = useState(() => ({ signal: AbortSignal.abort() }));
  const [version, setVersion] = useState(0);
  const readRevision = read.status === "ready" ? read.data.order_revision : null;
  const revision = floorOf(lane, readRevision);
  const [collectionListeners] = useState(() => new Set<() => void>());
  const emit = () => { setVersion(value => value + 1); for (const listener of collectionListeners) listener(); };
  const current = async (signal: AbortSignal) => (await readLectern(signal)).data.order_revision;

  function rereadAfterRefusal() {
    lane.conflict = lane.read?.generation ?? 0;
    read.refetch();
  }

  function finish(request: Request, settled: LecternOutcome) {
    lane.requests.delete(request.mediaId);
    request.settle(settled);
  }

  async function send(request: Request, expected: OrderRevision, checking: boolean) {
    const signal = alive.signal;
    request.expected = expected;
    request.phase = checking ? "Checking" : "Sending";
    emit();
    const { intent } = request;
    const result: Delivery<OrderRevision> | { kind: "Defect"; error: unknown } = await deliver({
      expected,
      checking,
      current,
      send: (signal) =>
        writeLecternItem(
          {
            mediaId: request.mediaId,
            intent:
              intent.kind === "Remove"
                ? intent
                : { kind: "Place", placement: null },
            expectedRevision: expected,
          },
          signal,
        ),
      signal,
    }).catch((error: unknown) => ({ kind: "Defect" as const, error }));
    if (signal.aborted || lane.requests.get(request.mediaId) !== request) return;
    switch (result.kind) {
      case "Acknowledged":
        lane.lastAck = newer(lane.lastAck, result.value);
        lane.receipts.set(request.mediaId, {
          intentKind: intent.kind,
          order_revision: result.value,
          present: intent.kind !== "Remove",
        });
        finish(request, "Acknowledged");
        publishChange("Lectern");
        break;
      case "Moved":
        finish(request, "Superseded");
        read.refetch();
        break;
      case "Unknown":
        request.phase = "Unconfirmed";
        request.unconfirmed += 1;
        request.settle("Unconfirmed");
        break;
      case "Refused": {
        const fenced = result.error.code === "E_RESOURCE_CONFLICT";
        if (fenced) rereadAfterRefusal();
        lane.requests.delete(request.mediaId);
        if (fenced && intent.kind === "Ensure") void settleFencedEnsure(request, result.error, signal);
        else request.reject(result.error);
        break;
      }
      case "Defect":
        lane.requests.delete(request.mediaId);
        request.reject(result.error);
        break;
    }
    emit();
    pump();
  }

  async function sendCollection(request: CollectionRequest, checking: boolean): Promise<LecternOutcome> {
    if (lane.collection !== request || alive.signal.aborted) return "Superseded";
    const signal = alive.signal;
    request.phase = checking ? "Checking" : "Sending";
    emit();
    const result = await deliver({ expected: request.expected, checking, current,
      send: signal => writeCollectionLectern(request.body, signal), signal,
    }).catch((error: unknown) => ({ kind: "Defect" as const, error }));
    if (signal.aborted || lane.collection !== request) return "Superseded";
    switch (result.kind) {
      case "Acknowledged":
        lane.lastAck = newer(lane.lastAck, result.value.order_revision);
        lane.collection = null; request.unregister();
        publishChange("Lectern");
        emit(); pump();
        // The acknowledged lane and guard settle before presentation can close.
        try { request.onAcknowledged?.(); } catch (error) { fail({ error }); }
        return "Acknowledged";
      case "Moved":
        lane.collection = null; request.unregister(); read.refetch();
        emit(); pump(); return "Superseded";
      case "Unknown":
        request.failed = true; request.phase = "Unconfirmed"; request.unconfirmed += 1; invalidateReads("Lectern"); emit();
        // The review dialog keeps this check while open; the lane blocks other changes until it settles.
        return "Unconfirmed";
      case "Refused":
        lane.collection = null; request.unregister();
        if (result.error.code === "E_RESOURCE_CONFLICT") rereadAfterRefusal();
        emit(); pump(); throw result.error;
      case "Defect":
        // Delivery may have crossed the boundary before the defect; keep the lane blocked.
        request.failed = true; request.phase = "Unconfirmed"; request.unconfirmed += 1; invalidateReads("Lectern"); emit(); fail({ error: result.error }); return "Unconfirmed";
    }
  }

  function collectionPending(request: CollectionRequest): NonNullable<LecternCommands["collectionPending"]> {
    return { target: request.target, title: request.title, attempt: Math.max(0, request.unconfirmed - 1), phase: request.phase, check: () => {
      if (lane.collection !== request) return Promise.resolve("Superseded");
      return request.phase === "Unconfirmed" ? sendCollection(request, true) : Promise.resolve("Unconfirmed");
    } };
  }

  function addCollection(input: { readonly title: string; readonly request: Schema<"CollectionLecternRequest">; readonly onAcknowledged?: () => void }): Promise<LecternOutcome | CollectionRefusal> {
    if (alive.signal.aborted) return Promise.resolve("Superseded");
    if (!remoteReady()) return Promise.reject(admissionRefusal());
    if (lane.collection !== null || lane.pending !== null || lane.requests.size > 0) return Promise.resolve("Busy");
    if (revision === null || input.request.expected_order_revision !== revision) {
      read.refetch();
      return Promise.resolve("Moved");
    }
    const request: CollectionRequest = { failed: false, unconfirmed: 0, target: input.request.target, title: input.title, onAcknowledged: input.onAcknowledged ?? null, body: JSON.stringify(input.request), expected: input.request.expected_order_revision, phase: "Sending", unregister: () => {} };
    request.unregister = guard.register({ id: "lectern-collection", scope: { kind: "account" },
      subscribe: listener => { collectionListeners.add(listener); return () => { collectionListeners.delete(listener); }; },
      read: () => ({ changed: false, unconfirmed: lane.collection === request, stopsBrowserWork: false }),
    });
    lane.collection = request;
    return sendCollection(request, false);
  }

  /** Send the head when nothing else is in flight and the floor is known. */
  function pump() {
    if (!remoteReady()) return;
    const floor = floorOf(lane, lane.read?.revision ?? null);
    const head = lane.requests.values().next().value;
    if (lane.collection === null && lane.pending === null && floor !== null && head?.phase === "Queued")
      void send(head, floor, false);
  }

  function check(request: Request): Promise<LecternOutcome> {
    if (request.phase !== "Unconfirmed" || request.expected === null) return request.outcome;
    request.outcome = new Promise((settle, reject) => {
      request.settle = settle;
      request.reject = reject;
    });
    void send(request, request.expected, true);
    return request.outcome;
  }

  function submit(input: Input, intent: LecternIntent): Promise<LecternOutcome> {
    if (alive.signal.aborted || lane.collection !== null) return Promise.resolve("Superseded");
    const previous = lane.requests.get(input.mediaId);
    if (previous !== undefined)
      return previous.intent.kind === intent.kind
        ? check(previous)
        : Promise.resolve("Superseded");
    if (revision === null || !remoteReady()) {
      const fact = intent.kind === "Remove" ? `couldn’t remove “${input.title}” from the lectern.` : `couldn’t add “${input.title}” to the lectern.`;
      if (!remoteReady()) outcome.fail(admissionRefusal(), fact);
      else outcome.say({ fact, reason: "the current lectern isn’t loaded." });
      return Promise.resolve("Superseded");
    }
    const request = { ...input, intent, phase: "Queued", expected: null, unconfirmed: 0 } as Request;
    request.outcome = new Promise((settle, reject) => {
      request.settle = settle;
      request.reject = reject;
    });
    lane.requests.set(input.mediaId, request);
    emit();
    pump();
    return request.outcome;
  }

  async function sendMove(pending: PendingMove): Promise<MoveOutcome> {
    const moved = await runMove(lane, pending, {
      current,
      send: (signal) => moveLecternItem(pending.command, signal),
      signal: alive.signal,
      fail,
      emit,
      refused: error => refuseLibrary(outcome, error, `couldn’t move “${pending.title}”.`),
    });
    pump();
    if (moved === "Acknowledged" || moved === "Rejected") publishChange("Lectern");
    return moved;
  }

  // Every commit: record the read, settle what it passed, drop the receipts it
  // covers, and send the next queued intent.
  useEffect(() => {
    lane.read = read.status === "ready" ? { revision: read.data.order_revision, generation: read.generation } : null;
    let changed = false;
    if (lane.conflict !== null && lane.read !== null && lane.read.generation > lane.conflict) {
      lane.conflict = null;
      changed = true;
    }
    if (readRevision !== null) {
      if (lane.collection?.phase === "Unconfirmed" && past(readRevision, lane.collection.expected)) {
        const request = lane.collection; lane.collection = null; request.unregister();
        changed = true;
      }
      for (const request of [...lane.requests.values()]) {
        if (request.phase === "Unconfirmed" && past(readRevision, request.expected!)) {
          finish(request, "Superseded");
          changed = true;
        }
      }
      if (
        lane.pending?.phase === "Unconfirmed" &&
        past(readRevision, lane.pending.command.expectedRevision)
      ) {
        lane.pending = null;
        changed = true;
      }
      for (const [id, receipt] of lane.receipts) {
        if (compareRevision(readRevision, receipt.order_revision) < 0) continue;
        lane.receipts.delete(id);
        changed = true;
      }
    }
    if (changed) emit();
    pump();
  });
  useLayoutEffect(() => {
    const controller = new AbortController();
    alive.signal = controller.signal;
    return () => {
      controller.abort();
      for (const request of lane.requests.values()) request.settle("Superseded");
      lane.requests.clear();
      lane.collection?.unregister(); lane.collection = null;
      lane.pending = null;
    };
  }, [alive, lane]);
  const value = useMemo<Context>(
    () => ({
      read,
      consumptionRevision,
      commands: {
        defect,
        revision: lane.collection === null ? revision : null,
        collectionPending: lane.collection === null ? null : collectionPending(lane.collection),
        collectionFailure: lane.collection?.failed ? collectionHold(lane.collection) : null,
        addCollection,
        pending: new Map(
          [...lane.requests].map(([id, request]): [string, LecternPending] => [
            id,
            {
              title: request.title,
              intent: request.intent,
              phase: request.phase === "Queued" ? "Sending" : request.phase,
              check: () => check(request),
            },
          ]),
        ),
        receipts: new Map(lane.receipts),
        ensure: (input) => submit(input, { kind: "Ensure" }),
        remove: (input) => submit(input, { kind: "Remove" }),
      },
      order: {
        state: {
          scopeKey: "lectern",
          pending: lane.pending,
          check: () => {
            if (lane.pending?.phase === "Unconfirmed")
              sendMove({ ...lane.pending, phase: "Checking" }).catch((error: unknown) =>
                fail({ error }),
              );
          },
        },
        acked:
          lane.acked !== null && readRevision !== null && past(lane.acked.revision, readRevision)
            ? lane.acked
            : null,
        // Moves wait for an idle lane at the floor: the read's revision, or this tab's
        // last move when its acknowledgement is the newest thing the tab knows.
        revision:
          lane.collection === null && lane.requests.size === 0 &&
          revision !== null &&
          (revision === readRevision || revision === lane.acked?.revision)
            ? revision
            : null,
        move: (command, title) => {
          if (lane.collection !== null || lane.requests.size > 0 || lane.pending !== null || command.expectedRevision !== revision)
            return Promise.resolve("Rejected");
          return sendMove({ command: Object.freeze({ ...command }), title, phase: "Sending", unconfirmed: 0 });
        },
      },
    }),
    // The lane is mutable and `version` is its change; the closures read it live.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stamped, revision, readRevision, version, defect, admission, resendFeedback],
  );
  const holds = [...lane.requests.values()].filter(request => request.unconfirmed > 0);
  return (
    <LecternContext.Provider value={value}>
      {children}
      {holds.map(request => {
        const id = `lectern-membership:${request.mediaId}`;
        return <Hold key={id} id={id} attempt={request.unconfirmed - 1}
          {...resendFeedback({ line: { fact: request.intent.kind === "Remove" ? `not sure removing “${request.title}” from the lectern saved.` : `not sure adding “${request.title}” to the lectern saved.`,
            reason: UNKNOWN_OUTCOME_REASON }, resend: { label: "retry", commandKey: id, busy: request.phase !== "Unconfirmed",
            run: () => void check(request).catch((error: unknown) => fail({ error })) } })} />;
      })}
      {lane.pending !== null && lane.pending.unconfirmed > 0 ? <MoveHold pending={lane.pending} check={value.order.state.check} /> : null}
    </LecternContext.Provider>
  );

  function collectionHold(request: CollectionRequest): NonNullable<LecternCommands["collectionFailure"]> {
    return { key: "lectern-collection", occurrence: request, attempt: Math.max(0, request.unconfirmed - 1),
      ...resendFeedback({ line: { fact: `not sure adding “${request.title}” to the lectern saved.`, reason: UNKNOWN_OUTCOME_REASON },
        resend: { label: "retry", commandKey: "lectern-collection", busy: request.phase !== "Unconfirmed", run: () => {
          if (lane.collection === request && request.phase === "Unconfirmed") void sendCollection(request, true).catch((error: unknown) => fail({ error }));
        } },
      }),
    };
  }
}

/** The lectern read's failure where its rows would stand: a saved catalog's own line, else
 * `Failed`. */
export function LecternReadFailure({ error, retry }: { readonly error: unknown; readonly retry: Pick<CommandVerb, "run" | "busy"> }) {
  const catalog = isApiError(error) ? catalogLine(error) : null;
  return catalog !== null ? <Fact line={catalog} />
    : <Failed error={error} noun="lectern items" retry={retry} />;
}

function useLecternContext(): Context {
  const value = useContext(LecternContext);
  if (value === null) throw new Error("the lectern requires its account provider");
  return value;
}

/** The shared read; ready rows stay shown while a reread runs. */
export const useLectern = (): ServerValue<Lectern> => useLecternContext().read;
export const useLecternConsumptionRevision = (): string | null => useLecternContext().consumptionRevision;
export const useLecternCommands = (): LecternCommands => useLecternContext().commands;
export const useLecternOrder = (): CollectionOrder => useLecternContext().order;

export function lecternItems(lectern: ServerValue<Lectern>): readonly LecternItem[] {
  return lectern.status === "ready" ? lectern.data.items : [];
}

export function lecternFull(lectern: ServerValue<Lectern>): boolean {
  return lectern.status === "ready" && lectern.data.at_capacity;
}

export type LecternChoice =
  | { readonly kind: "Set"; readonly intent: LecternIntent["kind"] }
  | { readonly kind: "RetryRead" }
  | { readonly kind: "RetryWrite"; readonly check: LecternPending["check"] };

export type LecternControl = {
  readonly intent: LecternIntent["kind"];
  readonly face: "Membership" | "Offline" | "Checking" | "RetryRead" | "RetryWrite";
} & (
  | { readonly choice: LecternChoice; readonly reason?: string; readonly waiting: false }
  | { readonly choice: null; readonly reason: string; readonly waiting: boolean }
);

/** Project the next absolute membership intent from the freshest known revision. */
export function lecternMembershipIntent(read: ServerValue<Lectern>, receipt: LecternReceipt | undefined,
  observed: boolean): LecternIntent["kind"] | null {
  const present = receipt && (read.status !== "ready" || compareRevision(receipt.order_revision, read.data.order_revision) > 0)
    ? receipt.present : read.status === "ready" ? observed : null;
  return present === null ? null : present ? "Remove" : "Ensure";
}

/** A membership press needs a known intent and write floor. Retry preserves the pending command. */
export function lecternControl({
  read, revision, pending, collectionPending, intent, blocked, busy, online, admission,
}: {
  readonly read: ServerValue<Lectern>;
  readonly revision: LecternCommands["revision"];
  readonly pending: LecternPending | undefined;
  readonly collectionPending: LecternCommands["collectionPending"];
  readonly intent: LecternIntent["kind"] | null;
  readonly blocked: string | null;
  readonly busy: boolean;
  readonly online: boolean;
  readonly admission: RemoteAdmission;
}): LecternControl {
  const shownIntent = pending?.intent.kind ?? intent ?? "Ensure";
  const needsRead = intent === null || revision === null;
  const face = pending ? "RetryWrite" : !online ? "Offline"
    : collectionPending === null && needsRead && blocked === null ? "Checking" : "Membership";
  const unavailable = (reason: string, waiting = false): LecternControl =>
    ({ intent: shownIntent, face, choice: null, reason, waiting });
  const available = (choice: LecternChoice): LecternControl =>
    ({ intent: shownIntent, face, choice, waiting: false });
  if (!online || pending && admission !== "Ready") {
    const transport = admissionTransport(admission);
    const reason = transport === null ? undefined : TRANSPORT_LINES[transport].command("").reason;
    return pending && admission !== "Ready"
      ? unavailable(reason ?? "checking your session.", admission === "Checking")
      : unavailable(reason ?? "needs a connection.");
  }
  if (pending && pending.phase !== "Unconfirmed") return unavailable("a lectern change is in progress.", true);
  if (busy) return unavailable("in progress.", true);
  if (pending) return available({ kind: "RetryWrite", check: pending.check });
  if (blocked !== null) return unavailable(blocked);
  if (collectionPending?.phase === "Unconfirmed") return unavailable("not sure an earlier lectern change saved.");
  if (collectionPending !== null) return unavailable("a lectern change is in progress.", true);
  if (needsRead) {
    if (read.status !== "failed") return unavailable("checking the lectern.", true);
    return {
      intent: shownIntent, face: "RetryRead", reason: "couldn’t load the lectern.", waiting: false,
      choice: read.retrying ? null : { kind: "RetryRead" },
    };
  }
  if (intent === "Ensure" && lecternFull(read)) return unavailable("lectern is full. remove an item first.");
  return available({ kind: "Set", intent });
}

/** The first compatible item after the current row, from the head when absent. */
export function lecternNext(
  items: readonly LecternItem[],
  mediaId: string | null,
  kind: LecternItem["activation"]["kind"],
): LecternItem | null {
  const at = items.findIndex((item) => item.media_summary.media_id === mediaId);
  return items.slice(at + 1).find((item) => item.activation.kind === kind) ?? null;
}
