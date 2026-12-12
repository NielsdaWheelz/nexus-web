"use client";

// Remote discovery reads one page on entry and continues on demand. Refresh
// replaces the admitted prefix atomically. Failed continuation retains the
// rows until retry or an explicit refresh; access withdrawal clears them.
import { remoteReady, remoteAttemptAllowed } from "@/lib/native/admission";
import { useRemoteGeneration } from "@/lib/native/admissionHooks";
import { useCallback, useEffect, useRef, useState } from "react";
import { useOptionalAuthenticatedAccount } from "@/lib/account/authenticatedAccount";
import { admissionRefusal, isApiError, ApiError } from "@/lib/api/client";
import { modeledApiError, useFailedReadRepair, useReadOwner, useThrowLater, useVisitSnapshot } from "@/lib/api/serverState";
import { requestWithRetry, type ReadPolicy } from "@/lib/api/retry";
import { useUnauthenticatedApiHandler } from "@/lib/auth/UnauthenticatedApiBoundary";
import type { PaneVisitDataKey } from "@/lib/workspace/paneReturnMemento";

export interface ListPage<T, M = null> {
  readonly items: readonly T[];
  readonly next_cursor: string | null;
  readonly metadata?: M | null;
}
/** One key's committed rows, and the `stale` token they were read under. */
export interface ListSnapshot<T, M = null> {
  readonly key: string;
  readonly stale: string;
  readonly items: readonly T[];
  readonly cursor: string | null;
  /** Consumed page cursors preserve exact prefix coverage, even for empty pages. */
  readonly cursors: readonly (string | null)[];
  readonly metadata: M | null;
}
type Op = "Load" | "More" | "Refetch";
export interface ServerList<T, M = null> {
  /** Requested query identity, including null while no query is admitted. */
  readonly requestedKey: string | null;
  readonly status: "loading" | "failed" | "ready";
  readonly items: readonly T[];
  readonly shownKey: string | null;
  readonly shownStale: string | null;
  /** The requested key has a committed snapshot. */
  readonly current: boolean;
  /** A live snapshot matches the invalidation token; running and failure still gate intent. */
  readonly fresh: boolean;
  /** Current, and the server has no further rows (I7). */
  readonly complete: boolean;
  readonly canContinue: boolean;
  /** Metadata from the last admitted page, including an empty page. */
  readonly metadata: M | null;
  readonly running: Op | null;
  readonly failure: { readonly op: Op; readonly error: ApiError; readonly withdrawn: boolean } | null;
  /** Discovery reads require both an active view and a visible document. */
  readonly active: boolean;
  /** Retry the failed read. A rejected cursor requires an explicit fresh search. */
  readonly retry: () => void;
  readonly refetch: () => Promise<void>;
  /** Reread the committed prefix without putting the list into a visible refresh. */
  readonly revalidate: (options: { readonly passive: true }) => void;
  readonly more: () => void;
  /** Visible forward travel; a sparse demand that spent its allowance needs an explicit action. */
  readonly fetchAhead: () => void;
  readonly continuationNeedsAction: boolean;
}

interface Waiter {
  readonly passive?: true;
  resolve(): void;
  reject(error: unknown): void;
}

const NONE: readonly never[] = [];
const isVisible = () =>
  typeof document === "undefined" || document.visibilityState !== "hidden";
const aborted = () => new DOMException("The list view changed", "AbortError");

