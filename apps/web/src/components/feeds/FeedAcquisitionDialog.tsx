"use client";

/** One reviewed destination. The primary subscribe action fixes follow mode;
 * library organization chooses a subscription or once-only entries before admission. */
import { useId, useCallback, useLayoutEffect, useRef, useState } from "react";
import Button from "@/components/ui/Button";
import Dialog from "@/components/ui/Dialog";
import RadioGroup from "@/components/ui/RadioGroup";
import { Fact, Failed } from "@/components/feedback/Fact";
import { useOutcome } from "@/components/feedback/Feedback";
import CommandRefusal from "./CommandRefusal";
import { Ruling } from "@/components/feedback/Ruling";
import { useActionRuntime } from "@/lib/actions/ResourceActionsProvider";
import { useChangeStamp } from "@/lib/api/changes";
import { usePaneFreeServerValue } from "@/lib/api/serverState";
import { libraryDisplayName } from "@/lib/collections/presenters/library";
import { getLibrary } from "@/lib/libraries/api";
import { getDefaultFeedLibrary, getLibraryFeed, getLibraryFeeds, type FeedTarget } from "@/lib/feeds/api";

import type { ReturnFocusTarget } from "@/lib/ui/overlay";
import FeedImportProgress from "./FeedImportProgress";
import styles from "./FeedCommands.module.css";

