import type { ArtworkSource } from "@/components/ui/Artwork";
import type { FeedActionFacts, FeedActionSubject } from "@/lib/feeds/actionFacts";
import type { PlaybackSource } from "@/lib/actions/playbackSource";
import type { MetadataSubject } from "@/lib/actions/subjects";
import type { Schema } from "@/lib/api/wire";
import type { CollectionSelection } from "@/lib/consumption/api";
import type { FeedActionResolution } from "@/lib/feeds/api";
import type { ExternalThing } from "./external";
import type { PlayerDescriptor } from "@/lib/player/playerRuntime";
import type { ItemLinkSource } from "@/lib/resourceGraph/links";
import type { ReturnFocusTarget } from "@/lib/ui/overlay";
import type { WorkspaceTargetActivationRequest, WorkspaceTargetDisposition } from "@/lib/workspace/targetActivation";
import type { AuthoredThing } from "./authored";
import type { VerbId } from "./catalog";
import type { ResourceChoice } from "./perform/command";

export type MediaThing = Readonly<{
  kind: "Media";
  href: string;
  summary: Schema<"MediaSummaryOut">;
  playbackSource: PlaybackSource | null;
  knownDescriptor: PlayerDescriptor | null;
}>;

export type LibraryThing = Readonly<{ kind: "Library"; library: Schema<"LibraryOut"> }>;
export type MessageThing = Readonly<{
  kind: "Message";
  ref: string;
  turn: Pick<Schema<"SearchMessageActionOwnerOut">, "run_id" | "user_message_id" | "can_retry" | "can_delete">;
  retry: "Navigate" | (HereControl & { readonly verb: "RetryTurnHere" }) | null;
}>;

type FeedIdentity = Readonly<{ id: string; kind: Schema<"FeedIndexItemOut">["kind"]; title: string }>;
type CanonicalFeed = Extract<FeedActionResolution, { kind: "Canonical" }>;
export type UnresolvedFeedFacts = Exclude<FeedActionFacts, { kind: "Ready" }>
  | { readonly kind: "Ready"; readonly resolution: Exclude<FeedActionResolution, CanonicalFeed> };
export type FeedThing = Readonly<{ kind: "Feed"; feed: FeedIdentity & { readonly verbs: Schema<"FeedVerbsOut"> } }>;
export type FeedReadThing = Readonly<{ kind: "FeedRead"; feed: FeedIdentity; facts: UnresolvedFeedFacts }>;
export type DiscoveryThing = Readonly<{
  kind: "Discovery";
  candidate: Extract<MetadataSubject, { kind: "DiscoveryPodcast" | "DiscoveryPodcastPreview" }>;
  facts: UnresolvedFeedFacts;
}>;
export type Thing = MediaThing | LibraryThing | MessageThing | ExternalThing | FeedThing | FeedReadThing | DiscoveryThing | AuthoredThing
  | { readonly kind: "Capture"; readonly ref: `x_capture:${string}` }
  | { readonly kind: "Contributor"; readonly id: string }
  | { readonly kind: "OracleReading"; readonly id: string } | { readonly kind: "Ref" };

export function feedRef({ id, kind }: FeedIdentity): string {
  return `${kind === "podcast" ? "podcast" : "feed"}:${id}`;
}

export function feedThing({ feed_id, feed_kind, title, verbs }: CanonicalFeed): FeedThing {
  return { kind: "Feed", feed: { id: feed_id, kind: feed_kind, title, verbs } };
}

function resolvedFeed<Unresolved>(facts: FeedActionFacts, unresolved: (facts: UnresolvedFeedFacts) => Unresolved): FeedThing | Unresolved {
  if (facts.kind !== "Ready") return unresolved(facts);
  const { resolution } = facts;
  return resolution.kind === "Canonical" ? feedThing(resolution) : unresolved({ kind: "Ready", resolution });
}

export function canonicalFeedThing({ target, feedKind, title, facts }: FeedActionSubject): FeedThing | FeedReadThing | null {
  return resolvedFeed<FeedReadThing | null>(facts, facts => target.kind === "Canonical"
    ? { kind: "FeedRead", feed: { id: target.feed_id, kind: feedKind, title }, facts }
    : null);
}

export function discoveryFeedThing(candidate: DiscoveryThing["candidate"], facts: FeedActionFacts): FeedThing | DiscoveryThing {
  return resolvedFeed<DiscoveryThing>(facts, facts => ({ kind: "Discovery", candidate, facts }));
}

export type MenuHead = Readonly<{ title: string; byline?: string | null; cover?: ArtworkSource }>;
export type OpenTarget = Omit<WorkspaceTargetActivationRequest, "disposition">
  | { readonly kind: "Activate"; readonly activate: (disposition: WorkspaceTargetDisposition) => void }
  | { readonly kind: "External"; readonly href: string };
export type MenuOrigin = Readonly<{
  opener: HTMLElement | null;
  returnFocus: ReturnFocusTarget;
  paneId: string | null;
  menuRect: DOMRectReadOnly | null;
  word: string;
}>;
export type HereChoice = Readonly<{ kind: "Here"; run: (origin: MenuOrigin) => void | Promise<void>; checked?: boolean }>;

type HereAddress = Readonly<{
  verb: VerbId;
  key?: string;
  word?: string;
  current?: "page" | "location";
}>;

export type HereControl = HereAddress & (
  | { readonly kind: "Available"; readonly run: HereChoice["run"]; readonly checked?: boolean }
  | { readonly kind: "Destination";
      readonly verb: "Open" | "BrowsePodcasts" | "BrowseFeeds" | "NoteHome" | "ReviewPosition" | "ReadingRecord" | "Imports" | "Downloads" | "Settings";
      readonly target: OpenTarget;
      readonly beside: { readonly href: string | null } | null }
  | { readonly kind: "Blocked"; readonly reason: string }
);
type Review = ResourceChoice<"Review">;
type FeedSelection = Extract<CollectionSelection, { kind: "Feed" }>;
type MarkView<State extends "finished" | "unread"> = Review & {
  readonly overlay: Extract<Review["overlay"], { kind: "CollectionConsumption" }> & {
    readonly desiredState: State;
    readonly selection: FeedSelection & { readonly state: Exclude<FeedSelection["state"], "all"> };
  };
};
type TranscribeView = Extract<Review["overlay"], { kind: "TranscribePodcastEpisodes" }>;
export type HereReview = HereAddress & { readonly kind: "Review" } & (
  | { readonly verb: "MarkViewPlayed" | "MarkViewFinished"; readonly choice: MarkView<"finished"> }
  | { readonly verb: "MarkViewUnplayed" | "MarkViewUnread"; readonly choice: MarkView<"unread"> }
  | { readonly verb: "TranscribeView"; readonly choice: Review & {
      readonly overlay: TranscribeView & { readonly state: Exclude<TranscribeView["state"], "all"> };
    } }
);
export type HereRow = HereControl | HereReview;

export type Subject = Readonly<{
  head: MenuHead;
  thing: Thing;
  open: OpenTarget | null;
  link: ItemLinkSource | null;
  here: readonly HereRow[];
  revalidate: () => void;
}>;
