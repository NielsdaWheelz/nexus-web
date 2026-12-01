"use client";

/**
 * The browser's audio engine: one `<audio>` element, the episode's listening writer, its
 * activity observer, the media session and terminal listening capture.
 *
 * Listening writes are fenced by the reset epoch alone, so they are idempotent samples: one
 * flight at a time carrying the newest sample, at once on pause, seek and rate, every 15 s while
 * playing, and with `keepalive` on pagehide. A typed stale epoch adopts the server's position.
 * Only the attached episode samples the element; a detached one sends what it already holds.
 * Command preparation holds only acknowledged/superseded progress; failure releases the hold
 * and retains the sample as `Unsaved`, which holds a resume and a timed play until the sample is
 * stored, by the tick, `online` or a press. A refused write is `Unsaved` too, but stands beside
 * playing audio: it gates neither a seek nor a resume, and only a press resends it. `retry` sends
 * the sample, or rereads a fence's place, and leaves the element alone; `play` sends it and plays.
 * A press over a fence rereads first: a place that still couldn't load is `Unread`, whose own line
 * answers the press. A failed element is `playbackFailed` alone; `play` reloads it.
 *
 * "News" is a sample the server may not have: playing, seeking, a write in flight or failed.
 * Without news this device's position is no newer than the server's, so a play asks the server
 * (another device may have moved or reset it) and an unload writes nothing.
 * A revision-bound queue toggle instead resumes its exact loaded subject in place;
 * it checks local progress fences but neither rereads a descriptor nor reloads audio.
 * Natural end reports its real terminal sample to the queue command owner. The engine never
 * chooses a successor; durable queue advancement precedes the next load.
 * A paused seek to the end is an ordinary seek, never a natural end: nothing was heard, so it
 * samples like any seek, moves no cursor, and rests at Ended until the next play replays it. The
 * engine holds that rest itself, because the element cannot: paused, chromium fires no `ended`,
 * and a table-of-contents seek can grow `duration` past the target.
 * Each installation/reload owns a fresh playback subject. A seek validates that occurrence
 * immediately before changing the element; deferred metadata work keeps the load generation
 * and applies the latest seek target, so an explicit seek outranks the initial resume point.
 * An explicit installation time overrides the outgoing episode's newer resume sample.
 */

import { ProgressPreparationError } from "@/lib/consumption/progressFence";
import { ApiError, isApiError } from "@/lib/api/client";
import { QueueCommandError } from "@/lib/player/queue";
import type { Schema } from "@/lib/api/wire";
import { handleUnauthenticatedApiError } from "@/lib/auth/UnauthenticatedApiBoundary";
import type { DownloadedAudio } from "./downloadedEpisode";
import { remoteAttemptAllowed } from "@/lib/native/admission";
import {
  registerActivityObserver,
  type ActivityObservation,
  type ActivityObserver,
} from "@/lib/consumption/capture";
import { publishChange } from "@/lib/api/changes";
import { buildMediaImageProxySrc } from "@/lib/media/imageProxy";
import {
  IDLE_ENGINE_STATE,
  PLAYER_CHANGED,
  PLAYER_SKIP_BACK_MS,
  PLAYER_SKIP_FORWARD_MS,
  type Engine,
  type EngineState,
  type PlaceTrouble,
  type PlayerDescriptor,
  type PlayerCommands,
} from "@/lib/player/playerRuntime";

type ListeningIn = Schema<"ListeningIn">;
/** The listening fences a descriptor or a refused write's canonical observation supplies. */
type ListeningPosition = Pick<PlayerDescriptor, "position_ms" | "reset_epoch" | "consumption_override_revision">;

