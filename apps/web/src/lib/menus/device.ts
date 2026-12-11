import { busyActionIds, type useActionRuntime } from "@/lib/actions/ResourceActionsProvider";
import { admissionReason } from "@/lib/actions/command";
import { isStaleBuild } from "@/lib/api/client";
import { lecternControl, lecternMembershipIntent } from "@/lib/lectern/lectern";
import { remoteAdmission } from "@/lib/native/admission";
import { playbackPhaseFor, queueBlock } from "@/lib/player/playerRuntime";

const playbackVerb = { Idle: "Play", Playing: "Pause", Buffering: "Pause", Ended: "Replay", Paused: "Resume" } as const;

export type Device = ReturnType<typeof deviceFor>;

/** Capture one synchronous projection's facts. Each noun supplies its own command address. */
export function deviceFor({ ctx, busy }: ReturnType<typeof useActionRuntime>, activity = busy.keys()) {
  const { online, remedy, player, pins, consumptionUndoItems: undo } = ctx;
  const { read, revision, collectionPending, itemsById, receipts, pending } = ctx.lectern;
  const { rows, loading, available } = pins;
  const admission = remoteAdmission();
  const pendingAdmission = ctx.admissions.readPending();
  return {
    online, admissionReason: online ? undefined : admissionReason(), undo, pins: { rows, loading, available },
    busy: (ref: string) => busyActionIds(activity, ref),
    lectern: (id: string, busy: boolean) => lecternControl({ read, revision, pending: pending.get(id), collectionPending,
      intent: lecternMembershipIntent(read, receipts.get(id), itemsById.has(id)), blocked: null, busy, online, admission }),
    media(id: string) {
      const refresh = pendingAdmission("SourceRefresh", id);
      return {
        playback: playbackVerb[playbackPhaseFor(player, id)],
        queue: player.queue.header, queueReason: queueBlock(player.queue, player.state, "Queue")?.reason,
        refresh: isStaleBuild(refresh?.error) ? { kind: "Reload", canReload: remedy === "Reload" } as const : refresh,
      };
    },
  } as const;
}
