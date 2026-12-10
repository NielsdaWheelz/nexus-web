"use client";

/** The complete occurrence index renders a measured window of ordinary rows.
 * Identity follows nearby and current/focused/open occurrences.
 * Every edit captures the displayed manifest's authority; playback owns feedback, and an edit's
 * success says nothing: focus lands on the moved row or a neighbour, whose position is read. */
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type KeyboardEvent } from "react";
import Button from "@/components/ui/Button";
import Artwork, { remoteArtwork } from "@/components/ui/Artwork";
import ResourceRow from "@/components/ui/ResourceRow";
import SortableList, { useSortableContact } from "@/components/sortable/SortableList";
import OverflowMenuButton from "@/components/ui/OverflowMenuButton";
import { useThingMenu } from "@/components/menus/useThingMenu";
import { IndexRowWindow } from "@/lib/collections/indexRowWindow";
import { directLinkSource } from "@/lib/resourceGraph/links";
import { MediaTitle } from "@/components/media/MediaIdentity";
import IndexBibliography from "@/components/resources/IndexBibliography";
import { Fact, Failed } from "@/components/feedback/Fact";
import type { OrderPresentation } from "@/lib/collections/types";
import type { HereRow } from "@/lib/menus/subject";
import type { WorkspaceTargetDisposition } from "@/lib/workspace/targetActivation";
import { useMediaRevalidate, useMediaSummaryIds } from "@/lib/media/MediaSummaryProvider";
import type { MediaSubject, MediaSummary } from "@/lib/media/mediaSummary";
import * as Icon from "@/lib/ui/icons";
import { useCatalogState } from "@/lib/catalog/provider";
import { catalogMedia } from "@/lib/catalog/selectors";
import { useRemoteAdmission } from "@/lib/native/admissionHooks";
import { usePins } from "@/lib/offline/PinProvider";
import { playingEpisode, queueBlock, usePlayerCommands, usePlayerSession, type QueueBlock } from "@/lib/player/playerRuntime";
import { QueueCommandError, type QueueCommand, type QueueEntry, type QueueManifest, type QueueRequest } from "@/lib/player/queue";
import { activateTargetAnchor, type TargetLinkActivationRuntime } from "@/lib/panes/targetLinkActivation";
import { useQueueWindow } from "./useQueueWindow";
import styles from "./QueuePanel.module.css";

type FocusRecovery = {
  readonly queueId: string;
  readonly ids: readonly string[];
  readonly trigger: Element | null;
  readonly opener: Element | null;
  readonly accepted: boolean;
};

type Send = (request: QueueRequest, focus: readonly string[] | null) => Promise<boolean>;
type Open = (href: string, disposition: WorkspaceTargetDisposition) => void;

