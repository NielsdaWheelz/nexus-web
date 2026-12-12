import type { Schema } from "@/lib/api/wire";
import type { ItemLinkSource } from "@/lib/resourceGraph/links";
import { pinOffers, pinSelection, type PinRef } from "@/lib/offline/pins";
import { authoredChoices, type AuthoredChoice } from "./authored";
import { busyReason, resourceRows, undoRows } from "./collection";
import { SLOTS, verbDefinition, type Ask, type Slot, type VerbId } from "./catalog";
import type { Device } from "./device";
import { externalChoices, type ExternalChoice } from "./external";
import { feedChoices, type FeedChoice } from "./feed";
import { lecternRow } from "./lectern";
import { libraryChoices } from "./library";
import type { ResourceChoice } from "./perform/command";
import type { MediaChoice, MediaIntent } from "./perform/media";
import type { HereChoice, HereRow, MediaThing, MenuHead, OpenTarget, Subject } from "./subject";

export type Choice = MediaChoice | ExternalChoice | FeedChoice | ResourceChoice | AuthoredChoice | HereChoice
  | { readonly kind: "Go"; readonly target: OpenTarget; readonly disposition: "Follow" | "Fork";
      readonly beside?: { readonly href: string | null } | null }
  | { readonly kind: "Link"; readonly source: ItemLinkSource };

type RowBase = Readonly<{ verb: VerbId; word: string; key: string; slot: Slot; current?: HereRow["current"] }>;
export type Row = RowBase & (
  | { readonly kind: "Act"; readonly choice: Choice }
  | { readonly kind: "Turn"; readonly choice: Choice; readonly ask: Ask }
  | { readonly kind: "Blocked"; readonly reason: string }
);

type LiveLine = Readonly<{ read: () => string; subscribe: (changed: () => void) => () => void }>;
export type Menu = Readonly<{ head: MenuHead; rows: readonly [Row, ...Row[]]; line?: LiveLine }>;

export type AddRow = (verb: VerbId, choice: Choice, reason?: string, key?: string, word?: string) => void;
export type BlockRow = (verb: VerbId, reason: string, key?: string, word?: string) => void;

const offline = "needs a connection.";
const ownerOnly = "only its owner can do this.";

function blockedRow(verb: VerbId, reason: string, key: string = verb, word = verbDefinition(verb).word): Row {
  return { kind: "Blocked", verb, word, key, reason, slot: verbDefinition(verb).slot };
}

function actionRow(title: string, verb: VerbId, choice: Choice, key: string = verb, word?: string): Row {
  const definition = verbDefinition(verb);
  const labels = { verb, word: word ?? definition.word, key, slot: definition.slot };
  return definition.class === "Destroy" ? { ...labels, kind: "Turn", choice, ask: definition.ask(title) }
    : { ...labels, kind: "Act", choice };
}

function placeRows(title: string, here: readonly HereRow[]): Row[] {
  return here.map(row => {
    const { verb, key, word, current } = row;
    const projected = row.kind === "Blocked" ? blockedRow(verb, row.reason, key, word)
      : actionRow(title, verb, row.kind === "Destination"
        ? { kind: "Go", target: row.target, disposition: "Follow", beside: row.beside }
        : row.kind === "Review" ? row.choice : { kind: "Here", run: row.run, checked: row.checked }, key, word);
    return { ...projected, slot: projected.slot === "Go" ? "Here" : projected.slot, current };
  });
}

