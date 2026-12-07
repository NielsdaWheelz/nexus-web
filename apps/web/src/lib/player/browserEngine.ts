"use client";

/** Owns the audio element and executes resume decisions against the loaded occurrence.
 * The account journal owns durable samples, observations and delivery. */
import { ProgressPreparationError } from "@/lib/consumption/progressFence";
import { ApiError, isApiError } from "@/lib/api/client";
import { QueueCommandError } from "@/lib/player/queue";
import type { Schema } from "@/lib/api/wire";
import { handleUnauthenticatedApiError } from "@/lib/auth/UnauthenticatedApiBoundary";
import type { DownloadedAudio } from "./downloadedEpisode";
import { accountPlace, chooseResume, warmResume, type PendingPlace, type ResumeIntent } from "./resume";
import { remoteAttemptAllowed } from "@/lib/native/admission";
import {
  registerActivityObserver,
  type ActivityObservation,
  type ActivityObserver,
} from "@/lib/consumption/capture";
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
type Observation = Schema<"EpisodeConsumptionObservation">;

export interface BrowserSource {
  descriptor: PlayerDescriptor;
  observation: Observation;
  local: DownloadedAudio | null;
}

export interface BrowserEngineDeps {
  observations(mediaId: string): Observation | undefined;
  pending(mediaId: string): PendingPlace[];
  transportRate(mediaId: string, entryId: string): number | undefined;
  checkpoint(mediaId: string, entryId: string, sample: ListeningIn, overrideRevision: number | null): Promise<void>;
  terminal(input: { readonly mediaId: string; readonly subject: string; readonly advance: boolean; readonly body: Promise<Schema<"NaturalEndIn">> }): Promise<void>;
  fresh(mediaId: string): Promise<Observation | null>;
  checkCommands(): Promise<void>;
  deviceClass(): ActivityObservation["deviceClass"];
  commands(): PlayerCommands | null;
  onFailure(error: unknown): void;
  onExplicitPlayback(state: EngineState): void;
}

const WRITE_EVERY_MS = 15_000;
export const RESUME_READ_BUDGET_MS = 200;

interface Episode {
  readonly entryId: string;
  local:DownloadedAudio|null;
  descriptor: PlayerDescriptor;
  resetEpoch: number;
  overrideRevision: number | null; // the natural-end fence
  ratePinned: boolean;
  saved: ListeningIn | null;
  revision: bigint;
  writing: Promise<void> | null;
  observer: ActivityObserver | null;
  fenced: boolean;
  active: boolean; // a play or explicit seek, never an authority installation
  accessRefused: boolean;
  restsAtEnd: boolean;
  lastSeekMs: number;
}

