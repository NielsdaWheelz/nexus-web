import type { ActionContext } from "@/lib/actions/ResourceActionsProvider";
import type { Schema } from "@/lib/api/wire";
import type { ActionId } from "@/lib/actions/command";
import type { LecternControl } from "@/lib/lectern/lectern";
import type { ItemLinkSource } from "@/lib/resourceGraph/links";
import { pinOffers, pinSelection, type PinRef } from "@/lib/offline/pins";
import type { QueueHeader } from "@/lib/player/queue";
import { authoredChoices, type AuthoredChoice } from "./authored";
import { SLOTS, verbDefinition, type Ask, type VerbId } from "./catalog";
import { externalChoices, type ExternalChoice } from "./external";
import { feedChoices, type FeedChoice } from "./feed";
import { lecternRow } from "./lectern";
import { libraryChoices } from "./library";
import type { ResourceChoice, ResourceIntent } from "./perform/command";
import type { MediaChoice, MediaIntent } from "./perform/media";
import type { HereChoice, HereRow, MediaThing, MenuHead, OpenTarget, Subject } from "./subject";

export type Choice = MediaChoice | ExternalChoice | FeedChoice | ResourceChoice | AuthoredChoice | HereChoice
  | { readonly kind: "Go"; readonly target: OpenTarget; readonly disposition: "Follow" | "Fork";
      readonly beside?: { readonly href: string | null } | null }
  | { readonly kind: "Link"; readonly source: ItemLinkSource };

type RowBase = Readonly<{ verb: VerbId; word: string; key: string; current?: HereRow["current"] }>;
export type Row = RowBase & (
  | { readonly kind: "Act"; readonly choice: Choice }
  | { readonly kind: "Turn"; readonly choice: Choice; readonly ask: Ask }
  | { readonly kind: "Blocked"; readonly reason: string }
);

