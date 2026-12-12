import type { FeedTarget } from "@/lib/feeds/api";
import { busyReason, collectionRows, documentCollectionWords, resourceRows, undoRows } from "./collection";
import type { Device } from "./device";
import { feedRef, type DiscoveryThing, type FeedReadThing, type FeedThing, type UnresolvedFeedFacts } from "./subject";
import type { AddRow } from "./verbs";

export type FeedChoice = { readonly kind: "Feed"; readonly retry: () => void };

const words = {
  podcast: {
    finished: "MarkAllPlayed", unread: "MarkAllUnplayed",
    undo: { finished: "UndoMarkPlayed", unread: "UndoMarkUnplayed" },
    refresh: "CheckEpisodes", checking: "checking for new episodes.", remove: "RemoveEpisodes",
  },
  article: {
    ...documentCollectionWords,
    refresh: "CheckArticles", checking: "checking for new articles.", remove: "RemoveArticles",
  },
} as const;

const unavailable = {
  NotFound: "this source is gone.",
  InvalidDiscoveryTarget: "this source link doesn’t work.",
};

function unresolvedSubscription(facts: UnresolvedFeedFacts, canonical: boolean) {
  if (facts.kind === "Ready") return { subscribed: false,
    reason: facts.resolution.kind === "Unavailable" ? unavailable[facts.resolution.reason] : undefined };
  const observed = canonical ? facts.observedSubscribed : null;
  return { subscribed: observed === true, reason: facts.kind === "Failed" ? "couldn’t check the subscription."
    : observed === null ? "checking the subscription." : undefined };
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
  const { choose, review, chatAndShare } = resourceRows(add, ref, title);
  const link = (verb: "OpenSource" | "OpenFeed", href: string) =>
    choose(verb, { act: "OpenLink", id: verb, href, invalid: "this source link doesn’t work." });
  const links = (website: string | null, url: string | null) => {
    if (website !== null) link("OpenSource", website);
    if (url !== null) link("OpenFeed", url);
  };
  const subscription = (subscribed: boolean, reason = remote) => {
    if (subscribed && target.kind === "Canonical")
      review("Unsubscribe", { kind: "UnsubscribeFeed", feedId: target.feed_id, feedKind, title, libraryId: null }, reason);
    else
      review("Subscribe", { kind: "SubscribeFeed", target, feedKind, title, libraryId: null }, reason);
  };
  const libraries = (reason = remote) => review("Libraries", { kind: "FeedLibraries", target, feedKind, title }, reason);

  if (thing.kind !== "Feed") {
    const { facts } = thing;
    const canonical = target.kind === "Canonical";
    const { subscribed, reason: observation } = unresolvedSubscription(facts, canonical);
    const reason = remote ?? observation;
    if (canonical) libraries(reason);
    subscription(subscribed, reason);
    if (facts.kind === "Failed")
      add("RetryFeedFacts", { kind: "Feed", retry: facts.retry }, facts.retrying ? "in progress." : undefined);
    if ("metadata" in context) {
      review("Metadata", { kind: "Metadata", subject: context.metadata });
      links(context.kind_facts.website_href, context.kind_facts.feed_href);
    }
    return;
  }

  const { id, kind, verbs } = thing.feed;
  const word = words[kind];
  collectionRows({ kind: "Feed", feed_id: id, feed_kind: kind }, title, word, review, remote);
  libraries();
  undoRows(device, `feed:${id}`, word.undo, choose, remote);
  subscription(verbs.subscribed);
  chatAndShare(remote);
  review("Metadata", { kind: "Metadata", subject: { kind: "Feed", feedId: id } }, remote);
  if (kind === "podcast") {
    review("TranscribeAll", { kind: "TranscribePodcastEpisodes", podcastId: id, state: "all", title }, remote);
    review("PlaybackDefaults", { kind: "PodcastSettings", podcastId: id }, remote);
  }
  links(verbs.website_url, verbs.feed_url);
  choose(word.refresh, { act: "RefreshFeed", feedId: id, fact: word.checking }, busyReason(device.busy(ref), "RefreshFeed", remote));
  if (verbs.has_entries) review(word.remove, { kind: "RemoveFeedItems", feedId: id, feedKind: kind, title }, remote);
}