export interface BrowserEngineDeps {
  open(mediaId:string):Promise<DownloadedAudio|null>;
  checkpoint(mediaId:string, sample:ListeningIn, revision:number|null):Promise<{overrideRevision:number|null}>;
  terminal(input: { readonly mediaId: string; readonly subject: string; readonly advance: boolean; readonly body: Promise<Schema<"NaturalEndIn">> }): Promise<void>;
  /** The server's descriptor now; null when it does not answer in time. */
  fresh(mediaId: string): Promise<PlayerDescriptor | null>;
  deviceClass(): ActivityObservation["deviceClass"];
  commands(): PlayerCommands | null;
  onFailure(error: unknown): void;
  onExplicitPlayback(state: EngineState): void;
}

const WRITE_EVERY_MS = 15_000;
const LAST_WRITE_BOUND_MS = 2_000;

interface Episode {
  local:DownloadedAudio|null;
  readonly descriptor: PlayerDescriptor;
  resetEpoch: number;
  overrideRevision: number | null; // the natural-end fence
  ratePinned: boolean;
  queued: ListeningIn | null; // the newest sample not yet sent
  writing: Promise<void> | null;
  stopped: boolean; // 404 or a refused body: write no more
  observer: ActivityObserver | null;
  fenced: boolean;
  active: boolean; // a play or explicit seek, never an authority installation
  restsAtEnd: boolean; // a paused seek reached the end, and no seek or play has moved it since
}

