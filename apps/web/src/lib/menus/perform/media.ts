import { PIN_OPERATIONS, type PinSelection, type PinVerb } from "@/lib/offline/pins";
import type { LecternChoice } from "@/lib/lectern/lectern";
import { ResourceActionFailure, ResourceActionUnknown } from "@/lib/actions/command";
import type { ActionContext } from "@/lib/actions/ResourceActionsProvider";
import { settleDeletedResourcePanes } from "@/lib/actions/settleDeletedResource";
import { apiFetch, isApiError } from "@/lib/api/client";
import { staleBuild, UNKNOWN_OUTCOME_REASON } from "@/lib/api/failure";
import type { ApiJson, Schema } from "@/lib/api/wire";
import { createRandomId } from "@/lib/createRandomId";
import { publishImportsInvalidation, recoverMedia } from "@/lib/imports/api";
import { placements } from "@/lib/libraries/api";
import { deleteMedia } from "@/lib/media/mediaLibraries";
import { LocalMutationObservationError } from "@/lib/offline/localContent";
import type { QueueHeader } from "@/lib/player/queue";
import type { MediaThing, MenuOrigin } from "../subject";
import { menuCommands, type Run } from "./command";

type UndoVerb = "UndoMarkFinished" | "UndoMarkPlayed";
type RecoveryVerb = Schema<"MediaRecoveryOut">["offer"]["kind"];
type QueueVerb = "AddToQueue" | "PlayNext";
type SimpleVerb = "Play" | "Pause" | "Resume" | "Replay" | "Transcribe" | "RetryTranscript" | "OpenTranscript"
  | "MarkFinished" | "MarkUnread" | "MarkPlayed" | "MarkUnplayed" | "AddToLectern" | "RemoveFromLectern"
  | "CheckLectern" | "Libraries" | "AddToAll" | "Chat" | "Share" | "Metadata" | "DownloadOriginal" | "ResetProgress"
  | "RemoveFromAll" | "RemoveFromNexus";
type Operands = { [V in PinVerb]: { readonly pin: { readonly selection: PinSelection; readonly intentId: string | null } } }
  & { [V in UndoVerb]: { readonly commandKey: string } }
  & { [V in QueueVerb]: { readonly queue: Pick<QueueHeader, "queue_id" | "revision"> | null } }
  & { [V in RecoveryVerb]: { readonly offer: Schema<"MediaRecoveryOut">["offer"] } }
  & {
    OpenSource: { readonly href: string };
    PlayFromHere: { readonly source: NonNullable<MediaThing["playbackSource"]> };
    RetryLectern: Pick<Extract<LecternChoice, { kind: "RetryWrite" }>, "check">;
    RefreshSource: {
      readonly refresh: { readonly kind: "Admit"; readonly attemptId: string }
        | { readonly kind: "Retry"; readonly pending: NonNullable<ReturnType<ActionContext["admissions"]["pending"]>> }
        | { readonly kind: "Reload" };
    };
  };
type MediaVerb = SimpleVerb | keyof Operands;
export type MediaIntent<V extends MediaVerb = MediaVerb> = {
  [K in V]: { readonly verb: K } & (K extends keyof Operands ? Operands[K] : unknown)
}[V];
export type MediaChoice<V extends MediaVerb = MediaVerb> = {
  [K in V]: { readonly kind: "Media"; readonly thing: MediaThing } & MediaIntent<K>
}[V];

type Runtime = ReturnType<typeof menuCommands> & {
  readonly ctx: ActionContext;
  readonly id: string;
  readonly ref: `media:${string}`;
  readonly title: string;
};

function openTranscript(choice: MediaChoice<"OpenTranscript" | "Transcribe">, { navigate }: Runtime) {
  return navigate("Transcript", choice.thing.href);
}

function play({ thing }: Pick<MediaChoice, "thing">, { command, ctx, id }: Runtime,
  { source = thing.playbackSource, positionMs = null, recapture = false }: {
    source?: MediaThing["playbackSource"]; positionMs?: number | null; recapture?: boolean;
  } = {}) {
  return command("Playback", () => ctx.player.commands.playAudio({
    mediaId: id, knownDescriptor: thing.knownDescriptor, positionMs,
    source: source === null ? null : () => source(id), recapture,
  }), { tracked: false });
}

function queue(choice: MediaChoice<QueueVerb>, { command, ctx, id, say }: Runtime,
  kind: "append" | "insert-next", fact: string) {
  const entry = { id: createRandomId(), media_id: id };
  const header = choice.queue;
  return command(choice.verb, async () => {
    const result = header === null ? await ctx.player.commands.createQueue({ entry })
      : await ctx.player.commands.queueCommand({
        queue_id: header.queue_id, expected_revision: header.revision, command: { kind, entry },
      });
    if (result === "Applied") say(fact);
  });
}