const QueueRow = memo(function QueueRow({ entry, index, manifest, currentIndex, current, initialTarget, playing, failed, blocked, summary, title, send, rowElement, open }: {
  readonly entry: QueueEntry;
  readonly index: number;
  readonly manifest: QueueManifest;
  readonly currentIndex: number | null;
  readonly current: boolean;
  readonly initialTarget: boolean;
  readonly playing: boolean;
  readonly failed: boolean;
  readonly blocked: QueueBlock | null;
  readonly summary: MediaSummary | null;
  readonly title: string;
  readonly send: Send;
  readonly rowElement: (entryId: string) => HTMLElement | null;
  readonly open: Open;
}) {
  const subject: MediaSubject | null = summary === null ? null : { kind: "Stored", summary };
  const revalidate = useMediaRevalidate();
  const dispatch = (command: QueueCommand, focus: readonly string[] | null) =>
    send({ queue_id: manifest.queue_id, expected_revision: manifest.revision, command }, focus);
  const move = async (beforeEntryId: string | null) => {
    await dispatch({ kind: "move-before", entry_id: entry.id, before_entry_id: beforeEntryId }, [entry.id]);
  };
  const select = async (play: boolean) => {
    await dispatch({ kind: "select", entry_id: entry.id, play, position_ms: null }, null);
  };
  const href = `/media/${entry.media_id}`;
  const returnFocus = () => rowElement(entry.id)?.querySelector<HTMLElement>('[data-queue-action="more"]')
    ?? rowElement(entry.id)?.querySelector<HTMLElement>("[data-row-focusable]") ?? null;
  const dragContact = useSortableContact();
  const { thing, more } = useThingMenu(() => {
    const action = (verb: HereRow["verb"], run: () => Promise<void>): HereRow =>
      blocked === null ? { kind: "Available", verb, run } : { kind: "Blocked", verb, reason: blocked.reason };
    const here = [action("PlayFromHere", () => select(true))];
    const future = currentIndex !== null && index > currentIndex;
    if (future && index > currentIndex + 1) {
      here.push(action("MoveToNext", () => move(manifest.entries[currentIndex + 1]!.id)),
        action("MoveEarlier", () => move(manifest.entries[index - 1]!.id)));
    }
    if (future && index < manifest.entries.length - 1)
      here.push(action("MoveLater", () => move(manifest.entries[index + 2]?.id ?? null)));
    if (future || failed) here.push(action("RemoveFromQueue", async () => {
      const neighbors = [manifest.entries[index + 1], manifest.entries[index - 1]].flatMap(item => item === undefined ? [] : [item.id]);
      await dispatch({ kind: "remove", entry_id: entry.id, failed_current: failed }, neighbors);
    }));
    return {
      head: { title, cover: remoteArtwork(summary?.show?.image_url ?? null) },
      thing: summary === null ? { kind: "Ref" } : { kind: "Media", summary, href, playbackSource: null, knownDescriptor: null },
      open: { kind: "Activate", activate: disposition => open(href, disposition) },
      link: summary === null ? null : directLinkSource(`media:${entry.media_id}`, title),
      here, revalidate: () => revalidate([entry.media_id]),
    };
  }, { dragContact, returnFocus });
  return <ResourceRow as="div" density="compact" primary={{ kind: "link", href }}
    leadingVisual={<Artwork size={44} title={summary === null ? "" : summary.show?.title ?? summary.title} source={remoteArtwork(summary?.show?.image_url ?? null)} />}
    title={subject === null ? title : <MediaTitle subject={subject} />}
    content={{ kind: "Index", metadata: summary === null || summary.show === null ? null : <IndexBibliography show={summary.show} contributors={summary.contributors} originalPublishedDate={null} returnFocus={returnFocus} /> }} selected={current}
    rootProps={{ ...thing, "data-collection-row-id": entry.id,
      "data-queue-initial-target": initialTarget ? "true" : undefined }}
    controls={<>
      <Button iconOnly icon={playing ? <Icon.Pause /> : <Icon.Play />} aria-label={`${failed ? "retry" : playing ? "pause" : "play"} “${title}”`}
        data-row-actions-control="" data-queue-entry={entry.id} data-queue-action="play" aria-disabled={blocked !== null || undefined}
        onClick={() => { if (blocked === null) void select(!playing); }} />
      <OverflowMenuButton {...more} data-row-actions-control="" data-queue-entry={entry.id} data-queue-action="more"
        aria-label={`more actions for “${title}”`} />
    </>} />;
});

