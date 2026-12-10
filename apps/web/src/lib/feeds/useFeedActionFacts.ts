"use client";

// One containing view owns the complete loaded target set. Local reads are
// sequential batches; only their complete result can authorize a new command.
// Retained canonical facts can open a review while a same-key refresh runs.
// Re-admission retires old facts before the reconnect reread begins.

import { useAuthenticatedAccount } from "@/lib/account/authenticatedAccount";
import { useChangeStamp } from "@/lib/api/changes";
import { useServerValue, type ServerValue, type Visit } from "@/lib/api/serverState";
import { useRefreshStamp } from "@/lib/consumption/refresh";
import { LIVE_SOURCE } from "@/lib/catalog/types";
import { useRemoteGeneration } from "@/lib/native/admissionHooks";
import { usePaneIsActive, usePaneIsPresented } from "@/lib/panes/paneRuntime";
import { feedTargetKey, resolveFeedActionFacts, type FeedActionResolution, type FeedActionResult, type FeedTarget } from "@/lib/feeds/api";

import { definePaneVisitDataKey } from "@/lib/workspace/paneReturnMemento";

type ActionFacts = ReadonlyMap<string, FeedActionResult>;
interface Snapshot {
  stale: string;
  items: ActionFacts;
}
const EMPTY: ActionFacts = new Map();

export function useFeedActionFacts(input: {
  scope: string;
  targets: readonly FeedTarget[];
  refresh: string;
}): ServerValue<ActionFacts> {
  const { accountId } = useAuthenticatedAccount();
  const stamp = useChangeStamp("Feeds", "Libraries");
  const admissionGeneration = useRemoteGeneration();
  const active = usePaneIsActive();
  const visible = usePaneIsPresented();
  const foreground = useRefreshStamp(active && visible, 0);
  const stale = JSON.stringify([stamp, input.refresh, foreground, admissionGeneration]);
  const targets = [...new Map(input.targets.map(target => [feedTargetKey(target), target])).entries()]
    .sort(([a], [b]) => a.localeCompare(b));
  const read = useServerValue<Snapshot>({
    key: targets.length === 0 ? null : JSON.stringify(["Podcast.ActionFacts", accountId, input.scope, targets.map(([key]) => key)]),
    stale,
    visit: definePaneVisitDataKey<Visit<Snapshot>>(`Podcast.ActionFacts:${input.scope}`),
    load: async signal => {
      const items: FeedActionResult[] = [];
      const canonical = new Map<string, Extract<FeedActionResolution, { kind: "Canonical" }>>();
      for (let offset = 0; offset < targets.length; offset += 100) {
        signal.throwIfAborted();
        const chunk = await resolveFeedActionFacts(targets.slice(offset, offset + 100).map(([, target]) => target), signal);
        items.push(...chunk);
        for (const item of chunk) {
          if (item.resolution.kind === "Canonical") canonical.set(item.resolution.feed_id, item.resolution);
        }
      }
      return {
        stale,
        items: new Map(items.map(item => {
          if (item.resolution.kind !== "Canonical") return [feedTargetKey(item.target), item];
          // justify-type-assertion: every canonical item above records its id; the last batch wins for all aliases.
          const resolution = canonical.get(item.resolution.feed_id)!;
          return [feedTargetKey(item.target), { ...item, resolution }];
        })),
      };
    },
  });
  if (targets.length === 0) return { status: "ready", data: EMPTY, source: LIVE_SOURCE, acceptedStale: stale, fresh: true, generation: 0, error: null, refreshing: false, refetch: read.refetch, revalidate: read.revalidate };
  if (read.status !== "ready") return read;
  return { ...read, data: read.data.items, refreshing: read.refreshing || (read.error === null && read.data.stale !== stale) };
}