function finish({ command, ctx, id, title, say }: Runtime, fact: string) {
  return command("Consumption", async () => {
    await ctx.consumption.finish(id, { title, leaveLectern: false });
    say(fact);
  }, { remote: true });
}

function unread({ command, ctx, id, say }: Runtime, fact: string) {
  return command("Consumption", async () => {
    await ctx.consumption.markUnread(id);
    say(fact);
  }, { remote: true });
}

function undo(choice: MediaChoice<UndoVerb>, runtime: Runtime) {
  return runtime.undo(choice.commandKey);
}

function lectern({ command, ctx, id, title, say }: Runtime, write: "ensure" | "remove", fact: string) {
  return command("LecternMembership", async () => {
    if (await ctx.lectern[write]({ mediaId: id, title }) === "Acknowledged") say(fact);
  }, { remote: true });
}

function pin(choice: MediaChoice<PinVerb>, { command, ctx, ref, title }: Runtime) {
  return command("Download", async () => {
    const { mutate } = ctx.pins;
    const { selection, intentId } = choice.pin;
    if (!mutate) throw new ResourceActionFailure({ fact: "downloads aren’t available on this device." });
    try {
      await mutate(PIN_OPERATIONS[choice.verb], { ref, selection }, title, intentId);
    } catch (error) {
      if (!ctx.isActive()) return;
      if (error instanceof LocalMutationObservationError) {
        if (error.observation.receipt !== null) return;
        throw new ResourceActionUnknown({ fact: `not sure the download change for “${title}” saved.`, reason: UNKNOWN_OUTCOME_REASON });
      }
      throw new ResourceActionFailure({ fact: `couldn’t change the download of “${title}”.` });
    }
  });
}

function recover(choice: MediaChoice<RecoveryVerb>, { command, id, say }: Runtime) {
  return command(choice.verb, async acknowledge => {
    await recoverMedia(id, choice.offer);
    acknowledge();
    say({ RetrySource: "retry started.", RepairSource: "retry started.", RepairSearch: "rebuild started." }[choice.verb]);
  }, { rawWrite: true, remote: true });
}

