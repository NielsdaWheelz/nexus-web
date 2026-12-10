import type { CollectionTarget } from "@/lib/consumption/api";
import type { FeedTarget } from "@/lib/feeds/api";
import type { VerbId } from "./catalog";
import type { ResourceIntent } from "./perform/command";
import { feedRef, type DiscoveryThing, type FeedReadThing, type FeedThing, type UnresolvedFeedFacts } from "./subject";
import type { AddRow, Device } from "./verbs";

export type FeedChoice = { readonly kind: "Feed" } & (
  | { readonly act: "Refresh"; readonly ref: string; readonly title: string; readonly id: string; readonly fact: string }
  | { readonly act: "RetryRead"; readonly retry: () => void }
);

const words = {
  podcast: {
    finished: "MarkAllPlayed", unread: "MarkAllUnplayed",
    undo: { finished: "UndoMarkPlayed", unread: "UndoMarkUnplayed" },
    refresh: "CheckEpisodes", checking: "checking for new episodes.", remove: "RemoveEpisodes",
  },
  article: {
    finished: "MarkAllFinished", unread: "MarkAllUnread",
    undo: { finished: "UndoMarkFinished", unread: "UndoMarkUnread" },
    refresh: "CheckArticles", checking: "checking for new articles.", remove: "RemoveArticles",
  },
} as const;

const unavailable = {
  NotFound: "this source is gone.",
  InvalidDiscoveryTarget: "this source link doesn’t work.",
};

function subscriptionReason(facts: UnresolvedFeedFacts, canonical: boolean) {
  switch (facts.kind) {
    case "Ready": return facts.resolution.kind === "Unavailable" ? unavailable[facts.resolution.reason] : undefined;
    case "Failed": return "couldn’t check the subscription.";
    case "Resolving": return canonical && facts.observedSubscribed !== null ? undefined : "checking the subscription.";
  }
}

function discoveryContext(metadata: DiscoveryThing["candidate"]) {
  const { title, target, kind_facts } = metadata.kind === "DiscoveryPodcast" ? metadata.candidate : metadata.preview;
  return { title, ref: `podcast:${target}`, target: { kind: "Discovery", target }, feedKind: "podcast", metadata, kind_facts } as const;
}

export function feedChoices(thing: FeedThing | FeedReadThing | DiscoveryThing, device: Device, add: AddRow) {
  const context = thing.kind === "Discovery" ? discoveryContext(thing.candidate) : {
    title: thing.feed.title, ref: feedRef(thing.feed),
    target: { kind: "Canonical", feed_id: thing.feed.id } satisfies FeedTarget, feedKind: thing.feed.kind,
  };
  const { title, ref, target, feedKind } = context;
  const remote = device.admissionReason;
  const choose = (verb: VerbId, intent: ResourceIntent, reason?: string, key?: string) =>
    add(verb, { kind: "Resource", ref, title, ...intent }, reason, key);
  const review = (verb: VerbId, overlay: Extract<ResourceIntent, { act: "Review" }>["overlay"], reason = remote) =>
    choose(verb, { act: "Review", overlay }, reason);
  const link = (verb: "OpenSource" | "OpenFeed", href: string) =>
    choose(verb, { act: "OpenLink", id: verb, href, invalid: "this source link doesn’t work." });
  const links = (website: string | null, url: string | null) => {
    if (website !== null) link("OpenSource", website);
    if (url !== null) link("OpenFeed", url);
  };
  const subscription = (subscribed: boolean, reason?: string) => {
    if (subscribed && target.kind === "Canonical")
      review("Unsubscribe", { kind: "UnsubscribeFeed", feedId: target.feed_id, feedKind, title, libraryId: null }, reason);
    else
      review("Subscribe", { kind: "SubscribeFeed", target, feedKind, title, libraryId: null }, reason);
  };
  const libraries = (reason?: string) => review("Libraries", { kind: "FeedLibraries", target, feedKind, title }, reason);

  if (thing.kind !== "Feed") {
    const { facts } = thing;
    const reason = remote ?? subscriptionReason(facts, thing.kind === "FeedRead");
    if (thing.kind === "FeedRead") libraries(reason);
    subscription(thing.kind === "FeedRead" && facts.kind !== "Ready" && facts.observedSubscribed === true, reason);
    if (facts.kind === "Failed")
      add("RetryFeedFacts", { kind: "Feed", act: "RetryRead", retry: facts.retry }, facts.retrying ? "in progress." : undefined);
    if ("metadata" in context) {
      choose("Metadata", { act: "Metadata", subject: context.metadata, remote: false });
      links(context.kind_facts.website_href, context.kind_facts.feed_href);
    }
    return;
  }

  const { id, kind, verbs } = thing.feed;
  const word = words[kind];
  const collection: Extract<CollectionTarget, { kind: "Feed" }> = { kind: "Feed", feed_id: id, feed_kind: kind };
  const selection = { ...collection, state: "all" } as const;
  review(word.finished, { kind: "CollectionConsumption", selection, desiredState: "finished", title });
  review(word.unread, { kind: "CollectionConsumption", selection, desiredState: "unread", title });
  review("AddUnfinishedToLectern", { kind: "CollectionLectern", target: collection, title });
  libraries();
  for (const undo of device.undo) {
    if (undo.target.kind === "Feed" && undo.target.feed_id === id)
      choose(word.undo[undo.appliedState], { act: "Undo", key: undo.commandKey },
        undo.phase === "Sending" ? "in progress." : remote, undo.commandKey);
  }
  subscription(verbs.subscribed);
  choose("Chat", { act: "Chat" }, remote);
  choose("Share", { act: "Share" }, remote);
  choose("Metadata", { act: "Metadata", subject: { kind: "Feed", feedId: id }, remote: true }, remote);
  if (kind === "podcast") {
    review("TranscribeAll", { kind: "TranscribePodcastEpisodes", podcastId: id, state: "all", title });
    review("PlaybackDefaults", { kind: "PodcastSettings", podcastId: id });
  }
  links(verbs.website_url, verbs.feed_url);
  add(word.refresh, { kind: "Feed", act: "Refresh", ref, title, id, fact: word.checking }, device.busy.has("RefreshFeed") ? "in progress." : remote);
  if (verbs.has_entries) review(word.remove, { kind: "RemoveFeedItems", feedId: id, feedKind: kind, title });
}
