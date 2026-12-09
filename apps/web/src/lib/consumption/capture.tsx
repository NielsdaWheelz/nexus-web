"use client";

/** The ordinary activity observer owns eligibility. Closed spans keep their
 * immutable facts and admitted device binding in account SQLite until receipt. */
import type { AuthoredStore } from "@nexus/authored/types";
import { useOptionalAuthoredStore } from "@/lib/authored/provider";
import { updateDeviceWork } from "@/lib/authored/deviceWork";
import { publishChange } from "@/lib/api/changes";
import { useOutcome } from "@/components/feedback/Feedback";
import { remoteReady, subscribeAdmission } from "@/lib/native/admission";
import { useEffect } from "react";
import { apiFetch, isApiError } from "@/lib/api/client";
import type { ApiJson, Schema } from "@/lib/api/wire";
import { handleUnauthenticatedApiError } from "@/lib/auth/UnauthenticatedApiBoundary";
import { useViewportState } from "@/lib/renderEnvironment/provider";

export type ActivityModality = "Reading" | "Listening" | "Viewing";
export interface ActivityMeasurement {
  progress?: number;
  wordPosition?: number;
  mediaPositionMs?: number;
}
export interface ActivityObservation {
  eligible: boolean;
  deviceClass: "Desktop" | "Mobile";
  /** Monotonic deadline set by the reader's last genuine input. */
  idleUntilMono?: number;
  measurement?: ActivityMeasurement;
}
export interface ActivityObserver {
  observe(observation: ActivityObservation): void;
  /** Closes its span with its last measurement. */
  close(): void;
}
type Request = Schema<"ActivityRecordIn">;
interface Observer {
  group: string;
  mediaId: string;
  modality: ActivityModality;
  current: ActivityObservation;
}
interface Accrual {
  observer: Observer;
  deviceClass: ActivityObservation["deviceClass"];
  startMono: number;
  startWall: number;
  start: ActivityMeasurement | undefined;
}

const SPAN_MAX_MS = 30_000;
const CHECKPOINT_MS = 10_000;
const RETRY_MS = [2_000, 5_000, 15_000, 60_000];
const PATH = "/api/consumption/activity";

const observers = new Set<Observer>();
const accruals = new Map<string, Accrual>();
let ready = false;
let checkpoint: number | undefined;
let owner: {
  store: AuthoredStore; binding: string | null; wake(): void; fail(error: unknown): void;
} | null = null;

const valid = (value: number | undefined, max: number) =>
  value !== undefined && Number.isFinite(value) && value >= 0 && value <= max
    ? value
    : null;
/** A measurement pair, kept only when both ends are valid. */
function pair(start: number | undefined, end: number | undefined, max: number) {
  const [a, b] = [valid(start, max), valid(end, max)];
  return a === null || b === null ? [null, null] : [a, b];
}

function emit(
  accrual: Accrual,
  durationMs: number,
  end: ActivityMeasurement | undefined,
): void {
  const { observer, start } = accrual;
  const span: Record<string, unknown> = {
    capture_key: crypto.randomUUID(),
    occurred_at: new Date(accrual.startWall).toISOString(),
    duration_ms: durationMs,
  };
  if (observer.modality !== "Viewing")
    [span.progress_start, span.progress_end] = pair(
      start?.progress,
      end?.progress,
      1,
    );
  if (observer.modality === "Reading")
    [span.word_start, span.word_end] = pair(
      start?.wordPosition,
      end?.wordPosition,
      Number.MAX_SAFE_INTEGER,
    );
  if (observer.modality === "Listening")
    [span.media_position_start_ms, span.media_position_end_ms] = pair(
      start?.mediaPositionMs,
      end?.mediaPositionMs,
      Number.MAX_SAFE_INTEGER,
    );
  const current = owner;
  if (!current?.binding) return;
  const body = { media_id: observer.mediaId, device_class: accrual.deviceClass, device_binding: current.binding,
    batch: { modality: observer.modality, spans: [span] } };
  const key = String(span.occurred_at) + "/" + String(span.capture_key);
  void current.store.deviceChange("activity", key, null, { status: "pending", revision: crypto.randomUUID(), body: JSON.stringify(body) })
    .then(() => current.wake(), current.fail);
}

