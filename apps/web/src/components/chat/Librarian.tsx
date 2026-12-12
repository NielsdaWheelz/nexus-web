"use client";

import { useCallback, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Fact } from "@/components/feedback/Fact";
import { Announcement } from "@/components/feedback/Announcement";
import { Hold, useOutcome, useResendFeedback } from "@/components/feedback/Feedback";
import { StageAnchor } from "@/components/feedback/Slips";
import Button from "@/components/ui/Button";
import { useAuthenticatedAccount } from "@/lib/account/authenticatedAccount";
import { isApiError, isSameSystemApiDefect } from "@/lib/api/client";
import { useServerValue, type ServerValue } from "@/lib/api/serverState";
import { assertNever } from "@/lib/assertNever";
import { commandKey, getLibrarianCommands, IDLE_COMMAND, pendingReason, sayRefusal, unsureFact } from "@/lib/chat/commands";
import { useChatSelection } from "@/lib/chat/selectionMemory";
import { resolveSelection, type SelectionEditor } from "@/lib/chat/selection";
import { createRandomId } from "@/lib/createRandomId";
import { isAbortError } from "@/lib/errors";
import { clearChatCommandReveal, useChatDraft, type Draft } from "@/lib/chat/drafts";
import { useLibrarianEntryReads } from "@/lib/panes/indexPaneEntry";
import { usePaneChrome } from "@/lib/panes/paneChrome";
import { observePaneVisibleBand, publishPaneScroll } from "@/lib/panes/paneScroll";
import { writeScrollPosition } from "@/lib/collections/scrollMotion";
import { requirePaneRuntime, usePaneEntryDelivery, usePaneIsActive, usePaneRuntime, usePaneRouter } from "@/lib/panes/paneRuntime";
import { definePaneVisitDataKey, type PaneVisitDataKey, usePaneReturnReady } from "@/lib/workspace/paneReturnMemento";
import { useLatestWorkspace } from "@/lib/workspace/store";
import type { Visit } from "@/lib/api/serverState";
import type { Catalog, Selection, Timeline, Turn } from "@/lib/chat/wire";
import ChatOperationBoundary from "./ChatOperationBoundary";
import ChatComposer from "./ChatComposer";
import LibrarianTranscript, { type LibrarianReveal } from "./LibrarianTranscript";
import { useLibrarianSearch } from "./LibrarianSearch";
import styles from "./ChatSurface.module.css";

const CATALOG_VISIT = definePaneVisitDataKey<Visit<Catalog>>("Librarian.Catalog");
const TIMELINE_VISIT: PaneVisitDataKey<Visit<Timeline>> = definePaneVisitDataKey("Librarian.Timeline");
const NO_TURNS: readonly Turn[] = [];
const DORMANT_TIMELINE = { key: null, stale: "", load: async (): Promise<Timeline> => {
  // justify-defect: search and invalid-link visits have no transcript read.
  throw new Error("librarian visit without a timeline");
} };

/** A window onto the account's timeline. The composer
 * has no reply endpoint: viewing old messages cannot change where a send lands. */
