"use client";

// The Nexus mount: one controller, the desktop palette or the phone's sheet and disc.
import { useRef } from "react";
import { flushSync } from "react-dom";
import { useOutcome } from "@/components/feedback/Feedback";
import ImportDoors from "@/components/imports/ImportDoors";
import { PlayerWitness } from "@/components/player/PlayerWitness";
import NexusButton from "@/components/switchboard/NexusButton";
import SwitchboardTask from "@/components/switchboard/SwitchboardTask";
import DesktopNexus from "./desktop/DesktopNexus";
import { useNexusController } from "./useNexusController";

export default function Nexus() {
  const controller = useNexusController();
  const { say } = useOutcome();
  const buttonRef = useRef<HTMLButtonElement>(null);
  // Presentation waits for the viewport; document doors keep their one lifetime.
  return (
    <>
      <ImportDoors admit={controller.admitImport} />
      {controller.open && !controller.hydrated ? null : controller.isMobile ? <>
        <SwitchboardTask controller={controller} />
        <PlayerWitness paletteOpen={controller.open}>{witness => <NexusButton
          {...witness}
          buttonRef={buttonRef}
          paneCount={controller.panes.length}
          open={controller.open}
          onOpen={() => {
            buttonRef.current?.focus({ preventScroll: true });
            controller.openRoot();
          }}
          onSwipe={input => {
            // Let the landing pane register its room before the stage speaks for it.
            const result = flushSync(() => controller.activateAdjacentPane(input));
            if (result === null) return;
            const fact = result.kind === "Unchanged" ? input.direction === "Next" ? "last pane" : "first pane"
              : controller.panes.find(pane => pane.id === result.paneId)?.presentation.title;
            if (fact) say({ fact });
          }}
        />}</PlayerWitness>
      </> : <DesktopNexus controller={controller} />}
    </>
  );
}
