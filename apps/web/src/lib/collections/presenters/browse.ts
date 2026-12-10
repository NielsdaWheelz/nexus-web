/** Browse result rows keep catalogue identity separate from membership. */

import type { FeedActionFacts } from "@/lib/actions/inlineActions";
import {
  browsePreviewHref,
  type BrowseCandidate,
} from "@/lib/browse/api";
import { BROWSE_SOURCE_LABELS } from "@/lib/browse/query";
import { presentMedia } from "@/lib/collections/presenters/media";
import type { CollectionRowView } from "@/lib/collections/types";
import { selectMediaAuthors } from "@/lib/contributors/credits";
import { externalThing } from "@/lib/menus/external";
import { discoveryFeedThing } from "@/lib/menus/subject";
import type { MediaSubject } from "@/lib/media/mediaSummary";
import { assumeCanonicalResourceRef } from "@/lib/sharing/targets";

/** An InNexusMedia candidate carries its resolved media summary. */
export function presentBrowseCandidate(
  candidate: BrowseCandidate,
  continuations: Parameters<typeof externalThing>[1],
  podcast?: { readonly facts: FeedActionFacts; readonly revalidate: () => void },
): CollectionRowView {
  const { resolution } = candidate;
  const id = candidate.kind === "OwnedMedia"
    ? `${candidate.source}:owned:${candidate.resolution.action_ref}`
    : `${candidate.source}:target:${candidate.target}`;
  if (resolution.kind === "InNexusMedia") {
    return presentMedia(resolution.media_summary, {
      id,
      primary: {
        kind: "link",
        href: resolution.href,
      },
      resourceRef: assumeCanonicalResourceRef(resolution.action_ref),
      selected: false,
    });
  }
  if (candidate.kind === "OwnedMedia") {
    // justify-defect: the schema gives every owned candidate InNexusMedia.
    throw new Error("Owned browse candidate without a media resolution");
  }
  const source = BROWSE_SOURCE_LABELS[candidate.source];
  const local = podcast?.facts.kind === "Ready" && podcast.facts.resolution.kind === "Canonical" ? podcast.facts.resolution : null;
  if (candidate.kind === "Podcast" && podcast === undefined) throw new Error("podcast browse row requires current action facts");
  const preview = candidate.kind === "Podcast" ? local === null : resolution.kind === "Preview";
  const external: Extract<MediaSubject, { kind: "External" }> | null = candidate.kind !== "Podcast" && preview ? {
    kind: "External", target: candidate.target, title: candidate.title, contributors: candidate.contributors,
    media_kind: candidate.kind === "Epub" ? "epub" : candidate.kind === "Video" ? "video" : "web_article",
  } : null;
  return {
    presentation: "Index",
    id,
    kind: candidate.kind === "Podcast" ? "podcast" : "search_result",
    menu: candidate.kind === "Podcast" && podcast ? {
      thing: discoveryFeedThing({ kind: "DiscoveryPodcast", candidate }, podcast.facts), revalidate: podcast.revalidate,
    } : external ? { thing: externalThing(external, continuations), revalidate: () => {} } : undefined,
    resourceActions: external ? { kind: "Media", subject: external, knownDescriptor: null } : undefined,
    primary: {
      kind: "link",
      href: candidate.kind === "Podcast" ? local !== null ? `/podcasts/${local.feed_id}` : browsePreviewHref(candidate.target)
        : resolution.kind === "Preview" ? browsePreviewHref(candidate.target) : resolution.href,
      paneLabelHint: candidate.title,
    },
    title: { text: candidate.title },
    contributors:
      candidate.kind === "Podcast"
        ? candidate.contributors
        : selectMediaAuthors(candidate.contributors),
    publicationDate: null,
    context: {
      kind: "Text",
      text: preview ? source : `${source} · In Nexus`,
    },
    resourceRef: candidate.kind === "Podcast" ? local === null ? null : assumeCanonicalResourceRef(`podcast:${local.feed_id}`)
      : resolution.kind === "Preview" ? null : assumeCanonicalResourceRef(resolution.action_ref),
    selected: false,
  };
}