export default function Librarian() {
  const { accountId } = useAuthenticatedAccount();
  const runtime = requirePaneRuntime(usePaneRuntime(), "Librarian");
  const router = usePaneRouter();
  const workspace = useLatestWorkspace();
  const reads = useLibrarianEntryReads();
  const [port, setPort] = useState<HTMLDivElement | null>(null);
  const [actionSlot, setActionSlot] = useState<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    if (port === null) return;
    const unpublish = publishPaneScroll(port);
    const dock = port.querySelector<HTMLElement>(":scope > [data-pane-dock]");
    const measure = () => port.style.setProperty("--librarian-dock-size", `${dock?.getBoundingClientRect().height ?? 0}px`);
    measure();
    const stop = observePaneVisibleBand(port, measure);
    return () => { stop(); unpublish(); };
  }, [port]);
  const commandOwner = useMemo(() => getLibrarianCommands(accountId), [accountId]);
  const command = useSyncExternalStore(commandOwner.subscribe, commandOwner.getSnapshot, () => IDLE_COMMAND);
  const presentedQuestion = useSyncExternalStore(commandOwner.subscribe, commandOwner.getPresentedQuestion, () => null);
  const defect = useSyncExternalStore(commandOwner.subscribe, commandOwner.getDefect, () => null);
  const draft = useChatDraft(runtime.paneId);
  const { settleAdopted } = draft;
  const memory = useChatSelection();
  const catalog = useServerValue({ ...reads.catalog, visit: CATALOG_VISIT });
  const active = usePaneIsActive();
  const wasActive = useRef(active);
  useLayoutEffect(() => {
    const revisit = active && !wasActive.current;
    wasActive.current = active;
    if (revisit) catalog.revalidate();
  }, [active, catalog]);
  const currentCatalog = catalog.status === "ready" ? catalog.data : null;
  const selection = draft.draft.selection.kind === "Uninitialized" ? memory.fresh(currentCatalog) ?? draft.draft.selection : draft.draft.selection;
  const refused = (value: Selection) => catalog.status === "ready" && commandOwner.selectionRejected(value, catalog.acceptedStale);
  const resolve = (value: SelectionEditor) => resolveSelection(currentCatalog, value, refused);
  const choice = resolve(selection);
  const currentSelection = () => {
    if (!currentCatalog || draft.entry.getSnapshot().draft !== draft.draft) return null;
    const current = draft.draft.selection.kind === "Uninitialized" ? memory.fresh(currentCatalog) : draft.draft.selection;
    return current?.kind === "Selected" && resolve(current).reason === null ? current.selection : null;
  };
  const retryBlocked = pendingReason(command) ?? (currentCatalog === null ? "models haven’t loaded." : selection.kind === "Uninitialized" ? "choose a model." : choice.reason);
  const history = useServerValue({ ...(reads.timeline ?? DORMANT_TIMELINE), visit: TIMELINE_VISIT });
  const timeline = history.status === "ready" ? history.data : null;
  const latest = reads.query.kind === "Timeline" && reads.query.messageId === null;
  const adopted = latest ? draft.adopted : NO_TURNS;
  const tail = timeline?.items.at(-1);
  const localTail = adopted.at(-1);
  const recall = latest ? (localTail && (!tail || BigInt(localTail.user_message.seq) > BigInt(tail.user_message.seq)) ? localTail : tail)?.user_message.content ?? null : null;
  useLayoutEffect(() => {
    if (latest && timeline) settleAdopted(new Set(timeline.order.map(key => key.run_id)));
  }, [latest, timeline, settleAdopted]);
  const [composerEntry, setComposerEntry] = useState<{ visitId: string; id: string; send: Draft | null } | null>(null);
  const [arrival, setArrival] = useState<{ visitId: string; reveal: LibrarianReveal } | null>(null);
  const retryFocus = useRef<{ runId: string; element: HTMLElement } | null>(null);
  const visitId = runtime.visitId;
  const { delivery, claim } = usePaneEntryDelivery();
  useLayoutEffect(() => {
    setComposerEntry(null);
    setArrival(null);
    retryFocus.current = null;
  }, [visitId]);
  useLayoutEffect(() => {
    if (!delivery) return;
    const { entry } = delivery;
    if (entry.kind === "RevealLibrarianLatest") {
      if (latest && claim(delivery)) setArrival({ visitId, reveal: entry });
      return;
    }
    if (entry.kind !== "FocusLibrarian" && entry.kind !== "ComposeChat") return;
    if (!claim(delivery)) return;
    if (entry.kind === "ComposeChat") draft.seed(entry.text);
    const send = entry.kind === "ComposeChat" || entry.send ? draft.entry.getSnapshot().draft : null;
    setComposerEntry({ visitId, id: delivery.activationId, send });
  }, [delivery, claim, draft, latest, visitId]);
  const retireReveal = useCallback((reveal: LibrarianReveal) => {
    setArrival(current => current?.reveal === reveal ? null : current);
  }, []);
  const onReaderDisplacement = useCallback(() => { draft.entry.clearReveal(visitId); }, [draft.entry, visitId]);

  const accepted = draft.accepted;
  useLayoutEffect(() => {
    if (accepted === null || accepted.visitId !== visitId) return;
    const runId = accepted.receipt.outcome.turn.run_id;
    const pending = draft.entry.getSnapshot().pendingReveal;
    const focusedRetry = retryFocus.current;
    retryFocus.current = null;
    draft.accountFor(accepted);
    if (latest) history.revalidate();
    if (pending?.visitId !== visitId || pending.runId !== runId) return;
    draft.clearReveal(visitId, runId);
    const foreground = workspace().state.active_primary_pane_id === runtime.paneId;
    const focusTranscript = foreground && !latest && focusedRetry?.runId === runId && document.activeElement === focusedRetry.element;
    const reveal = { runId, focusTranscript };
    if (latest) setArrival({ visitId, reveal });
    else router.push("/librarian", { activate: foreground, entry: { kind: "RevealLibrarianLatest", ...reveal } });
  }, [accepted, visitId, latest, history, router, draft, workspace, runtime.paneId]);

  const slips = useOutcome();
  const resend = useResendFeedback();
  const retryTurn = (sourceRunId: string, question: string) => {
    const selected = currentSelection();
    if (retryBlocked !== null || !selected || !commandOwner.canExecute()) return;
    const runId = createRandomId();
    const element = document.activeElement;
    retryFocus.current = element instanceof HTMLButtonElement && port?.contains(element) ? { runId, element } : null;
    draft.armReveal(visitId, runId);
    void commandOwner.execute({ kind: "RetryTurn", sourceRunId, question, runId, selection: selected, viewId: runtime.paneId, visitId },
      receipt => {
        const visit = workspace().state.panes.find(pane => pane.id === runtime.paneId)?.current_visit;
        const currentVisit = visit?.id === visitId && new URL(visit.href, "https://nexus.invalid").pathname === "/librarian";
        draft.accept(receipt, null, currentVisit, visitId);
      })
      .then(outcome => {
        if (outcome.kind === "Failed" || outcome.kind === "Handled" && commandOwner.getSnapshot().kind === "Idle")
          draft.clearReveal(visitId, runId);
        sayRefusal(slips, outcome);
      })
      .catch(error => commandOwner.reportDefect(error));
  };
  const retryCommand = useCallback(() => {
    const current = commandOwner.getSnapshot();
    if (current.kind === "Idle") return;
    const { viewId, runId } = current.command;
    void commandOwner.retry().then(outcome => {
      if (outcome.kind === "Failed" || outcome.kind === "Handled" && commandOwner.getSnapshot().kind === "Idle")
        clearChatCommandReveal(accountId, viewId, runId);
      sayRefusal(slips, outcome);
    });
  }, [accountId, commandOwner, slips]);
  const recovery = command.kind !== "Idle" && command.standing?.kind === "Unknown"
    ? resend({ line: { fact: unsureFact(command.command), reason: "retry sends the same request." }, resend: { label: "retry", commandKey: commandKey(command.command), busy: command.kind === "Busy", run: retryCommand } }) : null;
  const hold = recovery && command.kind !== "Idle" ? <Hold id={commandKey(command.command)} attempt={command.attempt} {...recovery} /> : null;
  const commandFeedback = defect ? <ChatOperationBoundary failure={defect} paneId={runtime.paneId} visitId={runtime.visitId}
    fallback={hold ?? <Fact line={{ fact: "this librarian action stopped unexpectedly." }} verbs={[{ label: "dismiss", commandKey: "dismiss librarian defect", run: commandOwner.clearDefect }]} />} /> : hold;
  const admission = command.kind === "Busy" && command.command.kind !== "DeleteTurn"
    && command.command.viewId === runtime.paneId && command.command.visitId === visitId
    && command.command.runId !== presentedQuestion ? command.command : null;
  const admissionText = admission === null ? null
    : (admission.kind === "Send" ? admission.request.content : admission.question).trimStart();
  const searching = reads.query.kind === "Search";
  const composer = composerEntry?.visitId === visitId ? composerEntry : null;
  return <div className={styles.surface}>
    <div ref={setPort} className={styles.scrollport} tabIndex={0} aria-label="librarian reading pane">
      <LibrarianVisit key={visitId} port={port} history={history} onReaderDisplacement={onReaderDisplacement}>
        {onHead => port && reads.timeline && reads.query.kind === "Timeline"
          ? <LibrarianTranscript key={reads.timeline.key} queryKey={reads.timeline.key} messageId={reads.query.messageId}
              scrollport={port} actionSlot={actionSlot} reveal={arrival?.visitId === visitId ? arrival.reveal : null} retireReveal={retireReveal}
              admissionRunId={admission?.runId ?? null} onAdmissionPresented={commandOwner.acknowledgeQuestion}
              history={history} adopted={adopted} retryBlocked={retryBlocked} onRetry={retryTurn} onHead={onHead} />
          : reads.query.kind === "InvalidLink" ? <div className={styles.transcript}>
              <Fact line={{ fact: "this conversation link is invalid." }} />
              <Button className={styles.openLatest} onClick={() => router.replace("/librarian")}>open latest</Button>
            </div> : null}
      </LibrarianVisit>
      <div className={styles.dock} data-pane-dock="" data-has-messages={searching || (timeline?.order.length ?? 0) > 0 || adopted.length > 0 || undefined}>
        <div className={styles.dockAction} ref={setActionSlot} />
        <StageAnchor kind="Pane" paneId={runtime.paneId} below={actionSlot} />
        <div className={styles.composerSlot}>
          <ChatComposer choice={choice} refused={refused} currentSelection={currentSelection}
            autoSend={composer?.send ? { id: composer.id, draft: composer.send } : null} catalog={catalog}
            command={command} owner={commandOwner} focusKey={composer?.id ?? null} recall={recall} feedback={<>
              {commandFeedback}
              {!searching && history.status === "ready" && history.error ? <Fact line={{ fact: "messages stopped updating." }} verbs={[{ label: "retry", commandKey: "refresh librarian", run: history.refetch }]} /> : null}
            </>} />
        </div>
      </div>
    </div>
    {admissionText !== null ? <div className={styles.admission} role="group" aria-label="question being sent"
      onPointerDown={event => event.preventDefault()}>
      <div className={styles.questionLine}><p className={styles.question}>{admissionText}</p></div>
      <div className={styles.pendingRuling} data-lines={3} aria-hidden="true" />
      <Announcement text="sending this question." level={active ? "Polite" : "None"} />
    </div> : null}
  </div>;
}