function unique<T>(items: readonly T[], id: (item: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = id(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** The verified part of a read survived an interruption or an item-local refusal. */
export class PartialPageError extends ApiError {}

interface ListInput<T, M> extends ReadPolicy {
  readonly key: string | null;
  readonly stale: string;
  readonly pageSize: number;
  readonly readPolicy?: string;
  /** Capacity retries count fetch time except busy responses. */
  readonly prefixTimeoutMs?: (pages: number) => number;
  readonly active: boolean;
  /** Discovery: continue on demand until a new presentable item appears. */
  readonly continuation: (item: T) => boolean;
  /** Search replacement keeps the last committed prefix visible while a new key loads. */
  readonly retainPreviousKey?: boolean;
  readonly id: (item: T) => string;
  readonly fetchPage: (
    cursor: string | null,
    limit: number,
    signal: AbortSignal,
    publish: (rows: readonly T[]) => void,
  ) => Promise<ListPage<T, M>>;
}

export function useServerList<T, M = null>(
  input: ListInput<T, M> & { readonly visit: PaneVisitDataKey<ListSnapshot<T, M>> },
): ServerList<T, M> {
  const shownRef = useRef<ListSnapshot<T, M> | null>(null);
  const restored = useVisitSnapshot(
    input.visit,
    input.key,
    useCallback(() => shownRef.current, []),
  );
  return useList(input, restored, shownRef);
}

export function usePaneFreeServerList<T, M = null>(input: ListInput<T, M>): ServerList<T, M> {
  return useList(input, null, useRef<ListSnapshot<T, M> | null>(null));
}

function useList<T, M>(
  input: ListInput<T, M>,
  restored: ListSnapshot<T, M> | null,
  shownRef: { current: ListSnapshot<T, M> | null },
): ServerList<T, M> {
  const { key, stale } = input;
  const admissionGeneration = useRemoteGeneration();
  const accountId = useOptionalAuthenticatedAccount()?.accountId ?? null;
  const [shownAccount, setShownAccount] = useState(accountId);
  const latestAccount = useRef(accountId);
  latestAccount.current = accountId;
  const fail = useThrowLater();
  const signIn = useUnauthenticatedApiHandler();
  const latest = useRef(input);
  latest.current = input;
  const [held, setShown] = useState<ListSnapshot<T, M> | null>(restored);
  const shown = shownAccount === accountId ? held : null;
  shownRef.current = shown;
  const [partial, setPartial] = useState<{key: string; stale: string; generation: number; account: string | null; rows: readonly T[]} | null>(null);
  const [running, setRunning] = useState<Op | null>(null);
  const [failureAccount, setFailureAccount] = useState(accountId);
  const [heldFailure, setFailure] = useState<(NonNullable<ServerList<T, M>["failure"]> & { readonly key: string }) | null>(null);
  const failure = failureAccount === accountId && heldFailure?.key === key ? heldFailure : null;
  const [visible, setVisible] = useState(isVisible);
  const flight = useRef<{ controller: AbortController; passive: boolean } | null>(null);
  const waiters = useRef<Waiter[]>([]);
  const demand = useRef<{ pages: number; remainingMs: number | undefined } | null>(null);
  const [continuationNeedsAction, setContinuationNeedsAction] = useState(false);

  const owner = useReadOwner(key, `list:${input.retry ?? "retry3"}:timeout=${input.timeoutMs ?? "none"}:pageSize=${input.pageSize}:${input.readPolicy ?? ""}`, stale, () => {
    if (latest.current.key === null) return;
    setPartial(null);
    waiters.current.push({ resolve() {}, reject() {} });
    run("Refetch");
  });
  const run = useCallback(
    function run(requested: Op) {
      const { key, stale, pageSize, fetchPage, id } = latest.current;
      const capacity = latest.current.retry === "capacity";
      let remainingExecutionMs: number | undefined;
      const base = shownRef.current?.key === key ? shownRef.current : null;
      if (latestAccount.current !== accountId || key === null || flight.current !== null) return;
      if (!latest.current.active || !isVisible()) return;
      if (requested === "More" && base?.cursor == null) return;
      // A reread of a key with no rows yet is its first load.
      const op = requested === "Refetch" && base === null ? "Load" : requested;
      const settle = op === "More" ? [] : waiters.current.splice(0);
      const passive = op === "Refetch" && settle.length > 0 && settle.every(waiter => waiter.passive);
      const previousDemand = demand.current;
      let follow = false;
      const continuing = op === "More" ? demand.current : null;
      if (op !== "More" && !passive) {
        demand.current = null;
        setContinuationNeedsAction(false);
      }
      const generation = owner.generation;
      const controller = new AbortController();
      const currentFlight = { controller, passive };
      flight.current = currentFlight;
      if (!passive) {
        setPartial(null);
        setRunning(op);
      }
      const superseded = () => {
        if (latestAccount.current === accountId && generation === owner.generation &&
            !waiters.current.some(waiter => !waiter.passive) && latest.current.key === key && latest.current.stale === stale) return false;
        // A caller awaiting this reread waits for the queued fresh one too.
        waiters.current.unshift(...settle);
        return true;
      };
      const pages = op === "Refetch" ? base?.cursors.length ?? 1 : 1;
      type ReadPage = Pick<ListSnapshot<T, M>, "items" | "cursor" | "cursors" | "metadata">;
      const read = async (signal: AbortSignal, publish: (page: ReadPage) => void) => {
        const items: T[] = [];
        const cursors = op === "More" && base !== null ? [...base.cursors] : [];
        let cursor = op === "More" && base !== null ? base.cursor : null;
        let metadata: M | null = null;
        const report = (rows: readonly T[]) => publish({items: [...items, ...rows], cursor, cursors, metadata});
        const loadPage = async (cursor: string | null) => {
          if (!capacity) return fetchPage(cursor, pageSize, signal, report);
          if (remainingExecutionMs !== undefined && remainingExecutionMs <= 0)
            throw new ApiError(504, "E_UPSTREAM_TIMEOUT", "Backend service timed out");
          const pageAllowance = latest.current.prefixTimeoutMs?.(1) ?? latest.current.timeoutMs;
          const timeoutMs = remainingExecutionMs === undefined ? pageAllowance
            : pageAllowance === undefined ? remainingExecutionMs : Math.min(remainingExecutionMs, pageAllowance);
          return requestWithRetry(async pageSignal => {
            const started = performance.now();
            let busy = false;
            try {
              return await fetchPage(cursor, pageSize, pageSignal, report);
            } catch (error) {
              busy = isApiError(error) && error.code === "E_DATABASE_BUSY";
              throw error;
            } finally {
              if (!busy && remainingExecutionMs !== undefined) remainingExecutionMs -= performance.now() - started;
            }
          }, signal, { retry: "capacity", timeoutMs });
        };
        for (let index = 0; index < pages; index++) {
          const page = await loadPage(cursor);
          cursors.push(cursor);
          if (page.next_cursor !== null && cursors.includes(page.next_cursor))
            throw new ApiError(409, "E_REPEATED_CURSOR", "list returned a repeated cursor");
          items.push(...page.items);
          metadata = page.metadata ?? null;
          cursor = page.next_cursor;
          if (cursor === null) break;
        }
        return { items, cursor, cursors, metadata };
      };
      void (async () => {
        if (!remoteAttemptAllowed()) {
          if (base !== null && base.cursor === null) { for (const waiter of settle) waiter.resolve(); return null; }
          throw admissionRefusal();
        }
        const requestKey = JSON.stringify(op === "More" ? ["more", base?.cursors, base?.cursor] : ["prefix", pages]);
        const timeoutMs = latest.current.prefixTimeoutMs?.(pages) ?? latest.current.timeoutMs;
        remainingExecutionMs = continuing?.remainingMs ?? timeoutMs;
        return owner.read<ReadPage>(requestKey, (signal, publish) => capacity ? read(signal, publish)
          : requestWithRetry(attempt => read(attempt, publish), signal, { ...latest.current, timeoutMs }), controller.signal, page => {
          if (controller.signal.aborted || latestAccount.current !== accountId || owner.generation !== generation ||
            latest.current.key !== key || latest.current.stale !== stale || !latest.current.active || !isVisible()) return;
          // A refresh replaces its prior complete prefix only after all its pages finish.
          if (op === "Refetch" && base !== null) return;
          setPartial({key, stale, generation, account: accountId, rows: unique(op === "More" && base !== null ? [...base.items, ...page.items] : page.items, id)});
        });
      })()
        .then(
          result => {
            if (result === null) return;
            const { items, cursor, cursors, metadata } = result;
            if (controller.signal.aborted) throw aborted();
            if (superseded() || !latest.current.active || !isVisible()) return;
            if (continuing !== null) {
              continuing.pages--;
              const admitted = new Set(base?.items.map(id));
              const useful = items.some(item => !admitted.has(id(item)) && latest.current.continuation(item));
              follow = cursor !== null && !useful && continuing.pages > 0 && (remainingExecutionMs ?? Infinity) > 0;
              if (!follow) {
                demand.current = null;
                setContinuationNeedsAction(cursor !== null && !useful);
              }
            }
            const next = { key, stale, items: unique(op === "More" && base !== null ? [...base.items, ...items] : items, id), cursor, cursors, metadata };
            setPartial(null);
            shownRef.current = next;
            setFailure(failure => passive && failure?.op === "More" ? failure : null);
            setShownAccount(accountId);
            setShown(next);
            for (const waiter of settle) waiter.resolve();
          },
          (error: unknown) => {
            if (controller.signal.aborted) throw aborted();
            if (superseded() || !latest.current.active || !isVisible()) return;
            if (!passive && !(error instanceof PartialPageError)) setPartial(null);
            // A continuation the server or network failed stops the list, not the pane.
            const modeled =
              op === "More" &&
              isApiError(error) &&
              (error.status === 0 || error.status >= 500)
                ? error
                : modeledApiError(error, fail, signIn);
            if (modeled !== null) {
              const withdrawn = modeled.sent && (modeled.status === 403 || modeled.status === 404);
              if (withdrawn) {
                demand.current = null;
                shownRef.current = null;
                setShown(null);
              }
              if (!passive || withdrawn) {
                setFailureAccount(accountId);
                setFailure({ key, op, error: modeled, withdrawn });
              }
            }
            for (const waiter of settle) waiter.reject(error);
          },
        )
        .catch((error: unknown) => {
          for (const waiter of settle) waiter.reject(error);
        })
        .finally(() => {
          if (flight.current !== currentFlight) return;
          flight.current = null;
          if (continuing !== null) continuing.remainingMs = remainingExecutionMs;
          if (!passive) setRunning(null);
          if (latestAccount.current !== accountId) return;
          const queuedMore = passive && demand.current !== null && demand.current !== previousDemand;
          if (queuedMore && shownRef.current?.cursor == null) demand.current = null;
          if (waiters.current.some(waiter => !waiter.passive)) run("Refetch");
          else if (((follow && demand.current === continuing) || (queuedMore && demand.current !== null))
            && latest.current.active && isVisible()) run("More");
          else if (waiters.current.length > 0) run("Refetch");
        });
    },
    [fail, shownRef, signIn, owner, accountId],
  );

  const refetch = useCallback((): Promise<void> => {
    if (latest.current.key === null) return Promise.reject(aborted());
    return new Promise<void>((resolve, reject) => {
      waiters.current.push({ resolve, reject });
      owner.invalidate();
    });
  }, [owner]);

  const revalidate: ServerList<T, M>["revalidate"] = options => {
    if (key === null || latest.current.key !== key || shownRef.current?.key !== key) return;
    if (waiters.current.some(waiter => waiter.passive)) return;
    waiters.current.push({ ...options, resolve() {}, reject() {} });
    run("Refetch");
  };

  useEffect(() => {
    if (key === null) return;
    const queue = waiters.current;
    const kept = shownRef.current;
    if (kept?.key !== key) run("Load");
    else if (kept.stale !== latest.current.stale) run("Refetch");
    return () => {
      flight.current?.controller.abort();
      flight.current = null;
      demand.current = null;
      setPartial(null);
      setContinuationNeedsAction(false);
      for (const waiter of queue.splice(0)) waiter.reject(aborted());
      setRunning(null);
      setFailure(null);
    };
  }, [key, run, shownRef]);

  const admittedGeneration = useRef(admissionGeneration);
  useEffect(() => {
    if (admissionGeneration === admittedGeneration.current) return;
    admittedGeneration.current = admissionGeneration;
    // A discovery prefix remains admitted when reachability changes. In
    // particular, reacquiring the connection cannot replace a failed cursor.
    if (remoteReady() && shownRef.current?.key !== key && !failure?.withdrawn) void refetch().catch(() => {});
  }, [admissionGeneration, key, refetch, shownRef, failure?.withdrawn]);

  const retry = () => {
    if (failure?.error.code === "E_REPEATED_CURSOR" || failure?.error.code === "E_INVALID_CURSOR") return;
    if (failure?.op === "More" && !failure.withdrawn) {
      if (demand.current?.remainingMs !== undefined && demand.current.remainingMs <= 0)
        demand.current.remainingMs = input.prefixTimeoutMs?.(1);
      run("More");
    } else if (failure !== null) {
      refetch().catch(() => {});
    }
  };
  useFailedReadRepair(failure !== null && failure.op !== "More" && !failure.withdrawn, running !== null, retry);

  useEffect(() => {
    const update = () => {
      const visible = isVisible();
      if (!visible) { flight.current?.controller.abort(); demand.current = null; }
      setVisible(visible);
    };
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  const ofKey = shown !== null && shown.key === key ? shown : null;
  const display = input.retainPreviousKey ? shown : ofKey;
  const active = input.active && visible;
  useEffect(() => {
    if (!active) {
      setPartial(null);
      flight.current?.controller.abort();
      demand.current = null;
      return;
    }
    if (running !== null) return;
    if (waiters.current.length > 0) { run("Refetch"); return; }
    if (failure === null && ofKey === null) run("Load");
  }, [active, ofKey, running, failure, run]);

  const more = () => {
    if (!active || !isVisible() || ofKey?.cursor == null || failure !== null ||
        (flight.current !== null && !flight.current.passive)) return;
    demand.current = { pages: input.prefixTimeoutMs === undefined ? 3 : Infinity, remainingMs: input.prefixTimeoutMs?.(1) };
    setContinuationNeedsAction(false);
    run("More");
  };

  const verified = active && partial && partial.key === key && partial.stale === stale && partial.generation === owner.generation && partial.account === accountId ? partial.rows : null;
  return {
    requestedKey: key,
    status: ofKey !== null || verified !== null ? "ready" : failure !== null ? "failed" : "loading",
    items: verified ?? display?.items ?? NONE,
    shownKey: display?.key ?? null,
    shownStale: display?.stale ?? null,
    current: ofKey !== null || verified !== null,
    fresh: ofKey !== null && ofKey.stale === stale,
    complete: verified === null && ofKey !== null && ofKey.cursor === null,
    canContinue: verified === null && ofKey?.cursor != null,
    metadata: display?.metadata ?? null,
    running,
    failure,
    active,
    retry,
    refetch,
    revalidate,
    more,
    fetchAhead: () => { if (!continuationNeedsAction) more(); },
    continuationNeedsAction,
  };
}
