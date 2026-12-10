"use client";

import { useSyncExternalStore } from "react";
import FeedSubscriptionIcon from "@/components/feeds/FeedSubscriptionIcon";
import Button from "@/components/ui/Button";
import { useActionRuntime } from "@/lib/actions/ResourceActionsProvider";
import { verbDefinition, type VerbId } from "@/lib/menus/catalog";
import type { Subject } from "@/lib/menus/subject";
import { verbs } from "@/lib/menus/verbs";
import { runChoice } from "@/lib/menus/perform";
import { deviceFor } from "./MenuHost";

const playback = ["Play", "Pause", "Resume", "Replay"] as const;
const lectern = ["AddToLectern", "RemoveFromLectern", "CheckLectern", "RetryLectern"] as const;
export const mediaRowGlyphs = [...playback, ...lectern, "AddToAll"] as const satisfies readonly VerbId[];
export const mediaHeaderGlyphs = [...playback, ...lectern, "Libraries"] as const satisfies readonly VerbId[];
export const feedRowGlyphs = ["Subscribe", "Unsubscribe", "Libraries"] as const satisfies readonly VerbId[];
export const externalRowGlyphs = [...lectern, "RetryExternal",
  "Libraries"] as const satisfies readonly VerbId[];
const subscriptions: Partial<Record<VerbId, boolean>> = { Subscribe: false, Unsubscribe: true };
const controlKeys: ReadonlyMap<VerbId, string> = new Map([
  ...playback.map(verb => [verb, "Playback"] as const),
  ...lectern.map(verb => [verb, "LecternMembership"] as const),
  ["Subscribe", "FeedSubscription"], ["Unsubscribe", "FeedSubscription"],
]);

export default function Glyphs({ subject, show, returnFocus }: {
  readonly subject: Subject;
  readonly show: readonly VerbId[];
  readonly returnFocus: () => HTMLElement | null;
}) {
  const runtime = useActionRuntime();
  const { busy } = runtime;
  const activity = useSyncExternalStore(busy.subscribe, busy.keys, busy.keys);
  const menu = verbs(subject, deviceFor(runtime, subject.thing, activity));
  return menu?.rows.map(row => {
    if (!show.includes(row.verb)) return null;
    const { glyph: Glyph, popup } = verbDefinition(row.verb);
    const subscribed = subscriptions[row.verb];
    const icon = subscribed === undefined ? Glyph && <Glyph /> : <FeedSubscriptionIcon subscribed={subscribed} />;
    if (!icon) return null;
    const reason = row.kind === "Blocked" ? row.reason : undefined;
    return <Button key={controlKeys.get(row.verb) ?? row.key} iconOnly icon={icon} aria-label={row.word} aria-haspopup={popup}
      tooltip={{ text: reason === undefined ? row.word : `${row.word}: ${reason}` }}
      aria-disabled={reason !== undefined || undefined} aria-description={reason}
      data-row-actions-control=""
      onPointerDown={event => event.stopPropagation()}
      onClick={event => {
        event.stopPropagation();
        if (row.kind !== "Act") return;
        const opener = event.currentTarget;
        void runChoice(row, {
          opener, returnFocus, paneId: opener.closest<HTMLElement>("[data-pane-id]")?.dataset.paneId ?? null,
          menuRect: null, word: row.word,
        }, runtime.ctx, runtime.run, subject.revalidate);
      }} />;
  });
}
