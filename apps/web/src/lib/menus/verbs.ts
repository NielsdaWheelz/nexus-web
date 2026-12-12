import type { ActionContext } from "@/lib/actions/ResourceActionsProvider";
import type { Schema } from "@/lib/api/wire";
import type { ActionId } from "@/lib/actions/catalog";
import type { LecternControl } from "@/lib/lectern/lectern";
import type { ItemLinkSource } from "@/lib/resourceGraph/links";
import { pinOffers, pinSelection } from "@/lib/offline/pins";
import type { QueueHeader } from "@/lib/player/queue";
import { SLOTS, verbDefinition, type Ask, type VerbId } from "./catalog";
import type { MediaChoice, MediaIntent } from "./perform/media";
import type { HereChoice, MediaThing, MenuHead, OpenTarget, Subject } from "./subject";

export type Choice = MediaChoice | HereChoice
  | { readonly kind: "Go"; readonly target: OpenTarget; readonly disposition: "Follow" | "Fork" }
  | { readonly kind: "Link"; readonly source: ItemLinkSource };

type RowBase = Readonly<{ verb: VerbId; word: string; key: string }>;
export type Row = (RowBase & (
  | { readonly kind: "Act"; readonly choice: Choice }
  | { readonly kind: "Turn"; readonly choice: Choice; readonly ask: Ask }
  | { readonly kind: "Blocked"; readonly reason: string }
)) | { readonly kind: "Line"; readonly key: string; readonly read: () => string; readonly subscribe: (changed: () => void) => () => void };

export type Menu = Readonly<{ head: MenuHead; rows: readonly [Row, ...Row[]] }>;
export type Device = Readonly<{
  online: boolean;
  busy: ReadonlySet<ActionId>;
  undo: ActionContext["consumptionUndoItems"];
  playback: "Play" | "Pause" | "Resume" | "Replay";
  queue: Pick<QueueHeader, "queue_id" | "revision"> | null;
  queueReason: string | undefined;
  lectern: LecternControl;
  pins: Pick<ActionContext["pins"], "rows" | "loading" | "available">;
  refresh: ReturnType<ActionContext["admissions"]["pending"]>;
  staleRefresh: boolean;
  canReload: boolean;
}>;

export type AddRow = (verb: VerbId, choice: Choice, reason?: string, key?: string, word?: string) => void;
type BlockRow = (verb: VerbId, reason: string, key?: string, word?: string) => void;

const offline = "needs a connection.";
const ownerOnly = "only its owner can do this.";
const inProgress = "in progress.";

export function verbs(subject: Subject, device: Device): Menu | null {
  const rows: Exclude<Row, { kind: "Line" }>[] = [];
  const block: BlockRow = (verb, reason, key = verb, word = verbDefinition(verb).word) =>
    { rows.push({ kind: "Blocked", verb, word, key, reason }); };
  const add: AddRow = (verb, choice, reason, key = verb, word = verbDefinition(verb).word) => {
    const definition = verbDefinition(verb);
    const labels = { verb, word, key };
    rows.push(reason !== undefined ? { ...labels, kind: "Blocked", reason }
      : definition.class === "Destroy" ? { ...labels, kind: "Turn", choice, ask: definition.ask(subject.head.title) }
        : { ...labels, kind: "Act", choice });
  };
  if (subject.open) {
    add("Open", { kind: "Go", target: subject.open, disposition: "Follow" });
    add("OpenBeside", { kind: "Go", target: subject.open, disposition: "Fork" });
  }
  for (const here of subject.here) {
    if (here.kind === "Blocked") {
      block(here.verb, here.reason, here.key, here.word);
    } else {
      add(here.verb, { kind: "Here", run: here.run }, undefined, here.key, here.word);
    }
  }
  const thing = subject.thing;
  if (thing.kind === "Media") mediaChoices(thing, device, add, block);
  if (subject.link) add("LinkTo", { kind: "Link", source: subject.link });
  const [first, ...rest] = SLOTS.flatMap(slot => rows.filter(row => verbDefinition(row.verb).slot === slot));
  return first ? { head: subject.head, rows: [first, ...rest] } : null;
}

const documentMark = { Finished: "MarkUnread", InProgress: "MarkFinished", Unread: "MarkFinished" } as const;
const episodeMark = { Finished: "MarkUnplayed", InProgress: "MarkPlayed", Unread: "MarkPlayed" } as const;
const refreshBlock = {
  PermissionDenied: ownerOnly,
  TemporarilyUnavailable: "available once this source finishes processing.",
};