function orderedMenu(head: MenuHead, rows: readonly Row[], line?: LiveLine): Menu | null {
  const [first, ...rest] = SLOTS.flatMap(slot => rows.filter(row => row.slot === slot));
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
    case "Capture": addPins(thing.ref, subject.head.title, device, device.busy(thing.ref), { selection: "publication", blocked: null }, add); break;
    case "Message": {
      const { ref, turn, retry } = thing;
      const { title } = subject.head;
      if (retry === "Navigate") {
        if (turn.can_retry) add("RetryAnswer", { kind: "Resource", act: "RetryTurn", ref, title, questionId: turn.user_message_id }, device.admissionReason);
      } else if (retry) rows.push(...placeRows(title, [retry]));
      if (turn.can_delete) add("DeleteTurn", { kind: "Resource", act: "DeleteTurn", ref, title, runId: turn.run_id },
        busyReason(device.busy(ref), "DeleteTurn", device.admissionReason));
      break;
    }
    case "External": externalChoices(thing, device, add, block); break;
    case "Contributor":
    case "OracleReading": {
      const ref = `${thing.kind === "Contributor" ? "contributor" : "oracle_reading"}:${thing.id}`;
      resourceRows(add, ref, subject.head.title).chatAndShare(device.admissionReason);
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

const documentProgress = {
  mark: { Finished: "MarkUnread", InProgress: "MarkFinished", Unread: "MarkFinished" },
  undo: { finished: "UndoMarkFinished", unread: "UndoMarkFinished" },
} as const;
const episodeProgress = {
  mark: { Finished: "MarkUnplayed", InProgress: "MarkPlayed", Unread: "MarkPlayed" },
  undo: { finished: "UndoMarkPlayed", unread: "UndoMarkPlayed" },
} as const;
const refreshBlock = {
  PermissionDenied: ownerOnly,
  TemporarilyUnavailable: "available once this source finishes processing.",
};

function addPins(ref: PinRef, title: string, { online, pins }: Device, busy: ReturnType<Device["busy"]>,
  entitlement: Parameters<typeof pinOffers>[0]["entitlement"], add: AddRow) {
  for (const offer of pinOffers({ ref, ...pins, online, busy: busy.has("Download"), entitlement }))
    add(offer.kind, { kind: "Resource", act: "Pin", ref, title, offer }, offer.reason);
}

function mediaChoices(thing: MediaThing, device: Device, add: AddRow, block: BlockRow) {
  const { summary } = thing;
  const id = summary.media_id;
  const ref = `media:${id}` as const;
  const busy = device.busy(ref);
  const { playback, queue, queueReason, refresh } = device.media(id);
  const facts = summary.verbs;
  const episode = summary.media_kind === "podcast_episode";
  const remote = device.online ? undefined : offline;
  const control = (intent: MediaIntent, reason?: string) => add(intent.verb, { kind: "Media", thing, ...intent }, reason);
  const { choose: resource, review, chatAndShare } = resourceRows(add, ref, summary.title);
  const playbackReason = busyReason(busy, "Playback", undefined);
  const play = () => control({ verb: playback }, playbackReason);
  if (summary.can_play) {
    play();
    if (thing.playbackSource) control({ verb: "PlayFromHere", source: thing.playbackSource }, playbackReason);
    control({ verb: "PlayNext", queue }, queueReason);
    control({ verb: "AddToQueue", queue }, queueReason);
  } else if (playback !== "Play") play();
  if (facts.transcript) {
    const rows = {
      not_requested: { verb: "Transcribe", reason: remote },
      failed_provider: { verb: "RetryTranscript", reason: busyReason(busy, "Transcript", remote) },
      queued: { verb: "OpenTranscript", reason: "the transcript is being made." },
      running: { verb: "OpenTranscript", reason: "the transcript is being made." },
      unavailable: { verb: "OpenTranscript", reason: "no transcript is available." },
      ready: { verb: "OpenTranscript", reason: undefined },
      partial: { verb: "OpenTranscript", reason: undefined },
    } satisfies Record<Schema<"TranscriptState">, {
      verb: "Transcribe" | "RetryTranscript" | "OpenTranscript"; reason: string | undefined;
    }>;
    const { verb, reason } = rows[facts.transcript];
    control({ verb }, reason);
  }

  const progress = episode ? episodeProgress : documentProgress;
  control({ verb: progress.mark[summary.consumption.state] }, busyReason(busy, "Consumption", remote));
  undoRows(device, ref, progress.undo, resource, remote);
  lecternRow(device.lectern(id, busy.has("LecternMembership")), (verb, control) => resource(verb, { act: "Lectern", id, control }), block);
  resource("Libraries", { act: "MediaLibraries", id }, remote);
  if (facts.feed_entry === "NotInAll" && episode) control({ verb: "AddToAll" }, busyReason(busy, "AddEpisodeToAll", remote));

  addPins(ref, summary.title, device, busy, facts.downloadable ? { selection: pinSelection(summary.media_kind), blocked: null } : null, add);

  chatAndShare(remote);
  review("Metadata", { kind: "Metadata", subject: { kind: "Media", mediaId: id, jobId: null } }, remote);
  if (facts.source_url) resource("OpenSource", { act: "OpenLink", id: "OpenSource", href: facts.source_url,
    invalid: "couldn’t open this source." });
  if (facts.has_file) control({ verb: "DownloadOriginal" }, remote);
  if (refresh?.kind === "Reload")
    control({ verb: "ReloadSourceRefresh" }, refresh.canReload ? undefined : "update nexus to continue.");
  else if (refresh)
    control({ verb: "RetrySourceRefresh", pending: refresh }, refresh.kind === "sending" ? "already sending." : remote);
  else if (facts.refresh?.kind === "Admitted")
    control({ verb: "RefreshSource", attemptId: facts.refresh.expected_attempt_id }, remote);
  else if (facts.refresh?.kind === "Blocked")
    block("RefreshSource", refreshBlock[facts.refresh.reason]);
  for (const recovery of facts.recovery) {
    const { offer } = recovery;
    control({ verb: offer.kind, offer }, recovery.blocked ? ownerOnly : busyReason(busy, offer.kind, remote));
  }
  if (facts.progress_resettable) control({ verb: "ResetProgress" }, busyReason(busy, "ResetProgress", remote));
  if (facts.feed_entry === "InAll")
    review("RemoveFromAll", { kind: "RemoveFeedEntry", mediaId: id, title: summary.title }, remote);
  if (facts.feed_entry === "None") control({ verb: "RemoveFromNexus" }, facts.can_delete ? busyReason(busy, "RemoveMedia", remote) : "only its owner can remove it.");
}
