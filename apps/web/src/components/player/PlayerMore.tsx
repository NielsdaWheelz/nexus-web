"use client";

import type { RefObject } from "react";
import { useThingMenu } from "@/components/menus/useThingMenu";
import OverflowMenuButton from "@/components/ui/OverflowMenuButton";
import type { HereRow, MenuOrigin } from "@/lib/menus/subject";
import { placeMenu } from "@/lib/menus/verbs";
import type { BarKey } from "@/lib/player/barModel";
import { usePlayerPresentation } from "@/lib/player/presentation";
import * as Player from "@/lib/player/playerRuntime";
import type { ReturnFocusTarget } from "@/lib/ui/overlay";
import { useLatestWorkspace } from "@/lib/workspace/store";

/** The keys a narrow bar sheds, in bar order. */
export type Shed = Extract<BarKey, "previous" | "next" | "chapters" | "upNext">;
const SHED: readonly Shed[] = ["previous", "next", "chapters", "upNext"];

/** Container queries decide which keys move into More. Read them at admission. */
export default function PlayerMore({ keys, shedRefs, onChapters, onUpNext, onOpened, triggerRef, returnFocusTo, className }: {
  readonly keys: ReadonlyMap<BarKey, "Enabled" | "Disabled">;
  readonly shedRefs: Readonly<Record<Shed, RefObject<HTMLElement | null>>>;
  readonly onChapters: (position: DOMRectReadOnly | null) => void;
  readonly onUpNext: (position: DOMRectReadOnly | null) => void;
  readonly onOpened: () => void;
  readonly triggerRef: (node: HTMLButtonElement | null) => void;
  readonly returnFocusTo: ReturnFocusTarget;
  readonly className: string;
}) {
  const commands = Player.usePlayerCommands();
  const { state } = Player.usePlayerSession();
  const presentation = usePlayerPresentation();
  const latestWorkspace = useLatestWorkspace();
  const { more } = useThingMenu(() => {
    const actions = {
      previous: ["PlayerPrevious", commands.previous], next: ["PlayerNext", commands.next],
      chapters: ["PlayerChapters", ({ menuRect }: MenuOrigin) => onChapters(menuRect)],
      upNext: ["PlayerQueue", ({ menuRect }: MenuOrigin) => onUpNext(menuRect)],
    } as const;
    const here: HereRow[] = [];
    for (const key of SHED) {
      const available = keys.get(key);
      if (available === undefined || shedRefs[key].current?.getClientRects().length !== 0) continue;
      const [verb, run] = actions[key];
      here.push(available === "Enabled" ? { kind: "Available", verb, run }
        : { kind: "Blocked", verb, reason: "unavailable for this episode." });
    }
    here.push({ kind: "Available", verb: "StopPlayback", run: commands.stop },
      { kind: "Available", verb: "HidePlayer", run: presentation.hide });
    if (state.kind === "Loaded") {
      const { media_id } = state.source.descriptor;
      const open = (kind: "Follow" | "Fork") => {
        const workspace = latestWorkspace();
        workspace.activateWorkspaceTarget({ target: { href: `/media/${media_id}` }, originPaneId: workspace.state.active_primary_pane_id,
          disposition: { kind } });
        onOpened();
      };
      here.push({ kind: "Available", verb: "OpenEpisode", run: () => open("Follow") },
        { kind: "Available", verb: "OpenEpisodeBeside", run: () => open("Fork") });
    }
    return placeMenu({ title: "player actions" }, here);
  }, { returnFocus: returnFocusTo });
  return <OverflowMenuButton {...more} ref={triggerRef} aria-label="more player actions" className={className}
    aria-disabled={keys.get("more") === "Disabled" || undefined} />;
}