function LibrarianVisit({ port, history, onReaderDisplacement, children }: {
  port: HTMLDivElement | null;
  history: ServerValue<Timeline>;
  onReaderDisplacement(): void;
  children(onHead: (title: string | null) => void): ReactNode;
}) {
  const runtime = requirePaneRuntime(usePaneRuntime(), "LibrarianVisit");
  const reads = useLibrarianEntryReads();
  const search = useLibrarianSearch(port, onReaderDisplacement);
  const invalid = reads.query.kind === "InvalidLink";
  const { searching, query, refresh } = search;
  const { router, activateTarget } = runtime;
  const { refetch } = history;
  const [head, setHead] = useState<string | null>(null);
  useLayoutEffect(() => {
    if (invalid && port) writeScrollPosition(port, 0);
  }, [invalid, port]);
  usePaneReturnReady(search.searching ? search.ready : reads.timeline === null || history.status !== "loading");
  usePaneChrome({ displayTitle: searching ? undefined : head ?? undefined, menuActions: [{
    kind: "command", id: "ReadingBrief.Edit", label: "Edit reading brief…", icon: null, restoreFocusOnClose: false,
    onSelect: ({ openIntent }) => {
      const entry = { kind: "FocusReadingBrief" } as const;
      switch (openIntent) {
        case "default": router.push("/settings/librarian", { entry }); return;
        case "new_pane": activateTarget({ target: { href: "/settings/librarian" }, disposition: { kind: "Fork" }, entry }); return;
        default: assertNever(openIntent);
      }
    },
  }], query, refresh: invalid ? undefined : { kind: "Refreshable", sourceKey: searching ? "librarian-search" : "librarian",
    execute: async () => {
      try {
        if (searching) await refresh();
        else await refetch();
      } catch (error) {
        if (isAbortError(error) || !isApiError(error) || isSameSystemApiDefect(error)) throw error;
        // justify-ignore-error: the displayed read retains its failure and heals on demand.
      }
      return null;
    } } });
  return <div className={styles.visit}>{search.searching ? search.content : children(setHead)}</div>;
}