function mediaChoices(thing: MediaThing, device: Device, add: AddRow, block: BlockRow) {
  const { summary } = thing;
  const { online, busy, playback, queue, pins } = device;
  const facts = summary.verbs;
  const episode = summary.media_kind === "podcast_episode";
  const remote = online ? undefined : offline;
  const control = (intent: MediaIntent, reason?: string, key?: string) => add(intent.verb, { kind: "Media", thing, ...intent }, reason, key);
  const tracked = (family: ActionId, reason: string | undefined) => busy.has(family) ? inProgress : reason;

  const play = () => control({ verb: playback }, tracked("Playback", undefined));
  if (summary.can_play) {
    play();
    if (thing.playbackSource) control({ verb: "PlayFromHere", source: thing.playbackSource }, tracked("Playback", undefined));
    control({ verb: "PlayNext", queue }, device.queueReason);
    control({ verb: "AddToQueue", queue }, device.queueReason);
  } else if (playback !== "Play") play();
  if (facts.transcript) {
    const rows = {
      not_requested: { verb: "Transcribe", reason: remote },
      failed_provider: { verb: "RetryTranscript", reason: tracked("Transcript", remote) },
      queued: { verb: "OpenTranscript", reason: "transcript queued." },
      running: { verb: "OpenTranscript", reason: "transcribing." },
      unavailable: { verb: "OpenTranscript", reason: "no transcript is available." },
      ready: { verb: "OpenTranscript", reason: undefined },
      partial: { verb: "OpenTranscript", reason: undefined },
    } satisfies Record<Schema<"TranscriptState">, {
      verb: "Transcribe" | "RetryTranscript" | "OpenTranscript"; reason: string | undefined;
    }>;
    const { verb, reason } = rows[facts.transcript];
    control({ verb }, reason);
  }

  const marks = episode ? episodeMark : documentMark;
  control({ verb: marks[summary.consumption.state] }, tracked("Consumption", remote));
  for (const undo of device.undo) {
    if (undo.target.kind === "Media" && undo.target.mediaId === summary.media_id)
      control({ verb: episode ? "UndoMarkPlayed" : "UndoMarkFinished", commandKey: undo.commandKey },
        undo.phase === "Sending" ? inProgress : remote, undo.commandKey);
  }
  const { lectern } = device;
  const membership = lectern.intent === "Ensure" ? "AddToLectern" : "RemoveFromLectern";
  if (lectern.choice === null) block(membership, lectern.reason);
  else if (lectern.choice.kind === "RetryWrite") control({ verb: "RetryLectern", check: lectern.choice.check });
  else control({ verb: lectern.choice.kind === "RetryRead" ? "CheckLectern" : membership });
  control({ verb: "Libraries" }, remote);
  if (facts.feed_entry === "NotInAll" && episode) control({ verb: "AddToAll" }, tracked("AddEpisodeToAll", remote));

  for (const offer of pinOffers({
    ref: `media:${summary.media_id}`, ...pins, online, busy: busy.has("Download"),
    entitlement: facts.downloadable ? { selection: pinSelection(summary.media_kind), blocked: null } : null,
  })) {
    control({ verb: offer.kind, pin: { selection: offer.selection, intentId: offer.intentId } }, offer.reason);
  }

  for (const verb of ["Chat", "Share", "Metadata"] as const) control({ verb }, remote);
  if (facts.source_url) control({ verb: "OpenSource", href: facts.source_url });
  if (facts.has_file) control({ verb: "DownloadOriginal" }, remote);
  if (device.refresh) {
    if (device.staleRefresh)
      control({ verb: "RefreshSource", refresh: { kind: "Reload" } }, device.canReload ? undefined : "update nexus to continue.");
    else control({ verb: "RefreshSource", refresh: { kind: "Retry", pending: device.refresh } },
      device.refresh.kind === "sending" ? "already sending." : remote);
  } else if (facts.refresh?.kind === "Admitted") {
    control({ verb: "RefreshSource", refresh: { kind: "Admit", attemptId: facts.refresh.expected_attempt_id } }, remote);
  } else if (facts.refresh?.kind === "Blocked") {
    block("RefreshSource", refreshBlock[facts.refresh.reason]);
  }
  for (const recovery of facts.recovery) {
    const { offer } = recovery;
    control({ verb: offer.kind, offer }, recovery.blocked ? ownerOnly : tracked(offer.kind, remote));
  }
  if (facts.progress_resettable) control({ verb: "ResetProgress" }, tracked("ResetProgress", remote));
  if (facts.feed_entry === "InAll") control({ verb: "RemoveFromAll" }, remote);
  if (facts.feed_entry === "None") control({ verb: "RemoveFromNexus" }, facts.can_delete ? tracked("RemoveMedia", remote) : "only its owner can remove it.");
}
