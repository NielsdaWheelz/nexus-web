"use client";

import { useLayoutEffect, useRef, type MouseEvent, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import ItemLink from "@/components/resources/ItemLink";
import FeedAcquisitionDialog from "@/components/feeds/FeedAcquisitionDialog";
import FeedEntryRemovalDialog from "@/components/feeds/FeedEntryRemovalDialog";
import FeedStopDialog from "@/components/feeds/FeedStopDialog";
import LibrarySettingsDialog from "@/components/LibrarySettingsDialog";
import ResourceMetadataOverlay from "@/components/resources/ResourceMetadataOverlay";
import CollectionConsumptionDialog from "@/components/collections/CollectionConsumptionDialog";
import CollectionLecternDialog from "@/components/collections/CollectionLecternDialog";
import FeedLibrariesOverlay from "@/components/feeds/FeedLibrariesOverlay";
import PodcastTranscriptDialog from "@/components/podcasts/PodcastTranscriptDialog";
import PodcastSettingsOverlay from "@/components/podcasts/PodcastSettingsOverlay";
import type { ReturnFocusTarget } from "@/lib/ui/overlay";
import type { MountedOverlay } from "@/lib/actions/ResourceActionsProvider";
import { PaneReturnVisitScope } from "@/lib/workspace/paneReturnMemento";
import { useLatestWorkspace } from "@/lib/workspace/store";
import { activateTargetAnchor } from "@/lib/panes/targetLinkActivation";
import HabitHistoryDialog from "@/components/notes/HabitHistoryDialog";
import Dialog from "@/components/ui/Dialog";
import TodoDueChooser from "@/components/work/TodoDueChooser";
import TodoStatusChooser from "@/components/work/TodoStatusChooser";
import type {TodoChooser} from "@/lib/notes/work";
import {workHistoryKey} from "@/lib/notes/useWorkHistoryKeys";
import {useRenderEnvironment} from "@/lib/renderEnvironment/provider";

/**
 * The overlays verbs open, under one synthetic pane visit so their
 * pane-coupled controls have a scope. Each overlay loads its own facts;
 * account commands survive presentation dismissal.
 * metadata links capture the active origin at activation; only admitted
 * navigation dismisses the modal and relinquishes its trigger focus.
 */
export function ResourceOverlays({
  overlay,
  close,
}: {
  readonly overlay: MountedOverlay | null;
  readonly close: () => void;
}) {
  const workspace = useLatestWorkspace();
  const {platform} = useRenderEnvironment();
  const navigated = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (overlay?.kind !== "Metadata") navigated.current = null;
  }, [overlay?.kind]);
  const activateMetadataAnchor = (event: MouseEvent<HTMLElement> | KeyboardEvent<HTMLElement>) => {
    if (overlay?.kind !== "Metadata" || !overlay.open) return;
    const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
    if (!(anchor instanceof HTMLAnchorElement)) return;
    const current = workspace();
    const result = activateTargetAnchor({ event, anchor,
      runtime: { activateTarget: input => current.activateWorkspaceTarget({ ...input, originPaneId: current.state.active_primary_pane_id }) },
    });
    if (result === "handled-default" || result === "handled-new-pane") {
      navigated.current = overlay.key;
      close();
    }
  };
  return (
    <PaneReturnVisitScope
      visitId="resource-action-overlays"
      routeKey="resource-action-overlays"
    >
      {overlay?.kind === "LinkItem" ? <ItemLink key={overlay.key} source={overlay.source} open={overlay.open} onClose={close} returnFocusTo={overlay.anchor} returnFocusFallback={overlay.focusFallback} /> : null}
      {overlay?.kind === "HabitHistory" ? <div onKeyDown={event => workHistoryKey(overlay.history,event.nativeEvent,platform)}><HabitHistoryDialog key={overlay.key} open={overlay.open} noteRef={overlay.ref} local_date={overlay.local_date} history={overlay.history} onClose={close} returnFocusTo={overlay.anchor} returnFocusFallback={overlay.focusFallback}/></div> : null}
      {overlay?.kind === "TodoChooser" ? <TodoChooserDialog key={overlay.key} chooser={overlay.chooser}
        onClose={close} returnFocusTo={overlay.anchor} returnFocusFallback={overlay.focusFallback}/> : null}
      {overlay?.kind === "Metadata" ? (
        <div onClickCapture={activateMetadataAnchor} onKeyDownCapture={activateMetadataAnchor}>
          <ResourceMetadataOverlay
            key={overlay.key}
            open={overlay.open}
            subject={overlay.subject}
            returnFocusTo={() => {
              const anchor = overlay.anchor();
              return anchor?.isConnected ? anchor : overlay.focusFallback();
            }}
            returnFocusFallback={overlay.focusFallback}
            skipReturnFocus={() => navigated.current === overlay.key}
            onClose={close}
          />
        </div>
      ) : null}
      {overlay?.kind === "CollectionConsumption" ? <CollectionConsumptionDialog key={overlay.key} selection={overlay.selection} desiredState={overlay.desiredState} title={overlay.title} returnFocusTo={overlay.anchor} returnFocusFallback={overlay.focusFallback} onClose={close} /> : null}
      {overlay?.kind === "AddUnfinishedToLectern" ? <CollectionLecternDialog key={overlay.key} target={overlay.target} title={overlay.title} returnFocusTo={overlay.anchor} returnFocusFallback={overlay.focusFallback} onClose={close} /> : null}
      {overlay?.kind === "FeedLibraries" ? <FeedLibrariesOverlay key={overlay.key} target={overlay.target} feedKind={overlay.feedKind} title={overlay.title} successFocus={overlay.focusFallback} returnFocusTo={overlay.anchor} returnFocusFallback={overlay.focusFallback} positionRect={overlay.positionRect} onClose={close} /> : null}
      {overlay?.kind === "TranscribePodcastEpisodes" ? <PodcastTranscriptDialog key={overlay.key} podcastId={overlay.podcastId} title={overlay.title} state={overlay.state} returnFocusTo={overlay.anchor} returnFocusFallback={overlay.focusFallback} onClose={close} /> : null}
      {overlay?.kind === "LibrarySettings" ? (
        <LibrarySettingsDialog
          key={overlay.key}
          libraryId={overlay.libraryId}
          returnFocusTo={overlay.anchor}
          returnFocusFallback={overlay.focusFallback}
          onClose={close}
        />
      ) : null}
      {overlay?.kind === "PodcastSettings" ? (
        <PodcastSettingsOverlay
          key={overlay.key}
          podcastId={overlay.podcastId}
          returnFocusTo={overlay.anchor}
          returnFocusFallback={overlay.focusFallback}
          onClose={close}
        />
      ) : null}
      {overlay?.kind === "SubscribeFeed" ? <FeedAcquisitionDialog key={overlay.key} mode="follow" target={overlay.target} feedKind={overlay.feedKind} title={overlay.title} libraryId={overlay.libraryId} onAccepted={overlay.onAccepted} returnFocusTo={overlay.anchor} returnFocusFallback={overlay.focusFallback} onClose={close} /> : null}
      {overlay?.kind === "RemoveFeedEntry" ? <FeedEntryRemovalDialog key={overlay.key} mediaId={overlay.mediaId} title={overlay.title} returnFocusTo={overlay.anchor} returnFocusFallback={overlay.focusFallback} onClose={close} /> : null}
      {overlay?.kind === "UnsubscribeFeed" ? <FeedStopDialog key={overlay.key} feedId={overlay.feedId} feedKind={overlay.feedKind} title={overlay.title} libraryId={overlay.libraryId} items="keep" successFocus={overlay.successFocus ?? overlay.focusFallback} returnFocusTo={overlay.anchor} returnFocusFallback={overlay.focusFallback} onClose={close} /> : null}
      {overlay?.kind === "RemoveFeedItems" ? <FeedStopDialog key={overlay.key} feedId={overlay.feedId} feedKind={overlay.feedKind} title={overlay.title} libraryId={null} items="remove" returnFocusTo={overlay.anchor} returnFocusFallback={overlay.focusFallback} onClose={close} /> : null}
    </PaneReturnVisitScope>
  );
}

function TodoChooserDialog({chooser, onClose, returnFocusTo, returnFocusFallback}: {
  readonly chooser: TodoChooser; readonly onClose: () => void;
  readonly returnFocusTo: ReturnFocusTarget; readonly returnFocusFallback: ReturnFocusTarget;
}) {
  return <Dialog open title={chooser.kind === "Status" ? "status" : "due date"} onClose={onClose}
    returnFocusTo={returnFocusTo} returnFocusFallback={returnFocusFallback}>
    {chooser.kind === "Status"
      ? <TodoStatusChooser lifecycle={chooser.lifecycle} today={chooser.today} onChoose={lifecycle => {
        flushSync(onClose);
        chooser.choose({kind: "Status", lifecycle});
      }}/>
      : <TodoDueChooser date={chooser.date} today={chooser.today} onChoose={date => {
        flushSync(onClose);
        chooser.choose({kind: "DueDate", date});
      }}/>}
  </Dialog>;
}
