"use client";
/** Local workspace metadata saves independently of remote credentials. The cloud mirror
 * is best effort: a local failure alone presents. A 5xx of any code leaves the state unsaved,
 * so the next change, hide or admission generation sends it again; nothing resends on a clock.
 * A modeled refusal is dropped, and any other defect throws to the boundary. */
import { useEffect, useState } from "react";
import { Hold } from "@/components/feedback/Feedback";
import { apiFetch, isApiError, isSameSystemApiDefect } from "@/lib/api/client";
import { isAbortError } from "@/lib/errors";
import { useAuthenticatedAccount } from "@/lib/account/authenticatedAccount";
import { remoteGeneration, remoteReady, subscribeAdmission } from "@/lib/native/admission";
import { useDeviceWorkspace } from "@/lib/native/workspaceContext";
import { useDeviceWorkspaceSave } from "@/lib/native/workspaceSave";
import { saveBrowserWorkspace } from "@/lib/authored/binding";
import type { WorkspaceState } from "./model";
import type { WorkspaceStore } from "./store";
import { watchWorkspaceSaves } from "./saveEvents";
/** One write at a time. While it waits, retain only the most recent request. */
function latestWrite<T>(write: (request: T) => Promise<void>) {
  let running = false;
  let next: T | undefined;
  return async (request: T) => {
    next = request;
    if (running) return;
    running = true;
    try {
      while (next !== undefined) {
        const current = next;
        next = undefined;
        await write(current);
      }
    } finally { running = false; }
  };
}

export function useWorkspaceSession(store: WorkspaceStore, browserLifetime: string | undefined) {
  const account = useAuthenticatedAccount();
  const local = useDeviceWorkspace();
  const nativeFailure = useDeviceWorkspaceSave(store, local);
  const [failure, setFailure] = useState<{ retry(): void; busy: boolean; attempt: number } | null>(null);
  const [defect, setDefect] = useState<{ error: unknown } | null>(null);
  if (defect !== null) throw defect.error;
  useEffect(() => {
    let live = true;
    // Hosted snapshots become eligible after their local commit; the installed app owns its binding separately.
    let admitted: WorkspaceState | null = null;
    let generation = remoteGeneration();
    let settled: { state: WorkspaceState; generation: number } | null = null;
    const mirror = latestWrite(async (request: { state: WorkspaceState; generation: number }) => {
      if (!live || (settled?.state === request.state && settled.generation === request.generation) || !remoteReady() || !navigator.onLine) return;
      try {
        await apiFetch<void>("/api/me/workspace-session", { method: "PUT", body: JSON.stringify(request.state) });
      } catch (error) {
        if (!live || isApiError(error) && error.status >= 500) return;
        if (isApiError(error) ? isSameSystemApiDefect(error) : !isAbortError(error)) setDefect({ error });
      }
      settled = request;
    });
    const save = latestWrite(async (pressed: boolean) => {
      if (!live) return;
      const state = store.value().state;
      if (browserLifetime !== undefined && admitted !== state) {
        setFailure(previous => previous ? { ...previous, busy: true } : null);
        try { await saveBrowserWorkspace(account.accountId, browserLifetime, state); }
        catch {
          if (!live) return;
          setFailure(previous => ({ retry: () => events.flush(true), busy: false,
            attempt: previous === null ? 0 : pressed ? previous.attempt + 1 : previous.attempt }));
          return;
        }
        if (!live) return;
      }
      admitted = state;
      setFailure(null);
      void mirror({ state, generation });
    });
    const events = watchWorkspaceSaves(store, true, save);
    const unsubscribe = subscribeAdmission(() => {
      const current = remoteGeneration();
      if (generation === current) return;
      generation = current;
      events.flush();
    });
    return () => { live = false; events.close(); unsubscribe(); };
  }, [account.accountId, browserLifetime, store]);
  return <>{nativeFailure}{failure ? <Hold id="workspace-session" attempt={failure.attempt}
    line={{ fact: "workspace changes aren’t saved on this device.", reason: "this tab still has them." }}
    verbs={[{ label: "retry", commandKey: "retry workspace save", run: failure.retry, busy: failure.busy }]} /> : null}</>;
}
