import type { ApiError } from "@/lib/api/client";
import type { ServerValue } from "@/lib/api/serverState";
import { feedTargetKey, type FeedActionResolution, type FeedActionResult, type FeedTarget } from "./api";

export type FeedActionFacts =
  | { readonly kind: "Ready"; readonly resolution: FeedActionResolution }
  | { readonly kind: "Resolving"; readonly observedSubscribed: boolean | null }
  | { readonly kind: "Failed"; readonly observedSubscribed: boolean | null; readonly error: ApiError; readonly retry: () => void; readonly retrying: boolean };

export type FeedActionSubject = {
  readonly target: FeedTarget;
  readonly feedKind: "podcast" | "article";
  readonly title: string;
  readonly facts: FeedActionFacts;
};

/** Retained facts can open canonical reviews; a failed read always blocks them. */
export function feedActionFacts(
  read: ServerValue<ReadonlyMap<string, FeedActionResult>>,
  target: FeedTarget,
  gate: { readonly kind: "Resolving" } | { readonly kind: "Failed"; readonly error: ApiError; readonly retry: () => void; readonly retrying: boolean } | null,
): FeedActionFacts {
  const result = read.status === "ready" ? read.data.get(feedTargetKey(target)) : undefined;
  const observedSubscribed = result?.resolution.kind === "Canonical" ? result.resolution.verbs.subscribed
    : result?.resolution.kind === "Discovery" ? false : null;
  if (gate?.kind === "Failed") return { ...gate, observedSubscribed };
  const error = read.status === "loading" ? null : read.error;
  if (error !== null) return {
    kind: "Failed", observedSubscribed, error, retry: read.refetch,
    retrying: read.status === "failed" ? read.retrying : read.status === "ready" && read.refreshing,
  };
  if (gate !== null) return { ...gate, observedSubscribed };
  if (read.status !== "ready" || read.refreshing) return { kind: "Resolving", observedSubscribed };
  if (result === undefined) throw new Error("feed action facts omitted a requested target");
  return { kind: "Ready", resolution: result.resolution };
}