export function createBrowserEngine(deps: BrowserEngineDeps): Extract<Engine, { queue: null }> & {
  observeAccount(observation: Observation): void;
  writeOutcome(mediaId: string, failure: ApiError | null): void;
  refreshAccount(): Promise<void>;
} {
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
  let pendingSeek: (() => void) | null = null;
  let pendingPosition = 0;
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

  const decodedDuration = () => ms(audio.duration) || null;
  const listening = (current: Episode): ListeningIn => ({
    position_ms: ms(audio.currentTime),
    duration_ms: decodedDuration(),
    episode_playback_rate: current.ratePinned ? audio.playbackRate : null,
    expected_reset_epoch: current.resetEpoch,
  });
  const news = (current: Episode) =>
    !endedNaturally(current) && (!audio.paused || audio.seeking || current.writing !== null || !state.synced);

  /** The journal owns both durable admission and remote delivery. A seek or pause
   * records the position and original epoch together before a later open can use it. */
  const write = (current: Episode | null = episode): Promise<void> => {
    if (current === null || current !== episode || current.fenced || !current.active || endedNaturally(current))
      return current?.writing ?? Promise.resolve();
    const sample = listening(current);
    const saved = current.saved;
    if (saved !== null && saved.position_ms === sample.position_ms && saved.duration_ms === sample.duration_ms &&
        saved.episode_playback_rate === sample.episode_playback_rate)
      return current.writing ?? Promise.resolve();
    current.saved = sample;
    set({ synced: false });
    const writing = deps.checkpoint(current.descriptor.media_id, current.entryId, sample, current.overrideRevision).then(() => {
      if (current === episode && current.saved === sample && state.error?.kind !== "Unsaved") set({ synced: true });
    }, error => {
      if (current === episode && current.saved === sample) {
        current.saved = null;
        set({ error: trouble("Unsaved"), synced: false });
        deps.onFailure(error);
      }
    }).finally(() => {
      if (current.writing === writing) current.writing = null;
    });
    current.writing = writing;
    return writing;
  };

  const closeEpisode = async () => {
    const current = episode;
    const settled = current !== null && news(current) ? write(current) : current?.writing;
    episode = null;
    audio.pause();
    current?.observer?.close();
    current?.local?.lease.release();
    await settled;
  };

  const decideLoaded = (current: Episode, intent: ResumeIntent, observation = deps.observations(current.descriptor.media_id)) => {
    const pending = deps.pending(current.descriptor.media_id);
    return chooseResume({
      account: accountPlace(observation),
      pending,
      decoded_duration_ms: decodedDuration() ?? undefined,
      loaded: {
        position_ms: pendingSeek === null ? ms(audio.currentTime) : pendingPosition, reset_epoch: current.resetEpoch,
        ended: atEnd(), unsaved_movement: news(current) ||
          pending.some(fact => fact.kind.kind === "Sample" && fact.reset_epoch === current.resetEpoch),
        observation_is_newer: observation !== undefined && BigInt(observation.consumption_revision) > current.revision,
      },
      gesture_epoch: intent.kind === "ObserveAccount" ? undefined : current.resetEpoch,
    }, intent);
  };

  const adoptAccount = (observation: Observation) => {
    const current = episode;
    if (current === null || current.descriptor.media_id !== observation.media_id ||
        BigInt(observation.consumption_revision) < current.revision) return;
    current.overrideRevision = observation.state.consumption_override_revision;
    const decision = decideLoaded(current, { kind: "ObserveAccount" }, observation);
    if (decision.kind !== "PauseAt") return;
    asked += 1;
    advanceAllowed = false;
    current.active = false;
    current.saved = null;
    current.restsAtEnd = false;
    current.resetEpoch = observation.state.reset_epoch;
    current.revision = BigInt(observation.consumption_revision);
    current.descriptor = { ...current.descriptor, reset_epoch: current.resetEpoch, position_ms: decision.position_ms,
      consumption_override_revision: current.overrideRevision };
    audio.pause();
    move(decision.position_ms);
    if (state.source !== null) set({ source: { ...state.source, descriptor: current.descriptor },
      synced: true, error: null, positionMs: decision.position_ms });
  };

  // ---- activity ----
  const observationOfAudio = (eligible: boolean): ActivityObservation => {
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
    current.observer?.observe(observationOfAudio(eligible));

  // ---- natural end ----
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
      if (!advanceAllowed || episode?.fenced || audio.paused) { audio.pause(); return; }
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
      if (current === null || current.restsAtEnd || !current.active ||
          !audio.ended || ms(audio.currentTime) <= current.lastSeekMs) return;
      observe(current, false);
      current.active = false;
      const subject = state.playbackSubject;
      if (subject !== null) void deps.terminal({ mediaId: current.descriptor.media_id, subject, advance: advanceAllowed,
        body: Promise.resolve({ terminal_listening: listening(current), expected_override_revision: current.overrideRevision }) }).catch(error => { set({ synced: false }); deps.onFailure(error); });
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
    if (episode === null || episode.fenced || !episode.active || !news(episode)) return;
    void write();
  };
  window.addEventListener("pagehide", onPageHide);

  const move = (positionMs: number) => {
    if (pendingSeek !== null) {
      audio.removeEventListener("loadedmetadata", pendingSeek);
      pendingSeek = null;
    }
    const current = episode;
    if (current === null) return;
    pendingPosition = positionMs;
    const apply = (position: number) => {
      current.lastSeekMs = position;
      current.restsAtEnd = decodedDuration() === position;
      if (current.restsAtEnd) {
        advanceAllowed = false;
        audio.pause();
      }
      audio.currentTime = position / 1000;
    };
    if (audio.readyState > 0) {
      apply(positionMs);
      return;
    }
    const mine = generation;
    const admission = asked;
    pendingSeek = () => {
      pendingSeek = null;
      if (mine !== generation || admission !== asked || current !== episode) return;
      const decision = decideLoaded(current, { kind: "Explicit", position_ms: positionMs });
      if (decision.kind === "Position") apply(decision.position_ms);
    };
    audio.addEventListener("loadedmetadata", pendingSeek, { once: true });
  };

  const capturePlayback = (playing: Promise<boolean>, subject: string, mine: number, admission: number) => {
    void playing.then(accepted => {
      if (accepted && mine === generation && admission === asked && state.playbackSubject === subject && !audio.paused) deps.onExplicitPlayback(state);
    });
  };

  const refuseAccess = (current: Episode, error: unknown) => {
    if (current !== episode || !isApiError(error) || ![401, 403, 404, 410].includes(error.status)) return false;
    current.active = false;
    current.accessRefused = true;
    advanceAllowed = false;
    audio.pause();
    set({ playbackFailed: true });
    handleUnauthenticatedApiError(error);
    return true;
  };
  const readForLoad = (current: Episode, stillCurrent: () => boolean) => {
    const load = generation;
    return deps.fresh(current.descriptor.media_id).catch(error => {
      if (load === generation && refuseAccess(current, error)) return null;
      if (stillCurrent()) deps.onFailure(error);
      return null;
    });
  };

  const engine: ReturnType<typeof createBrowserEngine> = {
    supportsSilenceSkipping: false,
    state: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    queue: null,
    observeAccount: adoptAccount,
    writeOutcome(mediaId, failure) {
      const current = episode;
      if (current?.descriptor.media_id !== mediaId || refuseAccess(current, failure)) return;
      if (failure === null && state.error?.kind === "Unsaved") set({ synced: true, error: null });
      if (failure !== null && state.error?.kind !== "Unsaved") set({ synced: false, error: trouble("Unsaved") });
    },
    async refreshAccount() {
      const current = episode;
      if (current !== null) await readForLoad(current, () => current === episode);
    },
    async load(source, entryId, play, requestedPositionMs, gestureEpoch, explicit = false) {
      const mine = ++generation;
      const admission = ++asked;
      const { local, observation } = source;
      let { descriptor } = source;
      advanceAllowed = false;
      set({ playbackSubject: null });
      await closeEpisode();
      try { await warmResume(); }
      catch (error) { local?.lease.release(); throw error; }
      if (mine !== generation || admission !== asked) { local?.lease.release(); return; }
      const { media_id: mediaId } = descriptor;
      const account = deps.observations(mediaId) ?? observation;
      const decision = chooseResume({
        account: accountPlace(account), pending: deps.pending(mediaId), gesture_epoch: gestureEpoch ?? undefined,
      }, requestedPositionMs !== null ? { kind: "Explicit", position_ms: requestedPositionMs }
        : { kind: play ? "Open" : "RestorePaused" });
      if (decision.kind !== "Position") { local?.lease.release(); return; }
      const positionMs = decision.position_ms;
      descriptor = { ...descriptor, reset_epoch: account.state.reset_epoch, position_ms: positionMs,
        consumption_override_revision: account.state.consumption_override_revision,
        playback_rate: (local === null ? undefined : deps.transportRate(mediaId, entryId)) ?? descriptor.playback_rate };
      const next: Episode = {
        descriptor, local, entryId,
        resetEpoch: account.state.reset_epoch,
        overrideRevision: account.state.consumption_override_revision,
        revision: BigInt(account.consumption_revision),
        ratePinned: false,
        saved: null,
        writing: null,
        observer: null,
        fenced: false,
        active: false,
        accessRefused: false,
        restsAtEnd: false,
        lastSeekMs: positionMs,
      };
      episode = next;
      advanceAllowed = play;
      audio.src = local?.stream ?? descriptor.stream_url;
      audio.load();
      audio.defaultPlaybackRate = descriptor.playback_rate;
      audio.playbackRate = descriptor.playback_rate;
      move(positionMs);
      set({ error: null, playbackFailed: false, synced: true, positionMs, durationMs: 0, bufferedMs: 0, rate: descriptor.playback_rate });
      next.observer = registerActivityObserver(mediaId, "Listening", observationOfAudio(false));
      const subject = crypto.randomUUID();
      set({ source: { descriptor, packageId: local?.lease.id ?? null }, playbackSubject: subject });
      if (play && !next.restsAtEnd) {
        const playing = audio.play().then(() => true, () => { sync(); return false; });
        if (explicit) capturePlayback(playing, subject, mine, admission);
      }
      showSession();
    },
    async play(deadline = Date.now() + RESUME_READ_BUDGET_MS) {
      const current = episode;
      if (current === null || state.playbackSubject === null) throw new ApiError(409, "E_PLAYBACK_STALE", PLAYER_CHANGED);
      if (current.fenced) {
        await engine.reconcileProgressFence(current.descriptor.media_id);
        if (current.fenced) throw new QueueCommandError("PlaceUnread");
        return;
      }
      const mine = ++asked;
      const load = generation;
      const stillCurrent = () => mine === asked && load === generation && current === episode;
      advanceAllowed = true;
      if (state.error?.kind === "Unsaved") void deps.checkCommands();
      // The ongoing read still has authority over access and a newer reset after the
      // gesture's time budget. An ordinary late observation never seeks playing audio.
      const local = current.local !== null;
      const failed = state.playbackFailed;
      if (local || !news(current) || failed) {
        const fresh = readForLoad(current, stillCurrent);
        if (current.accessRefused || failed && !local) {
          if (await fresh === null || !stillCurrent()) return;
          current.accessRefused = false;
        } else if (!local) {
          let timer: ReturnType<typeof setTimeout> | undefined;
          try {
            await Promise.race([fresh, new Promise<void>(resolve => { timer = setTimeout(resolve, Math.max(0, deadline - Date.now())); })]);
          } finally { clearTimeout(timer); }
          if (!stillCurrent() || state.playbackFailed) return;
        }
        void fresh.then(value => {
          if (value === null && stillCurrent() && !local && !state.playbackFailed) set({ error: trouble("Unread") });
        });
      }
      const decision = decideLoaded(current, { kind: "Resume" });
      if (decision.kind === "PauseAt" || !stillCurrent()) return;
      if (failed) {
        generation += 1;
        audio.load();
        set({ playbackFailed: false, playbackSubject: crypto.randomUUID() });
      }
      current.restsAtEnd = false;
      if (decision.kind === "Position") {
        const newest = deps.observations(current.descriptor.media_id);
        if (newest !== undefined) current.revision = BigInt(newest.consumption_revision);
        move(decision.position_ms);
      } else if (failed || pendingSeek !== null) move(pendingSeek === null ? state.positionMs : pendingPosition);
      const subject = state.playbackSubject!;
      if (!current.restsAtEnd) capturePlayback(audio.play().then(() => true, () => { sync(); return false; }), subject, generation, mine);
    },
    async retry() {
      const current = episode;
      if (current === null || state.playbackFailed) return engine.play();
      if (current.fenced) return engine.reconcileProgressFence(current.descriptor.media_id);
      if (state.error?.kind === "Unsaved") {
        await deps.checkCommands();
      } else if (state.error?.kind === "Unread") {
        const newest = await readForLoad(current, () => current === episode);
        if (current === episode && newest !== null) set({ error: null });
      }
    },
    async resumeLoaded(expectedSubject, deadline) {
      if (episode === null || state.playbackSubject !== expectedSubject)
        throw new ApiError(409, "E_PLAYBACK_STALE", PLAYER_CHANGED);
      await engine.play(deadline);
    },
    async pause() {
      advanceAllowed = false;
      asked += 1;
      audio.pause();
    },
    cancelPendingPlayback() { asked += 1; },
    async seekAndPlay(mediaId, positionMs) {
      const current = episode;
      if (current?.descriptor.media_id !== mediaId || state.playbackSubject === null)
        throw new ApiError(409, "E_PLAYBACK_STALE", PLAYER_CHANGED);
      if (current.fenced || state.playbackFailed) throw new ApiError(409, "E_PLAYBACK_REFUSED", "the audio couldn’t play.");
      const decision = decideLoaded(current, { kind: "Explicit", position_ms: positionMs });
      if (decision.kind !== "Position") return;
      const admission = ++asked;
      advanceAllowed = true;
      current.active = true;
      current.restsAtEnd = false;
      move(decision.position_ms);
      if (!current.restsAtEnd) capturePlayback(audio.play().then(() => true, () => { sync(); return false; }), state.playbackSubject, generation, admission);
      sync();
    },
    seekTo({ positionMs, expectedSubject }) {
      const current = episode;
      const subject = expectedSubject ?? state.playbackSubject;
      if (current === null || subject === null || subject !== state.playbackSubject || current.fenced) return;
      const decision = decideLoaded(current, { kind: "Explicit", position_ms: positionMs });
      if (decision.kind !== "Position") return;
      advanceAllowed = !audio.paused;
      asked += 1;
      current.active = true;
      move(decision.position_ms);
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
      if (!state.synced) {
        current.fenced = false;
        if (current === episode) set({ error: remoteAttemptAllowed() ? trouble("Unsaved") : state.error, synced: false });
        throw new ProgressPreparationError();
      }
      current.active = false;
    },
    async reconcileProgressFence(mediaId, observation) {
      const current = episode;
      if (current?.descriptor.media_id !== mediaId || !current.fenced) return;
      const fresh = observation ?? await deps.fresh(mediaId);
      if (current !== episode) return;
      if (fresh === null) {
        set({ error: trouble("Unread"), synced: false });
        return;
      }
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
      for (const [name, handler] of Object.entries(events))
        audio.removeEventListener(name, handler);
      episode?.local?.lease.release();
      episode?.observer?.close();
      episode = null;
      audio.pause();
      audio.remove();
      listeners.clear();
    },
  };
  return engine;
}