interface AcquisitionProps {
  readonly target: FeedTarget;
  readonly feedKind: "podcast" | "article";
  readonly title: string;
  readonly mode: "follow" | "choose";
  readonly libraryId: string | null;
  readonly onAccepted?: () => void;
  readonly onChangeDestination?: () => void;
  readonly onUnsubscribe?: () => void;
  readonly createdLibrary?: boolean;
  readonly returnFocusTo?: ReturnFocusTarget;
  readonly returnFocusFallback?: ReturnFocusTarget;
  readonly onClose: () => void;
}
export default function FeedAcquisitionDialog(props: AcquisitionProps) {
  const [mode, setMode] = useState<"follow" | "current_items">("follow");
  const focusStage = useCallback((element: HTMLDivElement | null) => { element?.focus({ preventScroll: true }); }, []);
  const handoff = useRef(false);
  const pending = useActionRuntime().ctx.feeds.pending(`admission:${JSON.stringify([props.libraryId, props.target.kind, props.target.kind === "Canonical" ? props.target.feed_id : props.target.target])}`);
  return <Dialog open onClose={props.onClose} returnFocusTo={props.returnFocusTo} returnFocusFallback={props.returnFocusFallback} skipReturnFocus={() => handoff.current}
    title={props.mode === "follow" ? `subscribe to ${props.title}?` : "add to library"}>
    <div className={styles.form}>
      {props.mode === "choose" ? <p>{props.title}</p> : null}
      {props.onChangeDestination ? <Button disabled={pending !== null} onClick={() => { handoff.current = true; props.onChangeDestination?.(); }}>change destination</Button> : null}
      <div key={`${props.libraryId ?? "personal"}:${mode}`} ref={focusStage} tabIndex={-1} role="group" aria-label="review addition" className={styles.form}>
        <AcquisitionReview {...props} mode={props.mode === "follow" ? "follow" : mode}
          onModeChange={props.mode === "choose" ? value => {
            if (value !== "follow" && value !== "current_items") throw new Error("unknown podcast addition mode");
            setMode(value);
          } : null}
          onUnsubscribe={props.onUnsubscribe ? () => { handoff.current = true; props.onUnsubscribe?.(); } : undefined} />
      </div>
    </div>
  </Dialog>;
}
function AcquisitionReview({ target, feedKind, title, mode, libraryId, onAccepted, createdLibrary, onClose, onModeChange, onUnsubscribe }: Omit<AcquisitionProps, "mode"> & {
  readonly mode: "follow" | "current_items";
  readonly onModeChange: ((value: string) => void) | null;
}) {
  const { ctx } = useActionRuntime();
  const outcome = useOutcome();
  const items = feedKind === "podcast" ? "episodes" : "articles";
  const [sending, setSending] = useState(false);
  const waitingId = useId();
  const live = useRef(false);
  useLayoutEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  const [dispatched, setDispatched] = useState(false);
  const stamp = useChangeStamp("Feeds", "Entries", "Libraries");
  const source = usePaneFreeServerValue({ key: `podcast-admission:${JSON.stringify([libraryId, target, mode])}`, stale: stamp,
    load: async signal => {
      const id = libraryId ?? await getDefaultFeedLibrary(signal);
      const [library, facts] = await Promise.all([
        getLibrary(id, signal).then(read => read.data),
        target.kind === "Canonical" ? getLibraryFeed(id, target.feed_id, signal) : getLibraryFeeds(id, signal).then(read => read.data),
      ]);
      return { id, library, facts };
    },
  });
  if (source.status !== "ready") return <>
    {source.status === "loading" ? <Ruling /> : <Failed error={source.error} noun="library details" retry={{ run: source.refetch }} />}
    <div className={styles.actions}>
      <Button onClick={onClose}>cancel</Button>
    </div>
  </>;
  const { id, library, facts } = source.data;
  const destination = library.is_default ? "all" : libraryDisplayName(library);
  const subject = `admission:${JSON.stringify([libraryId, target.kind, target.kind === "Canonical" ? target.feed_id : target.target])}`;
  const pending = ctx.feeds.pending(subject);
  const following = "subscription" in facts && facts.subscription !== null;
  const operation = "operation" in facts ? facts.operation : null;
  const unfinished = operation !== null && (operation.state === "pending" || operation.state === "running" || operation.state === "failed");
  const blocked = !facts.can_add_content || unfinished || following;
  const submit = async () => {
    if (source.error !== null || source.refreshing || blocked || pending !== null || sending) return;
    const guards = { target, expected_removal_revision: facts.removal_revision };
    setDispatched(true);
    setSending(true);
    await ctx.feeds.submit({ subject, title, library: library.is_default ? null : destination, outcome, shown: () => live.current, onAccepted: () => {
      if (mode === "follow") onAccepted?.();
      if (live.current) onClose();
    }, command: mode === "follow"
      ? { kind: "Admission", libraryId: id, mode, body: { ...guards, id: crypto.randomUUID(), import_id: crypto.randomUUID() } }
      : { kind: "Admission", libraryId: id, mode, body: { ...guards, id: crypto.randomUUID() } } });
    if (live.current) setSending(false);
  };
  return <>
    {createdLibrary && (!dispatched || pending?.phase === "Refused") ? <Fact line={{ fact: `created ${destination}. nothing is added yet.` }} /> : null}
    <p>destination: {destination}</p>
    {onModeChange !== null ? <RadioGroup label="add" value={mode} choices={[
      { value: "follow", label: feedKind === "podcast" ? "podcast" : "feed" }, { value: "current_items", label: items, disabled: following },
    ]} disabled={pending !== null || sending || source.refreshing || source.error !== null} onChange={onModeChange} /> : null}
    <p>{mode === "follow" ? `add available history and new ${items} automatically.` : "add available history once. subscriptions stay unchanged."}</p>
    <p className={styles.note}>history is limited to what the publisher makes available.{feedKind === "podcast" ? " this does not download audio or request transcripts." : ""}</p>
    {!facts.can_add_content ? <Fact line={{ fact: following ? "only a library admin can change this subscription." : "only a library admin can add sources here." }} /> : null}
    {following ? <Fact line={{ fact: `already subscribed in ${destination}.` }} /> : null}
    {operation !== null ? <FeedImportProgress operation={operation} title={title} /> : null}
    {source.error !== null ? <Fact line={{ fact: "couldn’t refresh library details.", reason: "they may be out of date." }}
      verbs={[{ label: "retry", commandKey: "retry library details", run: source.refetch }]} /> : null}
    {source.refreshing ? <span id={waitingId} className="sr-only">checking library details</span> : null}
    <CommandRefusal subject={subject} reread={source.refetch} />
    <div className={styles.actions}>
      <Button emphasis="strong" aria-describedby={source.refreshing ? waitingId : undefined} aria-busy={sending || pending?.phase === "Sending" || undefined} disabled={sending || pending !== null || source.error !== null || source.refreshing || blocked} onClick={() => void submit()}>{mode === "follow" ? "subscribe" : `add ${items}`}</Button>
      {following && onUnsubscribe ? <Button disabled={sending || pending !== null || source.error !== null || source.refreshing || !facts.can_add_content} onClick={onUnsubscribe}>unsubscribe…</Button> : null}
      <Button onClick={onClose}>cancel</Button>
    </div>
  </>;
}
