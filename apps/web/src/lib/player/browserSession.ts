/** The Web Lock holder journals absolute, revision-bound queue commands before exposing
 * their local result. A retry uses the original device binding and terminal effect. */
import type { AuthoredStore } from "@nexus/authored/types";
import { apiFetch, isApiError, isSameSystemApiDefect, requestWithDeadline, type ApiError } from "@/lib/api/client";
import type { Schema } from "@/lib/api/wire";
import { updateDeviceWork } from "@/lib/authored/deviceWork";
import { remoteReady } from "@/lib/native/admission";
import { QueueCommandError, type QueueRequest, type QueueState } from "./queue";

type Session = Schema<"BrowserSessionOut">;
type Put = Schema<"PutPlaybackSessionRequest">;
export type QueueTerminal = Schema<"TerminalEnd">;
export type QueueSavePhase = "Ready" | "Preparing" | "Saving" | "Uncertain" | "Unavailable";
type Sample = Schema<"ListeningIn">;
type Observation = Schema<"EpisodeConsumptionObservation">;
interface Place { sample: Sample; overrideRevision: number | null; }
type Command = {kind:"queue"; key:string; body:Put} | {kind:"place";key:string;mediaId:string;body:Sample};
interface QueueJournal {
  binding: string;
  observed:boolean;
  head: Session | null;
  previous: QueueState | null;
  commands: Command[];
  places: Record<string, Place>;
  refused: boolean;
  uncertainEnd: boolean;
}

const available = () => remoteReady() && navigator.onLine !== false;
export function createBrowserSession(_accountId: string, changed: () => void, store: AuthoredStore) {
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
        await edit(old => {
          if (old?.commands[0]?.key !== item.key) return null;
          const commands = old.commands.slice(1);
          if (item.kind === "place" && "media_id" in data) {
            const held = old.places[item.mediaId];
            const places = held?.sample.expected_reset_epoch === data.state.reset_epoch
              ? {...old.places,[item.mediaId]:{...held,overrideRevision:data.state.consumption_override_revision}} : old.places;
            return {...old,places,commands};
          }
          if (!("revision" in data)) throw new Error("invalid playback receipt");
          const next = commands.find(c => c.kind === "queue");
          // A newer local command was captured against the predicted predecessor.
          // A mismatching receipt fences it; never relabel its expected revision.
          return {...old,commands,head:next ? old.head : data,observed:true,uncertainEnd:false,
            refused:next !== undefined && next.body.expected_revision !== data.revision};
        });
        if (journal.refused) return;
      } catch (error) {
        if (signal.aborted) return;
        if (!isApiError(error) || isSameSystemApiDefect(error)) throw error;
        if (item.kind === "place" && error.code === "E_STALE_LISTENING_REVISION" && error.details?.current) {
          const {state} = error.details.current as Observation;
          await edit(old => {
            if (old?.commands[0]?.key !== item.key) return null;
            const place = {sample:{...item.body,position_ms:state.position_ms ?? 0,expected_reset_epoch:state.reset_epoch},
              overrideRevision:state.consumption_override_revision};
            const commands = old.commands.filter(c => !(c.kind === "place" && c.mediaId === item.mediaId && c.body.expected_reset_epoch === item.body.expected_reset_epoch));
            return {...old,commands,places:{...old.places,[item.mediaId]:place}};
          });
          window.dispatchEvent(new CustomEvent("nexus:listening-reset", {detail:{mediaId:item.mediaId,state}}));
          continue;
        }
        const refused = [400,404,409,422].includes(error.status);
        await edit(old => old?.commands[0]?.key === item.key ? {...old,refused,
          uncertainEnd:old.uncertainEnd || item.kind === "queue" && item.body.terminal !== null} : null);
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
      const result = await edit(old => old ? null : {binding,head,observed:!prior,commands:[],places:{},previous:null,uncertainEnd:false,refused:false});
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
      let places = old.places;
      if (terminal) {
        const ended = state.entries.find(entry=>entry.id===terminal.ended_entry_id);
        if (!ended) throw new QueueCommandError("Changed");
        places = {...places,[ended.media_id]:{sample:{...terminal.terminal_listening,position_ms:0},overrideRevision:terminal.expected_override_revision}};
      }
      return {...old,head,places,previous:replacement && old.head?.state.entries.length ? old.head.state : null,
        commands:[...old.commands,{kind:"queue",key:crypto.randomUUID(),body}]};
    });
    void send();
    return result!.head;
  }
  const phase = (): QueueSavePhase => journal?.refused || journal?.uncertainEnd ? "Uncertain" : preparing ? "Preparing" : "Ready";
  return {
    snapshot: () => ({saved:journal?.head ?? null,known:journal !== null,phase:phase(),unread,
      canRestore:journal?.previous != null,unanswered:journal?.uncertainEnd || journal?.refused ? 1 : 0}),
    read, save,
    place(mediaId:string) { return journal?.places[mediaId]; },
    async checkpoint(mediaId:string, sample:Sample, overrideRevision:number|null) {
      if (!journal) await read();
      const result = await edit(old => {
        if (!old) throw new Error("playback queue has no device binding");
        const previous = old.places[mediaId];
        const place = {sample,overrideRevision:previous?.sample.expected_reset_epoch === sample.expected_reset_epoch
          ? previous.overrideRevision : overrideRevision};
        const commands = [...old.commands];
        const tail = commands.at(-1);
        // A retained first command may already have been sent. Never replace it.
        if (commands.length > 1 && tail?.kind === "place" && tail.mediaId === mediaId) commands.pop();
        commands.push({kind:"place",key:crypto.randomUUID(),mediaId,body:sample});
        return {...old,commands,places:{...old.places,[mediaId]:place}};
      });
      void send();
      return result!.places[mediaId];
    },
    async check() { if (!journal) return read(); if (journal.commands.length) await send(true); else await refreshHead(); return journal.head; },
    async restore(request: QueueRequest) {
      if (journal?.head?.state.queue_id !== request.queue_id || journal.head.revision !== request.expected_revision || !journal.previous)
        throw new QueueCommandError("Changed");
      return save({...journal.previous,queue_id:crypto.randomUUID()});
    },
    preparing(on: boolean) { preparing=on; changed(); },
    uncertain: () => Boolean(journal?.refused || journal?.uncertainEnd),
    close() { clearTimeout(retry); lifetime.abort(); },
  };
}
