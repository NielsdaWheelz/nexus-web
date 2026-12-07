/** The Web Lock holder journals absolute, revision-bound queue commands before exposing
 * their local result. A retry uses the original device binding and terminal effect. */
import type { AuthoredStore } from "@nexus/authored/types";
import { apiFetch, isApiError, isSameSystemApiDefect, requestWithDeadline, type ApiError } from "@/lib/api/client";
import type { Schema } from "@/lib/api/wire";
import type { PendingPlace } from "./resume";
import { publishChange } from "@/lib/api/changes";
import { updateDeviceWork } from "@/lib/authored/deviceWork";
import { remoteReady } from "@/lib/native/admission";
import { QueueCommandError, type QueueRequest, type QueueState } from "./queue";

type Session = Schema<"BrowserSessionOut">;
type Put = Schema<"PutPlaybackSessionRequest">;
export type QueueTerminal = Schema<"TerminalEnd">;
export type QueueSavePhase = "Ready" | "Preparing" | "Saving" | "Uncertain" | "Unavailable";
type Sample = Schema<"ListeningIn">;
type Observation = Schema<"EpisodeConsumptionObservation">;
type Command =
  | { kind: "queue"; key: string; body: Put }
  | { kind: "place"; key: string; mediaId: string; body: Sample };
type SettlingEnd = { key: string; terminal: QueueTerminal };
interface QueueJournal {
  binding: string;
  observed:boolean;
  head: Session | null;
  previous: QueueState | null;
  commands: Command[];
  observations: Record<string, Observation>;
  settlingEnds: Record<string, SettlingEnd>;
  refused: boolean;
  uncertainEnd: boolean;
}

const available = () => remoteReady() && navigator.onLine !== false;
const endedMedia = (command: Put) => command.terminal === null ? undefined
  : command.state.entries.find(entry => entry.id === command.terminal?.ended_entry_id)?.media_id;