type LiveLine = Readonly<{ read: () => string; subscribe: (changed: () => void) => () => void }>;
export type Menu = Readonly<{ head: MenuHead; rows: readonly [Row, ...Row[]]; line?: LiveLine }>;
export type Device = Readonly<{
  online: boolean;
  admissionReason: string | undefined;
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
export type BlockRow = (verb: VerbId, reason: string, key?: string, word?: string) => void;

const offline = "needs a connection.";
const ownerOnly = "only its owner can do this.";
const inProgress = "in progress.";

function blockedRow(verb: VerbId, reason: string, key: string = verb, word = verbDefinition(verb).word): Row {
  return { kind: "Blocked", verb, word, key, reason };
}

function actionRow(title: string, verb: VerbId, choice: Choice, key: string = verb, word?: string): Row {
  const definition = verbDefinition(verb);
  const labels = { verb, word: word ?? definition.word, key };
  return definition.class === "Destroy" ? { ...labels, kind: "Turn", choice, ask: definition.ask(title) }
    : { ...labels, kind: "Act", choice };
}

function placeRows(title: string, here: readonly HereRow[]): Row[] {
  return here.map(row => {
    const { verb, key, word, current } = row;
    if (row.kind === "Blocked") return { ...blockedRow(verb, row.reason, key, word), current };
    const choice: Choice = row.kind === "Destination"
      ? { kind: "Go", target: row.target, disposition: "Follow", beside: row.beside }
      : row.kind === "Review" ? row.choice : { kind: "Here", run: row.run };
    return { ...actionRow(title, verb, choice, key, word), current };
  });
}

function orderedMenu(head: MenuHead, rows: readonly Row[], line?: LiveLine): Menu | null {
  const [first, ...rest] = SLOTS.flatMap(slot => rows.filter(row => verbDefinition(row.verb).slot === slot));
  return first ? { head, rows: [first, ...rest], line } : null;
}

export function placeMenu(head: MenuHead, rows: readonly HereRow[], line?: LiveLine): Menu | null {
  return orderedMenu(head, placeRows(head.title, rows), line);
}

export function verbs(subject: Subject, device: Device): Menu | null {
  const rows: Row[] = [];
  const block: BlockRow = (verb, reason, key, word) => { rows.push(blockedRow(verb, reason, key, word)); };
  const add: AddRow = (verb, choice, reason, key, word) => {
    rows.push(reason !== undefined ? blockedRow(verb, reason, key, word) : actionRow(subject.head.title, verb, choice, key, word));
  };
  if (subject.open) {
    add("Open", { kind: "Go", target: subject.open, disposition: "Follow" });
    add("OpenBeside", { kind: "Go", target: subject.open, disposition: "Fork" });
  }
  rows.push(...placeRows(subject.head.title, subject.here));
  const thing = subject.thing;
  switch (thing.kind) {
    case "Media": mediaChoices(thing, device, add, block); break;
    case "Library": libraryChoices(thing, device, add); break;
    case "Capture": addPins(thing.ref, subject.head.title, device, { selection: "publication", blocked: null }, add); break;
    case "Message": {
      const { ref, turn } = thing;
      const { title } = subject.head;
      if (turn.can_retry) add("RetryAnswer", { kind: "Resource", act: "RetryTurn", ref, title, questionId: turn.user_message_id }, device.admissionReason);
      if (turn.can_delete) add("DeleteTurn", { kind: "Resource", act: "DeleteTurn", ref, title, runId: turn.run_id },
        device.busy.has("DeleteTurn") ? inProgress : device.admissionReason);
      break;
    }
    case "External": externalChoices(thing, device, add, block); break;
    case "Contributor":
    case "OracleReading": {
      const ref = `${thing.kind === "Contributor" ? "contributor" : "oracle_reading"}:${thing.id}`;
      const { title } = subject.head;
      add("Chat", { kind: "Resource", ref, title, act: "Chat" }, device.admissionReason);
      add("Share", { kind: "Resource", ref, title, act: "Share" }, device.admissionReason);
      break;
    }
    case "Authored": authoredChoices(thing, subject.head.title, device, add, block); break;
    case "Feed":
    case "FeedRead":
    case "Discovery": feedChoices(thing, device, add); break;
    case "Ref": break;
  }
  if (subject.link) add("LinkTo", { kind: "Link", source: subject.link });
  return orderedMenu(subject.head, rows);
}

const documentMark = { Finished: "MarkUnread", InProgress: "MarkFinished", Unread: "MarkFinished" } as const;
const episodeMark = { Finished: "MarkUnplayed", InProgress: "MarkPlayed", Unread: "MarkPlayed" } as const;
const refreshBlock = {
  PermissionDenied: ownerOnly,
  TemporarilyUnavailable: "available once this source finishes processing.",
};

function addPins(ref: PinRef, title: string, { online, busy, pins }: Device,
  entitlement: Parameters<typeof pinOffers>[0]["entitlement"], add: AddRow) {
  for (const offer of pinOffers({ ref, ...pins, online, busy: busy.has("Download"), entitlement }))
    add(offer.kind, { kind: "Resource", act: "Pin", ref, title, offer }, offer.reason);
}

function mediaChoices(thing: MediaThing, device: Device, add: AddRow, block: BlockRow) {
  const { summary } = thing;
  const { online, busy, playback, queue } = device;
  const facts = summary.verbs;
  const episode = summary.media_kind === "podcast_episode";
  const remote = online ? undefined : offline;
  const control = (intent: MediaIntent, reason?: string) => add(intent.verb, { kind: "Media", thing, ...intent }, reason);
  const id = summary.media_id;
  const resource = (verb: VerbId, intent: ResourceIntent, reason?: string, key?: string) =>
    add(verb, { kind: "Resource", ref: `media:${id}`, title: summary.title, ...intent }, reason, key);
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
      resource(episode ? "UndoMarkPlayed" : "UndoMarkFinished", { act: "Undo", key: undo.commandKey },
        undo.phase === "Sending" ? inProgress : remote, undo.commandKey);
  }
  lecternRow(device.lectern, (verb, control) => resource(verb, { act: "Lectern", id, control }), block);
  resource("Libraries", { act: "MediaLibraries", id }, remote);
  if (facts.feed_entry === "NotInAll" && episode) control({ verb: "AddToAll" }, tracked("AddEpisodeToAll", remote));

  addPins(`media:${id}`, summary.title, device, facts.downloadable ? { selection: pinSelection(summary.media_kind), blocked: null } : null, add);

  resource("Chat", { act: "Chat" }, remote);
  resource("Share", { act: "Share" }, remote);
  resource("Metadata", { act: "Metadata", subject: { kind: "Media", mediaId: id, jobId: null }, remote: true }, remote);
  if (facts.source_url) resource("OpenSource", { act: "OpenLink", id: "OpenSource", href: facts.source_url,
    invalid: "couldn’t open this source." });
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
  if (facts.feed_entry === "InAll")
    resource("RemoveFromAll", { act: "Review", overlay: { kind: "RemoveFeedEntry", mediaId: id, title: summary.title } }, remote);
  if (facts.feed_entry === "None") control({ verb: "RemoveFromNexus" }, facts.can_delete ? tracked("RemoveMedia", remote) : "only its owner can remove it.");
}