export function createBrowserEngine(deps: BrowserEngineDeps): Engine {
  const audio = document.createElement("audio");
  audio.preload = "auto";
  audio.preservesPitch = true;
  audio.hidden = true;
  audio.setAttribute("aria-label", "Media player audio");
  document.body.append(audio);
  const listeners = new Set<() => void>();
  let state: EngineState = IDLE_ENGINE_STATE;
  let episode: Episode | null = null;
  let generation = 0; // a load or dismiss retires everything the previous source started
  let metadataPositionMs = 0;
  let pendingSeek: (() => void) | null = null;
  let advanceAllowed = false;
  let asked = 0; // the latest play or pause: a resume awaiting the server yields to a newer one
  let positionStateAt = 0;
  let troubles = 0; // keys each place trouble, so one after a retry is a new one
  const trouble = (kind: PlaceTrouble["kind"]): PlaceTrouble => ({ kind, attempt: ++troubles });

  const set = (patch: Partial<EngineState>) => {
    state = { ...state, ...patch };
    for (const listener of listeners) listener();
  };
  const ms = (seconds: number) =>
    Number.isFinite(seconds) ? Math.floor(seconds * 1000) : 0;
  const atEnd = () => audio.ended || episode?.restsAtEnd === true;
  /** A natural end's terminal settle carries its last sample, so nothing samples it again. A rest
   * has no terminal; its sample is an ordinary one. */
  const endedNaturally = (current: Episode) => audio.ended && !current.restsAtEnd;
  const phase = (): EngineState["phase"] =>
    atEnd()
      ? "Ended"
      : audio.paused
        ? "Paused"
        : audio.readyState < 3
          ? "Buffering"
          : "Playing";
  const durationMs = () =>
    ms(audio.duration) ||
    (episode?.descriptor.duration_ms != null
      ? episode.descriptor.duration_ms
      : 0);

  /** A fence's drain left this sample unsent: a resume would move a place the server lacks. */
  const unsentDrain = (current: Episode) => state.error?.kind === "Unsaved" && !current.stopped;

  // ---- listening ----
  /** The attached episode's sample, read from the element. */
  const listening = (current: Episode): ListeningIn => {
    const duration = durationMs();
    const positionMs = Math.min(ms(audio.currentTime), duration || Infinity);
    return {
      position_ms: positionMs,
      duration_ms: duration > 0 ? duration : null,
      episode_playback_rate: current.ratePinned
        ? audio.playbackRate
        : null,
      expected_reset_epoch: current.resetEpoch,
    };
  };
  const news = (current: Episode) =>
    !endedNaturally(current) &&
    (!audio.paused ||
      audio.seeking ||
      current.writing !== null ||
      !state.synced);

  /** Queues the attached episode's sample (a detached one is never sampled again) and sends
   * the queue: one flight at a time, each carrying the newest queued sample. */
  const write = (current: Episode | null = episode): Promise<void> => {
    if (current === null || current.stopped || current.fenced || !current.active)
      return current?.writing ?? Promise.resolve();
    if (current === episode && !endedNaturally(current))
      current.queued = listening(current);
    if (current.writing === null && current.queued !== null)
      current.writing = send(current);
    return current.writing ?? Promise.resolve();
  };
  const send = async (current: Episode) => {
    try {
      for (let body = current.queued; body !== null; body = current.queued) {
        current.queued = null;
        try {
          const receipt = await deps.checkpoint(current.descriptor.media_id,body,current.overrideRevision);
          current.overrideRevision = receipt.overrideRevision;
          // A drain's unsent place is stored now, so its line goes.
          if (current === episode) set(unsentDrain(current) ? { synced: true, error: null } : { synced: true });
          publishChange("Consumption");
        } catch (error) {
          current.queued ??= body;
          if (current === episode) set({ synced: false });
          if (handleUnauthenticatedApiError(error)) return;
          const status = isApiError(error) ? error.status : 0;
          if (isApiError(error) && error.code === "E_STALE_LISTENING_REVISION") {
            // The listening was reset elsewhere: the reset wins, so take its position and epoch.
            // justify-type-assertion: this typed refusal carries the route's canonical observation.
            const { state: server } = error.details?.current as Schema<"EpisodeConsumptionObservation">;
            current.queued = null; // sampled under the old epoch
            adoptInto(current, { position_ms: server.position_ms ?? 0, reset_epoch: server.reset_epoch,
              consumption_override_revision: server.consumption_override_revision });
          } else if (status === 0 || status >= 500 || !remoteAttemptAllowed()) {
            // The attached episode retries on the tick or `online`, unsent while admission refuses.
            return;
          } else {
            // Standing error keeps the sample for an explicit `retry` or `play`, which sends it.
            current.stopped = true;
            if (current === episode) set({ error: trouble("Unsaved") });
            console.warn("listening_write_refused", { status });
            return;
          }
        }
      }
    } finally {
      current.writing = null;
    }
  };

  /** An explicit press over a stopped write: the line goes and the sample sends. */
  const resend = (current: Episode) => {
    current.stopped = false;
    set({ error: null });
    void write(current);
  };

  const adoptInto = (
    target: Episode,
    position: ListeningPosition,
  ) => {
    const {
      position_ms: positionMs,
      reset_epoch: resetEpoch,
      consumption_override_revision: consumptionOverrideRevision,
    } = position;
    target.resetEpoch = resetEpoch;
    target.overrideRevision = consumptionOverrideRevision;
    target.active = false;
    target.restsAtEnd = false;
    if (target !== episode) return;
    audio.pause();
    metadataPositionMs = positionMs;
    audio.currentTime = positionMs / 1000;
    set({ synced: true, positionMs });
  };

  /** Detaches the episode, its last sample taken now if it has news (without news, writing it
   * again would undo a position another device wrote since). Its writes are awaited for at most
   * 2 s, so a dead network cannot hold the next play. */
  const closeEpisode = async () => {
    const current = episode;
    if (current !== null && news(current)) void write(current);
    episode = null;
    audio.pause();
    if (current === null) return;
    current.observer?.close();
    current.observer = null;
    current.local?.lease.release();
    await Promise.race([
      current.writing,
      new Promise((resolve) => setTimeout(resolve, LAST_WRITE_BOUND_MS)),
    ]);
  };

  // ---- activity ----
  const observation = (eligible: boolean): ActivityObservation => {
    const duration = durationMs();
    const positionMs = ms(audio.currentTime);
    return {
      deviceClass: deps.deviceClass(),
      eligible,
      measurement: {
        progress: duration > 0 ? Math.min(1, positionMs / duration) : undefined,
        mediaPositionMs: positionMs,
      },
    };
  };
  const observe = (current: Episode, eligible: boolean) =>
    current.observer?.observe(observation(eligible));

  // ---- natural end ----
  const terminalBody = async (current: Episode, terminalListening: ListeningIn): Promise<Schema<"NaturalEndIn">> => {
    await current.writing;
    if (!current.local && !state.synced) {
      const fresh = await deps.fresh(current.descriptor.media_id);
      if (fresh?.reset_epoch === terminalListening.expected_reset_epoch)
        current.overrideRevision = fresh.consumption_override_revision;
    }
    return { terminal_listening: terminalListening, expected_override_revision: current.overrideRevision };
  };

  // ---- media session ----
  const session =
    typeof navigator !== "undefined" ? navigator.mediaSession : undefined;
  const handlers: [MediaSessionAction, MediaSessionActionHandler][] = [
    ["play", () => deps.commands()?.resume()],
    ["pause", () => deps.commands()?.pause()],
    ["seekbackward", () => deps.commands()?.skipBy(-PLAYER_SKIP_BACK_MS)],
    ["seekforward", () => deps.commands()?.skipBy(PLAYER_SKIP_FORWARD_MS)],
    ["previoustrack", () => deps.commands()?.previous()],
    ["nexttrack", () => deps.commands()?.next()],
    [
      "seekto",
      (details) =>
        details.seekTime !== undefined &&
        deps.commands()?.seekTo({ positionMs: details.seekTime * 1000 }),
    ],
    ["stop", () => deps.commands()?.stop()],
  ];
  const showSession = () => {
    if (!session) return;
    const source = state.source;
    for (const [action, handler] of handlers) {
      try {
        session.setActionHandler(action, source === null ? null : handler);
      } catch {
        // justify-ignore-error: browsers support subsets of the actions.
      }
    }
    if (source === null) {
      session.metadata = null;
      session.playbackState = "none";
      return;
    }
    const { descriptor } = source;
    const art = episode?.local ? episode.local.art : descriptor.artwork_url !== null && buildMediaImageProxySrc(descriptor.artwork_url);
    const artist = descriptor.subtitle ?? undefined;
    session.metadata = new MediaMetadata({
      title: descriptor.title,
      artist,
      album: artist,
      artwork: art ? [{ src: art }] : [],
    });
  };
  const showPosition = (force: boolean) => {
    if (!session || Date.now() - positionStateAt < (force ? 0 : 1000)) return;
    positionStateAt = Date.now();
    try {
      session.playbackState = audio.paused ? "paused" : "playing";
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        session.setPositionState({
          duration: audio.duration,
          playbackRate: audio.playbackRate,
          position: Math.min(audio.currentTime, audio.duration),
        });
      }
    } catch {
      // justify-ignore-error: position state is advisory.
    }
  };

  // ---- element events ----
  const sync = () => {
    set({
      phase: phase(),
      positionMs: episode?.restsAtEnd ? durationMs() : ms(audio.currentTime),
      durationMs: durationMs(),
      bufferedMs: audio.buffered.length
        ? ms(audio.buffered.end(audio.buffered.length - 1))
        : 0,
      rate: audio.playbackRate,
    });
  };
  const events: Record<string, () => void> = {
    timeupdate: () => {
      sync();
      showPosition(false);
      if (episode) observe(episode, !audio.paused);
    },
    playing: () => {
      if (episode?.fenced) { audio.pause(); return; }
      sync();
      showPosition(true);
      if (episode) { episode.active = true; observe(episode, true); }
      void write();
    },
    pause: () => {
      sync();
      showPosition(true);
      if (episode) observe(episode, false);
      void write();
    },
    seeked: () => {
      sync();
      showPosition(true);
      void write();
    },
    ratechange: () => {
      sync();
      showPosition(true);
    },
    ended: () => {
      sync();
      const current = episode;
      if (current === null || current.restsAtEnd) return;
      observe(current, false);
      current.queued = null; // the settle carries the terminal sample
      const subject = state.playbackSubject;
      if (subject !== null) void deps.terminal({ mediaId: current.descriptor.media_id, subject, advance: advanceAllowed,
        body: terminalBody(current, listening(current)) }).catch(error => { set({ synced: false }); deps.onFailure(error); });
    },
    error: () => set({ playbackFailed: true }),
  };
  for (const name of [
    "progress",
    "durationchange",
    "waiting",
    "canplay",
    "play",
    "loadstart",
  ]) {
    events[name] = sync;
  }
  for (const [name, handler] of Object.entries(events))
    audio.addEventListener(name, handler);
  const cadence = window.setInterval(() => {
    if (!audio.paused || state.synced === false) void write();
  }, WRITE_EVERY_MS);
  const onPageHide = () => {
    if (episode === null || episode.stopped || episode.fenced || !episode.active || !news(episode)) return;
    void write();
  };
  const onReset = (event:Event) => {
    const {mediaId,state} = (event as CustomEvent<{mediaId:string;state:Schema<"EpisodeConsumptionState">}>).detail;
    if (episode?.descriptor.media_id === mediaId) adoptInto(episode,{position_ms:state.position_ms ?? 0,
      reset_epoch:state.reset_epoch,consumption_override_revision:state.consumption_override_revision});
  };
  window.addEventListener("nexus:listening-reset",onReset);
  const onOnline = () => void write();
  window.addEventListener("pagehide", onPageHide);
  window.addEventListener("online", onOnline);

  const seekOnceLoaded = (positionMs: number) => {
    if (pendingSeek !== null) audio.removeEventListener("loadedmetadata", pendingSeek);
    metadataPositionMs = positionMs;
    const mine = generation;
    const apply = () => {
      if (mine !== generation) return;
      pendingSeek = null;
      const duration = durationMs();
      audio.currentTime = (duration > 0 ? Math.min(metadataPositionMs, duration) : metadataPositionMs) / 1000;
    };
    pendingSeek = apply;
    audio.addEventListener("loadedmetadata", apply, { once: true });
  };

  const capturePlayback = (playing: Promise<boolean>, subject: string, mine: number, admission: number) => {
    void playing.then(accepted => {
      if (accepted && mine === generation && admission === asked && state.playbackSubject === subject && !audio.paused) deps.onExplicitPlayback(state);
    });
  };

  const engine: Extract<Engine, { readonly queue: null }> = {
    supportsSilenceSkipping: false,
    state: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    queue: null,
    async load(descriptor, play, requestedPositionMs, explicit = false) {
      const mine = ++generation;
      const local = await deps.open(descriptor.media_id);
      if (mine !== generation) { local?.lease.release(); return; }
      descriptor = local?.descriptor ?? descriptor;
      const outgoing = episode;
      if (outgoing?.descriptor.media_id === descriptor.media_id && outgoing.resetEpoch === descriptor.reset_epoch && news(outgoing)) {
        const local = listening(outgoing);
        // A rest's next play replays it, as the server's own descriptor of a finished episode does.
        descriptor = { ...descriptor, position_ms: outgoing.restsAtEnd ? 0 : local.position_ms,
          playback_rate: local.episode_playback_rate ?? descriptor.playback_rate };
      }
      if (requestedPositionMs !== null) descriptor = { ...descriptor, position_ms: requestedPositionMs };
      const {
        stream_url: streamUrl,
        playback_rate: playbackRate,
        position_ms: positionMs,
        reset_epoch: resetEpoch,
        media_id: mediaId,
      } = descriptor;
      const next: Episode = {
        descriptor, local,
        resetEpoch,
        overrideRevision: descriptor.consumption_override_revision,
        ratePinned: false,
        queued: null,
        writing: null,
        stopped: false,
        observer: null,
        fenced: false,
        active: false,
        restsAtEnd: false,
      };
      // Retire the current source and play this one, unless a later start wins the close.
      asked += 1;
      advanceAllowed = false;
      const admission = asked;
      set({ playbackSubject: null });
      await closeEpisode();
      if (mine !== generation || admission !== asked) {local?.lease.release(); return;}
      episode = next;
      advanceAllowed = play;
      audio.src = local?.stream ?? streamUrl;
      audio.defaultPlaybackRate = playbackRate;
      audio.playbackRate = playbackRate;
      seekOnceLoaded(positionMs);
      set({
        error: null,
        playbackFailed: false,
        synced: true,
        positionMs,
        durationMs: 0,
        bufferedMs: 0,
        rate: playbackRate,
      });
      const playing = play ? audio.play().then(() => true, () => { sync(); return false; }) : null;
      if (outgoing?.descriptor.media_id === mediaId && outgoing.resetEpoch === next.resetEpoch &&
          (outgoing.overrideRevision ?? 0) > (next.overrideRevision ?? 0)) next.overrideRevision = outgoing.overrideRevision;
      next.observer = registerActivityObserver(
        mediaId,
        "Listening",
        observation(false),
      );
      const subject = crypto.randomUUID();
      set({ source: { descriptor, packageId: local?.lease.id ?? null }, playbackSubject: subject });
      if (explicit && playing) capturePlayback(playing, subject, mine, admission);
      showSession();
    },
    async play(given) {
      const current = episode;
      if (current?.fenced) {
        await engine.reconcileProgressFence(current.descriptor.media_id);
        if (current.fenced) throw new QueueCommandError("PlaceUnread");
        throw new ApiError(409, "E_PLAYBACK_REFUSED", "its saved place just changed.");
      }
      const mine = ++asked;
      advanceAllowed = true;
      if (state.source === null)
        throw new ApiError(409, "E_PLAYBACK_STALE", PLAYER_CHANGED);
      if (current !== null && state.error !== null) resend(current);
      if (state.playbackFailed) {
        // A failed element reloads in place; never replace a kept sample with a fresh read.
        generation += 1;
        set({ playbackSubject: crypto.randomUUID(), playbackFailed: false });
        audio.load();
        seekOnceLoaded(state.positionMs);
      } else if (current?.local && atEnd()) {
        audio.currentTime = 0;
        current.restsAtEnd = false;
      } else if (current !== null && !current.local && !news(current)) {
        const fresh = await deps.fresh(current.descriptor.media_id);
        if (mine !== asked || current !== episode) return;
        const best = fresh ?? (given && given.reset_epoch > current.resetEpoch ? given : null);
        const replay = atEnd();
        if (best !== null && (replay || best.reset_epoch !== current.resetEpoch ||
            best.position_ms !== ms(audio.currentTime))) {
          await engine.load(best, true, replay ? 0 : null, true);
          return;
        }
        if (best !== null) current.overrideRevision = best.consumption_override_revision;
      }
      if (current?.restsAtEnd) {
        current.restsAtEnd = false;
        metadataPositionMs = 0;
        audio.currentTime = 0;
      }
      const subject = state.playbackSubject!;
      capturePlayback(audio.play().then(() => true, () => { sync(); return false; }), subject, generation, mine);
    },
    async retry() {
      const current = episode;
      if (current === null || state.playbackFailed) return engine.play();
      if (current.fenced) return engine.reconcileProgressFence(current.descriptor.media_id);
      resend(current);
    },
    async resumeLoaded(expectedSubject) {
      const current = episode;
      if (current === null || state.playbackSubject !== expectedSubject ||
          state.phase === "Ended" || state.playbackFailed)
        throw new ApiError(409, "E_PLAYBACK_STALE", PLAYER_CHANGED);
      if (current.fenced) {
        await engine.reconcileProgressFence(current.descriptor.media_id);
        if (current.fenced) throw new QueueCommandError("PlaceUnread");
        throw new ApiError(409, "E_PLAYBACK_REFUSED", "its saved place just changed.");
      }
      if (unsentDrain(current)) throw new ApiError(409, "E_PLAYBACK_REFUSED", "its place isn’t saved yet.");
      const admission = ++asked;
      advanceAllowed = true;
      capturePlayback(audio.play().then(() => true, () => { sync(); return false; }), expectedSubject, generation, admission);
    },
    async pause() {
      advanceAllowed = false;
      asked += 1;
      audio.pause();
    },
    cancelPendingPlayback() { asked += 1; },
    async seekAndPlay(mediaId, positionMs) {
      const current = episode;
      if (current?.descriptor.media_id !== mediaId || state.playbackSubject === null || atEnd())
        throw new ApiError(409, "E_PLAYBACK_STALE", PLAYER_CHANGED);
      if (current.fenced) throw new ApiError(409, "E_PLAYBACK_REFUSED",
        state.error?.kind === "Unread" ? "its saved place couldn’t load." : "its progress is changing.");
      if (state.playbackFailed) throw new ApiError(409, "E_PLAYBACK_REFUSED", "the audio couldn’t play.");
      if (unsentDrain(current)) throw new ApiError(409, "E_PLAYBACK_REFUSED", "its place isn’t saved yet.");
      const admission = ++asked;
      advanceAllowed = true;
      current.active = true;
      metadataPositionMs = Math.min(positionMs, durationMs() || Infinity);
      if (audio.readyState === 0) seekOnceLoaded(metadataPositionMs);
      audio.currentTime = metadataPositionMs / 1000;
      capturePlayback(audio.play().then(() => true, () => { sync(); return false; }), state.playbackSubject, generation, admission);
      sync();
    },
    seekTo({ positionMs, expectedSubject }) {
      const subject = expectedSubject ?? state.playbackSubject;
      if (subject === null || subject !== state.playbackSubject || episode?.fenced) return;
      advanceAllowed = !audio.paused;
      asked += 1;
      const duration = durationMs();
      metadataPositionMs = Math.max(0, duration > 0 ? Math.min(positionMs, duration) : positionMs);
      if (episode) {
        episode.active = true;
        episode.restsAtEnd = audio.paused && duration > 0 && metadataPositionMs === duration;
      }
      audio.currentTime = metadataPositionMs / 1000;
      sync();
    },
    async setRate(rate) {
      audio.defaultPlaybackRate = rate;
      audio.playbackRate = rate;
      sync();
      if (episode !== null) {
        episode.ratePinned = true;
        void write();
      }
    },
    async setShortenPauses(on) {
      // justify-defect: a browser never offers silence skipping (`supportsSilenceSkipping` is false).
      if (on) throw new Error("a browser cannot skip silence");
      set({ shortenPauses: false });
    },
    async prepareProgressFence(mediaId) {
      const current = episode;
      if (current?.descriptor.media_id !== mediaId) return;
      const draining = news(current) ? write(current) : current.writing;
      current.fenced = true;
      asked += 1;
      audio.pause();
      await draining;
      if (current.queued !== null) {
        current.fenced = false;
        if (current === episode) set({ error: remoteAttemptAllowed() ? trouble("Unsaved") : state.error, synced: false });
        throw new ProgressPreparationError();
      }
      current.active = false;
    },
    async reconcileProgressFence(mediaId) {
      const current = episode;
      if (current?.descriptor.media_id !== mediaId || !current.fenced) return;
      const fresh = await deps.fresh(mediaId);
      if (current !== episode) return;
      if (fresh === null) {
        set({ error: trouble("Unread"), synced: false });
        return;
      }
      adoptInto(current, fresh);
      current.fenced = false;
      set({ error: null });
    },
    async dismiss() {
      const mine = ++generation;
      set({ playbackSubject: null });
      await closeEpisode();
      if (mine !== generation) return;
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      state = IDLE_ENGINE_STATE;
      set({});
      showSession();
    },
    close() {
      generation += 1;
      asked += 1;
      if (pendingSeek !== null) audio.removeEventListener("loadedmetadata", pendingSeek);
      window.clearInterval(cadence);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("nexus:listening-reset",onReset);
      for (const [name, handler] of Object.entries(events))
        audio.removeEventListener(name, handler);
      episode?.local?.lease.release();
      episode?.observer?.close();
      if (episode !== null) { episode.queued = null; episode.stopped = true; }
      episode = null;
      audio.pause();
      audio.remove();
      listeners.clear();
    },
  };
  return engine;
}