/** Emit the accrual's span ended at `endMono` and restart (`reopen`) or drop it. A span longer
 * than the cap means suspended timers: not observed time, dropped. */
function close(
  group: string,
  accrual: Accrual,
  reopen: boolean,
  endMono: number,
): void {
  const closedAt = Math.max(
    accrual.startMono,
    Math.min(performance.now(), endMono),
  );
  const elapsed = Math.floor(closedAt - accrual.startMono);
  const measurement = accrual.observer.current.measurement;
  if (elapsed > 0 && elapsed <= SPAN_MAX_MS)
    emit(accrual, elapsed, measurement);
  if (reopen)
    accruals.set(group, {
      ...accrual,
      startMono: closedAt,
      startWall: Date.now(),
      start: measurement,
    });
  else accruals.delete(group);
}

/** Bring one group's accrual in line with its eligible observers. */
function sync(group: string): void {
  const now = performance.now();
  const eligible = [...observers].filter(
    ({ group: g, modality, current }) =>
      g === group &&
      ready &&
      current.eligible &&
      (modality === "Listening" || document.visibilityState === "visible") &&
      (current.idleUntilMono === undefined || current.idleUntilMono > now),
  );
  const active = accruals.get(group);
  const deadline = active?.observer.current.idleUntilMono;
  if (eligible.length !== 1) {
    if (active)
      close(
        group,
        active,
        false,
        deadline !== undefined && deadline <= now ? deadline : now,
      );
    return;
  }
  const [observer] = eligible;
  if (
    active &&
    (active.observer !== observer ||
      active.deviceClass !== observer.current.deviceClass)
  )
    close(group, active, false, now);
  if (!accruals.has(group))
    accruals.set(group, {
      observer,
      deviceClass: observer.current.deviceClass,
      startMono: now,
      startWall: Date.now(),
      start: observer.current.measurement,
    });
}

/** Re-sync every group and wake at the earliest checkpoint or idle deadline. */
function settle(): void {
  for (const group of new Set([
    ...[...observers].map((o) => o.group),
    ...accruals.keys(),
  ]))
    sync(group);
  window.clearTimeout(checkpoint);
  if (!ready && accruals.size === 0) return;
  const now = performance.now();
  let delay = CHECKPOINT_MS;
  for (const accrual of accruals.values())
    delay = Math.min(
      delay,
      accrual.startMono + CHECKPOINT_MS - now,
      (accrual.observer.current.idleUntilMono ?? Infinity) - now,
    );
  checkpoint = window.setTimeout(
    () => {
      for (const group of accruals.keys()) sync(group);
      for (const [group, accrual] of accruals)
        close(group, accrual, true, performance.now());
      settle();
    },
    Math.max(0, delay),
  );
}

/** Observe one media in one modality; the handle is the observer's identity. */
export function registerActivityObserver(
  mediaId: string,
  modality: ActivityModality,
  observation: ActivityObservation,
): ActivityObserver {
  const observer: Observer = {
    group: `${mediaId}\u0000${modality}`,
    mediaId,
    modality,
    current: observation,
  };
  observers.add(observer);
  settle();
  return {
    observe(next) {
      observer.current = next;
      settle();
    },
    close() {
      observer.current = { ...observer.current, eligible: false };
      sync(observer.group);
      observers.delete(observer);
      settle();
    },
  };
}

/** Delivery may retry after any response is lost. Only the exact submitted rows
 * are cleared. A policy or data refusal remains reviewable at sign-out. */