export function createBrowserSession(
  store: AuthoredStore,
  changed: () => void,
  observed: (observation: Observation) => void,
  writeOutcome: (mediaId: string, failure: ApiError | null) => void,
  endSettled: (mediaId: string) => void,
) {
  let journal: QueueJournal | null = null;
  let unread: ApiError | null = null;
  let preparing = false;
  let lifetime = new AbortController();
  let flight: Promise<void> | null = null;
  // Order local commits and their notifications. Network IO never occupies this lane.
  let commits = Promise.resolve();
  let retry:ReturnType<typeof setTimeout> | undefined;
  let retryDelay = 0;
  function edit(update: (old: QueueJournal | null) => QueueJournal | null) {
    const result = commits.then(async () => {
      const value = await updateDeviceWork<QueueJournal>(store, "playback", "queue", old => {
        const next = update(old);
        return next ? {value:next,status:next.refused ? "blocked" : next.commands.length ? "pending" : "clean"} : null;
      });
      journal = value;
      changed();
      return value;
    });
    commits = result.then(() => {}, () => {});
    return result;
  }
  function adopt(old: QueueJournal, observation: Observation, readAfterEnd?: string) {
    const { media_id: media, state, consumption_revision: revision } = observation;
    const prior = old.observations[media];
    if (prior !== undefined && BigInt(prior.consumption_revision) > BigInt(revision)) return old;
    const settlingEnds = { ...old.settlingEnds };
    const ending = settlingEnds[media];
    if (ending !== undefined &&
        (ending.key === readAfterEnd || ending.terminal.terminal_listening.expected_reset_epoch < state.reset_epoch))
      delete settlingEnds[media];
    const commands = old.commands.filter(command => command.kind !== "place" || command.mediaId !== media ||
      command.body.expected_reset_epoch >= state.reset_epoch);
    return { ...old, settlingEnds, commands, refused: old.refused && old.commands[0] === commands[0],
      observations: { ...old.observations, [media]: observation } };
  }

  async function observe(observation: Observation, readAfterEnd?: string) {
    const signal = lifetime.signal;
    const result = await edit(old => old === null || signal.aborted ? null : adopt(old, observation, readAfterEnd));
    const newest = result?.observations[observation.media_id];
    if (!signal.aborted && newest !== undefined) observed(newest);
    return newest;
  }

  async function drain(signal: AbortSignal) {
    while (!signal.aborted && available() && journal?.commands.length) {
      const item = journal.commands[0];
      const path = item.kind === "place"
        ? `/api/media/${item.mediaId}/listening-state?binding=${journal.binding}` as const
        : `/api/me/playback-session?binding=${journal.binding}` as const;
      try {
        const {data} = await requestWithDeadline({signal,timeoutMs:5000, request: s =>
          apiFetch<{data:Session|Observation}>(path, {method:"PUT",signal:s,body:JSON.stringify(item.body)})});
        if (signal.aborted) return;
        if (item.kind === "place") {
          if (!("media_id" in data) || data.media_id !== item.mediaId) throw new Error("invalid listening receipt");
          const result = await edit(old => {
            if (old === null || signal.aborted) return null;
            const accepted = old.commands[0]?.key === item.key
              ? { ...old, commands: old.commands.slice(1), refused: false } : old;
            return adopt(accepted, data);
          });
          const newest = result?.observations[item.mediaId];
          if (!signal.aborted && newest !== undefined) {
            observed(newest);
            writeOutcome(item.mediaId, null);
            publishChange("Consumption");
          }
          continue;
        }
        if (!("revision" in data)) throw new Error("invalid playback receipt");
        const ended = endedMedia(item.body);
        await edit(old => {
          if (old?.commands[0]?.key !== item.key || signal.aborted) return null;
          const commands = old.commands.slice(1);
          const next = commands.find(c => c.kind === "queue");
          const terminal = item.body.terminal;
          const settlingEnds = terminal === null || ended === undefined ? old.settlingEnds
            : { ...old.settlingEnds, [ended]: { key: item.key, terminal } };
          // A newer local command was captured against the predicted predecessor.
          // A mismatching receipt fences it; never relabel its expected revision.
          return {...old,commands,settlingEnds,head:next ? old.head : data,observed:true,uncertainEnd:false,
            refused:next !== undefined && next.body.expected_revision !== data.revision};
        });
        if (ended !== undefined && !signal.aborted) endSettled(ended);
        if (journal?.refused) return;
      } catch (error) {
        if (signal.aborted) return;
        if (!isApiError(error) || isSameSystemApiDefect(error)) throw error;
        if (item.kind === "place" && error.code === "E_STALE_LISTENING_REVISION" && error.details?.current) {
          // justify-type-assertion: the stale-listening route carries the canonical observation.
          const observation = error.details.current as Observation;
          if (observation.media_id !== item.mediaId) throw new Error("invalid listening refusal");
          const result = await edit(old => old === null || signal.aborted ? null : adopt(old, observation));
          const newest = result?.observations[item.mediaId];
          if (!signal.aborted && newest !== undefined) {
            observed(newest);
            writeOutcome(item.mediaId, null);
          }
          continue;
        }
        const refused = [400,401,403,404,409,410,422].includes(error.status);
        await edit(old => !signal.aborted && old?.commands[0]?.key === item.key ? {...old,refused,
          uncertainEnd:old.uncertainEnd || item.kind === "queue" && item.body.terminal !== null} : null);
        if (refused && item.kind === "place" && !signal.aborted) writeOutcome(item.mediaId, error);
        return;
      }
    }
  }
  function send(explicit=false) {
    if (!flight && available() && journal?.commands.length && !lifetime.signal.aborted && (explicit || !journal.refused)) {
      clearTimeout(retry);
      const signal = lifetime.signal;
      flight = drain(signal).finally(() => {
        flight = null;
        if (!signal.aborted && journal?.commands.length && !journal.refused && available()) {
          retryDelay = Math.min(60_000, Math.max(2_000,retryDelay*2));
          retry = setTimeout(() => void send(),retryDelay);
        } else retryDelay=0;
      });
    }
    return flight ?? Promise.resolve();
  }
  async function refreshHead() {
    const before = journal;
    if (!before || before.commands.length || !available()) return;
    const signal = lifetime.signal;
    const {data:head} = await apiFetch<{data:Session|null}>(`/api/me/playback-session?binding=${before.binding}`,{signal});
    if (signal.aborted) return;
    await edit(old => old?.binding === before.binding && !old.commands.length && old.head?.revision === before.head?.revision &&
      (!old.observed || head?.id !== old.head?.id || head?.revision !== old.head?.revision) ? {...old,head,previous:null,observed:true} : null);
  }
  async function read() {
    lifetime = lifetime.signal.aborted ? new AbortController() : lifetime;
    await edit(() => null);
    if (journal) {
      if (journal.observations === undefined || journal.settlingEnds === undefined)
        throw new Error("playback journal has not been prepared for the current release");
      if (journal.commands.length) {if (!journal.refused) void send();}
      else void refreshHead().catch(error => { if (!lifetime.signal.aborted && !isApiError(error)) throw error; });
      return journal.head;
    }
    const signal = lifetime.signal;
    try {
      const [prior] = await store.deviceRows("activity_device",{key:"binding"});
      const binding:string = prior ? JSON.parse(prior.body) : (await requestWithDeadline({
        signal,timeoutMs:5000,request:s=>apiFetch<{data:string}>("/api/consumption/activity/device",{signal:s})})).data;
      // Re-enter immediately with a locally known binding. The first absolute creation
      // will compare against absence. A conflicting server queue can never be overwritten.
      const head = prior ? null : (await requestWithDeadline({signal,timeoutMs:5000,request:s=>
        apiFetch<{data:Session|null}>(`/api/me/playback-session?binding=${binding}`,{signal:s})})).data;
      if (signal.aborted) throw signal.reason;
      unread = null;
      const result = await edit(old => old ? null : {binding,head,observed:!prior,commands:[],observations:{},settlingEnds:{},previous:null,uncertainEnd:false,refused:false});
      if (prior) void refreshHead().catch(error=>{if (!signal.aborted && !isApiError(error)) throw error;});
      return result!.head;
    } catch(error) {
      if (isApiError(error)) {unread=error; changed();}
      throw error;
    }
  }
  async function save(state: QueueState, terminal: QueueTerminal | null = null, replacement = false) {
    if (!journal) await read();
    const expected = journal!.head;
    const result = await edit(old => {
      if (!old || old.head?.id !== expected?.id || old.head?.revision !== expected?.revision)
        throw new QueueCommandError("Changed");
      if (old.refused || old.uncertainEnd) throw new QueueCommandError("Unsettled");
      if (!terminal && JSON.stringify(old.head?.state) === JSON.stringify(state)) return null;
      const id = old.head?.id ?? crypto.randomUUID();
      const body: Put = {id,expected_revision:old.head?.revision ?? null,state,terminal};
      const head: Session = {id,revision:String(BigInt(old.head?.revision ?? "0") + 1n),state};
      if (terminal !== null && endedMedia(body) === undefined) throw new QueueCommandError("Changed");
      return {...old,head,previous:replacement && old.head?.state.entries.length ? old.head.state : null,
        commands:[...old.commands,{kind:"queue",key:crypto.randomUUID(),body}]};
    });
    void send();
    return result!.head;
  }
  const phase = (): QueueSavePhase => journal?.refused || journal?.uncertainEnd ? "Uncertain" : preparing ? "Preparing" : "Ready";
  return {
    snapshot: () => ({saved:journal?.head ?? null,known:journal !== null,phase:phase(),unread,
      canRestore:journal?.previous != null,unanswered:journal?.uncertainEnd || journal?.refused ? 1 : 0}),
    read, save, observe,
    observation: (mediaId: string) => journal?.observations[mediaId],
    settlingEnd: (mediaId: string) => journal?.settlingEnds[mediaId]?.key,
    pending(mediaId: string): PendingPlace[] {
      if (journal === null) return [];
      const pending: PendingPlace[] = [];
      const addTerminal = ({ terminal_listening: sample, expected_override_revision: override_revision }: QueueTerminal) => {
        pending.push({ position_ms: sample.position_ms, duration_ms: sample.duration_ms ?? undefined, reset_epoch: sample.expected_reset_epoch,
          kind: { kind: "Terminal", override_revision: override_revision ?? undefined } });
      };
      const ending = journal.settlingEnds[mediaId];
      if (ending !== undefined) addTerminal(ending.terminal);
      for (const item of journal.commands) {
        if (item.kind === "place" && item.mediaId === mediaId) {
          const sample = item.body;
          pending.push({ position_ms: sample.position_ms, duration_ms: sample.duration_ms ?? undefined, reset_epoch: sample.expected_reset_epoch,
            kind: { kind: "Sample" } });
        } else if (item.kind === "queue" && item.body.terminal !== null && endedMedia(item.body) === mediaId) addTerminal(item.body.terminal);
      }
      return pending;
    },
    async checkpoint(mediaId: string, sample: Sample) {
      const signal = lifetime.signal;
      await edit(old => {
        if (signal.aborted) return null;
        if (!old) throw new Error("playback queue has no device binding");
        if ((old.observations[mediaId]?.state.reset_epoch ?? 0) > sample.expected_reset_epoch) return null;
        const commands = [...old.commands];
        const tail = commands.at(-1);
        // Keep the original possible in-flight request and any earlier completion crossing.
        if (commands.length > 1 && tail?.kind === "place" && tail.mediaId === mediaId &&
            tail.body.expected_reset_epoch === sample.expected_reset_epoch && tail.body.duration_ms === sample.duration_ms &&
            tail.body.episode_playback_rate === sample.episode_playback_rate && tail.body.position_ms <= sample.position_ms)
          commands.pop();
        commands.push({ kind: "place", key: crypto.randomUUID(), mediaId, body: sample });
        return {...old,commands};
      });
      void send();
    },
    async check() { if (!journal) return read(); if (journal.commands.length) await send(true); else await refreshHead(); return journal.head; },
    async restore(request: QueueRequest) {
      if (journal?.head?.state.queue_id !== request.queue_id || journal.head.revision !== request.expected_revision || !journal.previous)
        throw new QueueCommandError("Changed");
      return save({...journal.previous,queue_id:crypto.randomUUID()});
    },
    preparing(on: boolean) { preparing=on; changed(); },
    uncertain: () => Boolean(journal?.refused || journal?.uncertainEnd),
    close() { clearTimeout(retry); lifetime.abort(); return commits; },
  };
}
