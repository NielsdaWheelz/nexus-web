"use client";

import { useEffect } from "react";
import { useRenderEnvironment } from "@/lib/renderEnvironment/provider";
import { matchesShortcut, SHORTCUTS } from "@/lib/shortcuts";
import { isEditableTarget } from "@/lib/ui/eventTarget";
import { hasWorkspaceNavigationBlocker } from "@/lib/ui/overlay";
import { useLatestWorkspace } from "@/lib/workspace/store";

export function useDeskKeybindings({
  onActivated,
  onShelveRefused,
}: {
  readonly onActivated: (paneId: string) => void;
  readonly onShelveRefused: () => void;
}): void {
  const latestWorkspace = useLatestWorkspace();
  const { platform } = useRenderEnvironment();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isEditableTarget(event.target) || hasWorkspaceNavigationBlocker()) return;
      const key = (["pane-next", "pane-previous", "pane-shelve", "pane-alone"] as const)
        .find(id => matchesShortcut(SHORTCUTS[id], event, platform));
      if (!key) return;
      const workspace = latestWorkspace();
      const current = workspace.state.active_primary_pane_id;
      if (key === "pane-shelve") {
        const result = workspace.shelvePane(current);
        if (result === "OnlyShownPane" || result === "Shelved") event.preventDefault();
        if (result === "OnlyShownPane") onShelveRefused();
      } else if (key === "pane-alone") {
        const result = workspace.openPaneAlone(current);
        if (!result) return;
        event.preventDefault();
        onActivated(result.paneId);
      } else {
        event.preventDefault();
        const result = workspace.activateAdjacentPane({ direction: key === "pane-next" ? "Next" : "Previous" });
        if (result.kind === "Activated") onActivated(result.paneId);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [latestWorkspace, platform, onActivated, onShelveRefused]);
}