const handlers: { [V in MediaVerb]: (choice: MediaChoice<V>, runtime: Runtime) => ReturnType<Run> } = {
  Play: play,
  PlayFromHere: (choice, runtime) => play(choice, runtime, { source: choice.source, recapture: true }),
  Pause: (_, { command, ctx, id }) => command("Playback", () => {
    const player = ctx.player.state;
    if (ctx.player.pendingPlayback?.mediaId === id || player.kind === "Loaded" && player.source.descriptor.media_id === id)
      ctx.player.commands.pause();
  }, { tracked: false }),
  Resume: play,
  Replay: (choice, runtime) => play(choice, runtime, { positionMs: 0 }),
  PlayNext: (choice, runtime) => queue(choice, runtime, "insert-next", "plays next."),
  AddToQueue: (choice, runtime) => queue(choice, runtime, "append", "added to queue."),
  Transcribe: openTranscript,
  OpenTranscript: openTranscript,
  RetryTranscript: (_, { command, id, ctx, say }) => command("Transcript", async acknowledge => {
    await apiFetch<ApiJson<"/media/{media_id}/transcript/request", "post">>(`/api/media/${id}/transcript/request`, {
      method: "POST", body: JSON.stringify({ reason: "episode_open" }), signal: ctx.sessionSignal(),
    });
    acknowledge();
    if (ctx.isActive()) publishImportsInvalidation();
    say("transcript queued.");
  }, { rawWrite: true, remote: true }),
  MarkFinished: (_, runtime) => finish(runtime, "marked finished."),
  MarkPlayed: (_, runtime) => finish(runtime, "marked played."),
  MarkUnread: (_, runtime) => unread(runtime, "marked unread."),
  MarkUnplayed: (_, runtime) => unread(runtime, "marked unplayed."),
  UndoMarkFinished: undo,
  UndoMarkPlayed: undo,
  AddToLectern: (_, runtime) => lectern(runtime, "ensure", "added to lectern."),
  RemoveFromLectern: (_, runtime) => lectern(runtime, "remove", "removed from lectern."),
  RetryLectern: ({ check }, { command }) => command("LecternMembership", check, { remote: true }),
  CheckLectern: (_, { command, ctx }) => command("LecternMembership", () => {
    const { read } = ctx.lectern;
    if (read.status === "failed" && !read.retrying) return read.refetch();
  }, { tracked: false, remote: true }),
  Libraries: (_, { command, ctx, id, focus }) => command("LibraryPlacement",
    () => ctx.openLibraryPlacement([{ kind: "Media", id }], focus), { tracked: false, remote: true }),
  AddToAll: (_, { command, ctx, id, title, say }) => command("AddEpisodeToAll", async () => {
    const subject = `episode-save:${id}`;
    if (ctx.feeds.pending(subject) !== null) return;
    const snapshot = await placements({ kind: "Media", id }, ctx.sessionSignal());
    if (!ctx.isActive()) return;
    if (!snapshot.all_membership.included && !await ctx.feeds.submit({
      subject, title, library: null, outcome: ctx.feedback, command: {
        kind: "EpisodeSave", mediaId: id, libraryId: snapshot.all_membership.library_id,
        body: { included: true, expected_order_revision: snapshot.all_membership.order_revision,
          expected_removal_revision: snapshot.removal_revision },
      },
    })) return;
    say("added to all.");
  }, { remote: true }),
  Download: pin,
  DownloadTranscript: pin,
  RetryDownload: pin,
  RetryUpdate: pin,
  RetryMissing: pin,
  CancelDownload: pin,
  RemoveDownload: pin,
  Chat: (_, { chat }) => chat(true),
  Share: (_, { share }) => share(),
  Metadata: (_, { metadata, id }) => metadata({ kind: "Media", mediaId: id, jobId: null }),
  OpenSource: ({ href }, { openSource }) => openSource("OpenSource", href, "couldn’t open this source."),
  DownloadOriginal: (_, { command, ctx, id }) => command("DownloadOriginal", async () => {
    const response = await apiFetch<ApiJson<"/media/{media_id}/file", "get">>(
      `/api/media/${id}/file`, { cache: "no-store", signal: ctx.sessionSignal() });
    if (ctx.isActive()) window.location.assign(response.data.url);
  }, { tracked: false, remote: true }),
  RefreshSource: ({ refresh }, { command, ctx, id, say }) => command("RefreshSource", async () => {
    if (refresh.kind === "Reload") {
      if (ctx.remedy !== "Reload") throw new ResourceActionFailure({ fact: staleBuild() });
      return window.location.reload();
    }
    if (refresh.kind === "Retry") {
      if (ctx.admissions.pending("SourceRefresh", id) === refresh.pending)
        await ctx.admissions.retry(refresh.pending.key);
      return;
    }
    const result = await ctx.admissions.admit({
      kind: "SourceRefresh", mediaId: id, request: { expected_attempt_id: refresh.attemptId },
    });
    if (result.kind === "LocalFailure") throw new ResourceActionFailure(result.line);
    if (result.kind === "Accepted") say("refresh started.");
  }, { tracked: false }),
  RetrySource: recover,
  RepairSource: recover,
  RepairSearch: recover,
  ResetProgress: ({ thing: { summary } }, { command, ctx, id, title }) => command("ResetProgress",
    () => ctx.consumption.resetProgress(id, summary.media_kind === "podcast_episode" ? { title, playable: summary.can_play } : null),
    { remote: true }),
  RemoveFromAll: (_, { command, ctx, id, title, focus }) => command("RemoveFeedEntry",
    () => ctx.overlays.open({ kind: "RemoveFeedEntry", mediaId: id, title }, focus),
    { tracked: false, remote: true }),
  RemoveFromNexus: ({ thing: { summary } }, { command, ctx, id, ref, focus }) => command("RemoveMedia", async acknowledge => {
    try {
      await deleteMedia(id, summary.verbs.acquisition_revision);
    } catch (error) {
      if (isApiError(error) && error.code === "E_RESOURCE_CONFLICT")
        throw new ResourceActionFailure({ fact: "couldn’t remove this item.", reason: "it was filed again. reopen its menu to review removal." });
      throw error;
    }
    acknowledge();
    if (!ctx.isActive()) return;
    ctx.mediaContinuations.forgetDeletedMedia(id);
    settleDeletedResourcePanes({ workspace: ctx.workspace(), deletedRef: ref, fallbackHref: "/libraries" });
  }, { rawWrite: true, remote: true, afterRemoval: focus.returnFocusFallback }),
};

export function performMedia<V extends MediaVerb>(
  choice: MediaChoice<V>, ctx: ActionContext, run: Run, origin: MenuOrigin,
): ReturnType<Run> {
  const { media_id: id, title } = choice.thing.summary;
  const ref = `media:${id}` as const;
  return handlers[choice.verb](choice, { ctx, id, ref, title, ...menuCommands(ctx, run, origin, { ref, title }, true) });
}
