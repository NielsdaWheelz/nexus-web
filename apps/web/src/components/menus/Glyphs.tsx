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

export const mediaRowGlyphs = ["Play", "Pause", "Resume", "Replay", "AddToLectern", "RemoveFromLectern",
  "CheckLectern", "RetryLectern", "AddToAll"] as const satisfies readonly VerbId[];
export const feedRowGlyphs = ["Subscribe", "Unsubscribe", "Libraries"] as const satisfies readonly VerbId[];
export const externalRowGlyphs = ["AddToLectern", "RemoveFromLectern", "CheckLectern", "RetryLectern", "RetryExternal",
  "Libraries"] as const satisfies readonly VerbId[];
const subscriptions: Partial<Record<VerbId, boolean>> = { Subscribe: false, Unsubscribe: true };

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
    if (row.kind === "Line" || !show.includes(row.verb)) return null;
    const { glyph: Glyph } = verbDefinition(row.verb);
    const subscribed = subscriptions[row.verb];
    const icon = subscribed === undefined ? Glyph && <Glyph /> : <FeedSubscriptionIcon subscribed={subscribed} />;
    if (!icon) return null;
    return <Button key={subscribed === undefined ? row.key : "FeedSubscription"} iconOnly icon={icon} aria-label={row.word}
      tooltip={{ text: row.kind === "Blocked" ? `${row.word}: ${row.reason}` : row.word }}
      aria-disabled={row.kind === "Blocked" || undefined} data-row-actions-control=""
      onPointerDown={event => event.stopPropagation()}
      onClick={event => {
        event.stopPropagation();
        if (row.kind !== "Act") return;
        const opener = event.currentTarget;
        void runChoice(row, {
          opener, returnFocus, paneId: opener.closest<HTMLElement>("[data-pane-id]")?.dataset.paneId ?? null,
          menuRect: null, word: row.word, openIntent: "default",
        }, runtime.ctx, runtime.run, subject.revalidate);
      }} />;
  });
}