export default function QueuePanel({ scrollport, runtime, onOpened, revealOnOpen }: {
  readonly scrollport: (section: HTMLElement) => HTMLElement | null;
  readonly runtime: TargetLinkActivationRuntime;
  readonly onOpened: () => void;
  readonly revealOnOpen: boolean;
}) {
  const { queue, state, playingEntryId } = usePlayerSession();
  const commands = usePlayerCommands();
  const liveCommands = useRef(commands);
  liveCommands.current = commands;
  const header = queue.header;
  const manifest = queue.index.kind === "Ready" ? queue.index.snapshot : queue.index.previous;
  const blocked = queueBlock(queue, state, "Rows");
  const ready = blocked === null;
  const authority = useRef<{ ready: boolean; header: typeof header } | null>({ ready, header });
  useLayoutEffect(() => {
    authority.current = { ready, header };
    return () => { authority.current = null; };
  }, [ready, header]);
  const root = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [pendingFocus, setPendingFocus] = useState<FocusRecovery | null>(null);
  const [focusedEntryId, setFocusedEntryId] = useState<string | null>(null);
  const authoritativeEmpty = queue.known && (header === null || header.count === 0);
  const lateReveal = useRef(revealOnOpen && !authoritativeEmpty);
  const openingEntryId = header?.current_entry_id ?? manifest?.entries.at(-1)?.id ?? null;
  const queueWindow = useQueueWindow({ manifest, root, scrollport, openingEntryId: lateReveal.current ? openingEntryId : null,
    focusedEntryId, recoveryEntryIds: pendingFocus?.ids ?? [] });
  const entries = queueWindow.byId;
  const rowElement = queueWindow.rowElement;
  const currentIndex = header !== null && header.queue_id === manifest?.queue_id && header.current_entry_id !== null
    ? entries.get(header.current_entry_id)?.index ?? null : null;
  const online = useRemoteAdmission() === "Ready";
  const catalog = useCatalogState();
  const { rows: downloads } = usePins();
  const loadedDescriptor = playingEpisode(state);
  const downloadTitles = useMemo(() => new Map(downloads?.flatMap(pin =>
    pin.selection === "episode" && pin.manifest_id !== null && pin.ref.startsWith("media:") ? [[pin.ref.slice(6), pin.title] as const] : []) ?? []), [downloads]);
  const mediaIds = queueWindow.demand.map(entry => entry.media_id);
  const currentEntry = header?.current_entry_id === null || header === null ? null : entries.get(header.current_entry_id)?.entry;
  if (currentEntry !== null && currentEntry !== undefined) mediaIds.push(currentEntry.media_id);
  const summaries = useMediaSummaryIds(online ? mediaIds : []);
  const interact = useCallback(() => { lateReveal.current = false; }, []);
  const summaryFor = ({ media_id }: QueueEntry) =>
    (online ? summaries.resolve(media_id) : null) ?? (catalog.data === null ? null : catalogMedia(catalog.data, media_id));
  const entryTitle = ({ media_id }: QueueEntry, summary: MediaSummary | null) =>
    summary?.title ?? downloadTitles.get(media_id) ?? (loadedDescriptor?.media_id === media_id ? loadedDescriptor.title : null)
    ?? (online && summaries.pending(media_id) ? "loading episode…" : "episode details unavailable");

  useEffect(() => {
    if (!lateReveal.current) return;
    const cancel = () => { lateReveal.current = false; };
    const moved = (event: FocusEvent) => { if (event.target !== heading.current) cancel(); };
    document.addEventListener("wheel", cancel, { capture: true, passive: true });
    document.addEventListener("touchstart", cancel, { capture: true, passive: true });
    document.addEventListener("pointerdown", cancel, true);
    document.addEventListener("keydown", cancel, true);
    document.addEventListener("focusin", moved, true);
    window.addEventListener("blur", cancel);
    return () => {
      cancel();
      document.removeEventListener("wheel", cancel, true);
      document.removeEventListener("touchstart", cancel, true);
      document.removeEventListener("pointerdown", cancel, true);
      document.removeEventListener("keydown", cancel, true);
      document.removeEventListener("focusin", moved, true);
      window.removeEventListener("blur", cancel);
    };
  }, []);

  useEffect(() => {
    if (!lateReveal.current || !queueWindow.geometryReady) return;
    const target = openingEntryId === null ? authoritativeEmpty ? heading.current : null : rowElement(openingEntryId)?.querySelector<HTMLElement>("[data-row-focusable]");
    if (target === null || target === undefined) return;
    lateReveal.current = false;
    target.scrollIntoView({ block: "center" });
    target.focus({ preventScroll: true });
  }, [manifest, openingEntryId, authoritativeEmpty, queueWindow.geometryReady, rowElement]);

  useLayoutEffect(() => {
    const pending = pendingFocus;
    if (pending === null) return;
    if (pending.queueId !== header?.queue_id) { setPendingFocus(null); return; }
    if (!pending.accepted || !ready || !queueWindow.geometryReady) return;
    const active = document.activeElement;
    if (active === document.body || active === pending.trigger || active === pending.opener) {
      const target = pending.ids.map(id => {
        const row = rowElement(id);
        return row?.querySelector<HTMLElement>('[data-queue-action="more"]');
      }).find(node => node !== null && node !== undefined) ?? heading.current;
      target?.scrollIntoView({ block: "nearest", inline: "nearest" });
      target?.focus({ preventScroll: true });
    }
    setPendingFocus(null);
  }, [pendingFocus, header?.queue_id, ready, queueWindow.geometryReady, rowElement]);

  const send = useCallback<Send>(async (request, focus) => {
    const current = authority.current;
    if (current === null) return false;
    const exact = current.header?.queue_id === request.queue_id && current.header.revision === request.expected_revision;
    if (exact && !current.ready) return false;
    const recovery: FocusRecovery | null = focus === null || !exact ? null : { queueId: request.queue_id, ids: focus, trigger: document.activeElement,
      opener: ("entry_id" in request.command ? rowElement(request.command.entry_id)?.querySelector('[data-queue-action="more"]') : null) ?? document.activeElement,
      accepted: false };
    if (recovery !== null) setPendingFocus(recovery);
    // The player says a refusal; focus stays where it was.
    if (await liveCommands.current.queueCommand(request) !== "Applied") {
      if (recovery !== null) setPendingFocus(pending => pending === recovery ? null : pending);
      return false;
    }
    if (authority.current?.header?.queue_id !== request.queue_id) return true;
    if (recovery !== null) setPendingFocus(pending => pending === recovery ? { ...recovery, accepted: true } : pending);
    return true;
  }, [rowElement]);
  const open = (href: string, disposition: WorkspaceTargetDisposition) => {
    const result = runtime.activateTarget({ target: { href }, disposition });
    if (result && result.kind !== "Cancelled") onOpened();
  };
  const listScrollport = () => root.current && scrollport(root.current);

  const activateAnchor = (event: MouseEvent<HTMLElement> | KeyboardEvent<HTMLElement>) => {
    const element = event.target instanceof Element ? event.target.closest("a[href]") : null;
    if (!(element instanceof HTMLAnchorElement)) return;
    const result = activateTargetAnchor({ event, anchor: element, runtime });
    if (result === "handled-default" || result === "handled-new-pane") onOpened();
  };
  const empty = authoritativeEmpty || manifest?.entries.length === 0;
  return <section ref={root} className={styles.queuePanel} aria-label="up next" data-queue-id={manifest?.queue_id}
    onClickCapture={activateAnchor} onKeyDownCapture={activateAnchor}
    onFocusCapture={event => {
      const row = event.target.closest<HTMLElement>("[data-collection-row-id]");
      setFocusedEntryId(row?.dataset.collectionRowId ?? null);
    }} onBlurCapture={event => {
      if (event.relatedTarget !== null && !event.currentTarget.contains(event.relatedTarget)) setFocusedEntryId(null);
    }}>
    <h2 ref={heading} tabIndex={-1} className={styles.panelTitle}>up next</h2>
    {manifest !== null || queue.index.kind !== "Failed" ? null : queue.index.error instanceof QueueCommandError
      ? queue.index.error.line === null ? null : <Fact line={queue.index.error.line}
        verbs={[{ label: "retry", commandKey: "retry queued episodes", run: () => void commands.retryQueueIndex() }]} />
      : <Failed error={queue.index.error} noun="queued episodes" retry={{ run: () => void commands.retryQueueIndex() }} />}
    {empty ? <Fact line={{ fact: "nothing queued" }} /> : null}
    {manifest !== null ? <SortableList key={manifest.queue_id} items={manifest.entries}
      title={entry => entryTitle(entry, summaryFor(entry))}
      order={{
        scopeKey: manifest.queue_id,
        state: ready && queueWindow.geometryReady ? {
          kind: "Ready", revision: manifest.revision,
          move: async ({ itemId, beforeId, expectedRevision }) => await send({
            queue_id: manifest.queue_id, expected_revision: expectedRevision,
            command: { kind: "move-before", entry_id: itemId, before_entry_id: beforeId },
          }, [itemId]) ? "Acknowledged" : "Rejected",
        } : { kind: "Incomplete" },
      } satisfies OrderPresentation}
      currentIndex={currentIndex}
      window={queueWindow} scrollport={listScrollport} busy={!ready || !queueWindow.geometryReady} ariaLabel="queued episodes"
      renderItem={entry => {
        const index = entries.get(entry.id)!.index;
        const summary = summaryFor(entry);
        const current = header?.queue_id === manifest.queue_id && entry.id === header.current_entry_id;
        return <IndexRowWindow id={entry.id} window={{ interact, pin: queueWindow.pin }}>
          <QueueRow entry={entry} index={index} manifest={manifest} currentIndex={currentIndex} current={current}
            initialTarget={queueWindow.geometryReady && (current || header?.current_entry_id === null && index === manifest.entries.length - 1)}
            playing={entry.id === playingEntryId} failed={current && queue.error?.kind === "Episode" && queue.error.entry_id === entry.id}
            blocked={blocked} summary={summary} title={entryTitle(entry, summary)} send={send} rowElement={rowElement} open={open} />
        </IndexRowWindow>;
      }} /> : null}
  </section>;
}
