"use client";
// The one device save loop. Only canonical navigation is serialized. A lost
// commit answer is reconciled against durable bytes before another write.
import { useEffect, useState } from "react";
import { Hold } from "@/components/feedback/Feedback";
import type { WorkspaceStore } from "@/lib/workspace/store";
import { watchWorkspaceSaves } from "@/lib/workspace/saveEvents";
import type { WorkspaceState } from "@/lib/workspace/model";
import { readDeviceStartup, saveDeviceWorkspace } from "./client";

export function useDeviceWorkspaceSave(store: WorkspaceStore, local: { initial: WorkspaceState; revision: { current: string } } | null) {
  const [failure, setFailure] = useState<{ retry: () => void; busy: boolean; attempt: number } | null>(null);
  const initial = local?.initial;
  const revision = local?.revision;
  useEffect(() => {
    if (!initial || !revision) return;
    let live = true;
    let saved = JSON.stringify(initial);
    let sending = false;
    let queued = false;
    const save = async () => {
      if (!live) return;
      if (sending) { queued = true; return; }
      const state = store.value().state;
      const desired = JSON.stringify(state);
      if (desired === saved) return;
      sending = true;
      setFailure(previous => previous ? { ...previous, busy: true } : null);
      try {
        try {
          revision.current = await saveDeviceWorkspace(state, revision.current);
        } catch (error) {
          const committed = (await readDeviceStartup())?.binding;
          if (!committed) throw error;
          revision.current = committed.workspace_revision;
          if (JSON.stringify(committed.workspace) !== desired) throw error;
        }
        saved = desired;
        if (live) setFailure(null);
      } catch {
        if (live) setFailure(previous => ({ retry: () => events.flush(true), busy: false, attempt: previous === null ? 0 : previous.attempt + 1 }));
      } finally {
        sending = false;
        if (live && queued) { queued = false; if (JSON.stringify(store.value().state) !== desired) events.flush(); }
      }
    };
    const events = watchWorkspaceSaves(store, JSON.stringify(store.value().state) !== saved, save);
    return () => { live = false; events.close(); };
  }, [initial, revision, store]);
  // The device still holds its last committed workspace, so reopening may restore that one.
  return failure ? <Hold id="device-workspace-save" attempt={failure.attempt} line={{ fact: "couldn’t save your workspace on this device.", reason: "reopening may restore an earlier one." }}
    verbs={[{ label: "retry", commandKey: "RetryWorkspaceSave", run: failure.retry, busy: failure.busy }]} /> : null;
}