async function deliverActivity(store: AuthoredStore, signal: AbortSignal) {
  while (!signal.aborted && remoteReady()) {
    const rows = await store.deviceRows("activity", {status: "pending"});
    if (!rows.length) return;
    const entries = rows.map(row => ({row, request: JSON.parse(row.body) as Request}));
    const first = entries[0].request;
    const lane = entries.filter(({request}) => request.media_id === first.media_id && request.device_class === first.device_class
      && request.batch.modality === first.batch.modality && request.device_binding === first.device_binding);
    const spans = lane.map(({request}) => request.batch.spans[0]);
    const {data: {receipts: data}} = await apiFetch<ApiJson<"/consumption/activity", "post">>(PATH, {
      method: "POST", signal, body: JSON.stringify({...first, batch: {modality: first.batch.modality, spans}}),
    });
    if (signal.aborted) return;
    if (data.length !== lane.length || data.some((receipt, index) => receipt.capture_key !== spans[index].capture_key))
      throw new Error("activity receipts do not cover the submitted spans");
    for (const [index, receipt] of data.entries()) {
      const {row, request} = lane[index];
      const blocked = receipt.status === "refused" ? { status: "blocked" as const, revision: crypto.randomUUID(),
        body: JSON.stringify({request, reason: receipt.reason}) } : null;
      await store.deviceChange("activity", row.key, row.revision, blocked);
    }
    if (data.some(receipt => receipt.status !== "refused")) publishChange("Consumption");
  }
}

export function ActivityCapture(): null {
  const hydrated = useViewportState().hydrated;
  const local = useOptionalAuthoredStore();
  const {fail} = useOutcome();
  useEffect(() => {
    if (!hydrated || !local) return;
    const store = local;
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let running = false, requested = false, failures = 0, checkBinding = true;
    const current = { store, binding: null as string | null, wake: () => wake(1500),
      fail: (error: unknown) => { if (!abort.signal.aborted) fail(error, "couldn’t save reading activity on this device."); } };
    const active = () => owner === current && !abort.signal.aborted;
    function wake(delay = 0) {
      if (!active() || !remoteReady()) return;
      requested = true;
      if (running) return;
      clearTimeout(timer);
      timer = setTimeout(() => void run(), delay);
    }
    async function run() {
      if (!active() || running || !remoteReady()) return;
      running = true;
      requested = false;
      try {
        if (checkBinding) {
          const {data} = await apiFetch<ApiJson<"/consumption/activity/device", "get">>("/api/consumption/activity/device", {signal: abort.signal});
          if (!active()) return;
          if (data !== current.binding) {
            // Finish any live observation under its original admitted device.
            ready = false; settle();
            await updateDeviceWork<string>(store, "activity_device", "binding", () => ({value: data, status: "clean"}));
            if (!active()) return;
            current.binding = data;
            ready = true; settle();
          }
          checkBinding = false;
        }
        await deliverActivity(store, abort.signal);
        failures = 0;
      } catch (error) {
        if (!active()) return;
        handleUnauthenticatedApiError(error);
        if (!isApiError(error)) current.fail(error);
        requested = true;
        failures++;
      } finally {
        running = false;
        if (requested && active() && remoteReady()) wake(failures ? RETRY_MS[Math.min(failures - 1, RETRY_MS.length - 1)] : 0);
      }
    }
    function leave() { ready = false; settle(); }
    function resume() {
      if (!active()) return;
      checkBinding = true; ready = current.binding !== null; settle(); wake();
    }
    owner = current;
    void store.deviceRows("activity_device", {key: "binding"}).then(([row]) => {
      if (!active()) return;
      current.binding = row ? JSON.parse(row.body) : null; resume();
    }, current.fail);
    const unsubscribe = subscribeAdmission(resume);
    document.addEventListener("visibilitychange", settle);
    window.addEventListener("pagehide", leave);
    window.addEventListener("pageshow", resume);
    window.addEventListener("online", resume);
    return () => {
      unsubscribe(); document.removeEventListener("visibilitychange", settle);
      window.removeEventListener("pagehide", leave); window.removeEventListener("pageshow", resume); window.removeEventListener("online", resume);
      leave(); owner = null; abort.abort(); clearTimeout(timer);
    };
  }, [fail, hydrated, local]);
  return null;
}
