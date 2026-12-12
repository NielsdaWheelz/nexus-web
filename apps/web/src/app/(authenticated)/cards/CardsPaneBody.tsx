"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Leaf } from "@/components/notes/Leaf";
import { parseBody, type InlineNode } from "@nexus/authored/body";
import { sortedEndpoints } from "@nexus/authored/identity";
import { MAX_PAGE_WORK_AT_MS, type QueriedResourceProjection } from "@nexus/authored/types";
import { useOutcome } from "@/components/feedback/Feedback";
import { Ruling } from "@/components/feedback/Ruling";
import AccountCalendarUnavailable from "@/components/notes/AccountCalendarUnavailable";
import AuthoredReadFailure from "@/components/notes/AuthoredReadFailure";
import NoteBodyPreview from "@/components/notes/NoteBodyPreview";
import { Passage, PassageSource } from "@/components/resources/Passage";
import Button from "@/components/ui/Button";
import { useAuthenticatedAccount } from "@/lib/account/authenticatedAccount";
import { createRandomId } from "@/lib/createRandomId";
import { formatLocalDateInTimeZone } from "@/lib/localDate";
import { useAuthoredThing } from "@/lib/menus/useAuthoredThing";
import { ACCOUNT_DAY_UNAVAILABLE, useAccountToday } from "@/lib/notes/accountDay";
import { useAuthoredQuery } from "@/lib/notes/hooks";
import { cardsDueLabel, tryWorkCommand, useWorkHistory } from "@/lib/notes/work";
import { usePaneChrome, usePaneTitleYield } from "@/lib/panes/paneChrome";
import { usePaneIsPresented, usePaneRuntime } from "@/lib/panes/paneRuntime";
import { directLinkSource } from "@/lib/resourceGraph/links";
import { highlightSourceHref, localResourceHref, localResourceLabel } from "@/lib/resources/localResource";
import { isEditableTarget, isInteractiveTarget } from "@/lib/ui/eventTarget";
import { usePaneReturnReady } from "@/lib/workspace/paneReturnMemento";
import styles from "./cards.module.css";

type Resource = QueriedResourceProjection;
type Held = {card: Resource; visit: symbol} & ({phase: "question"} | {phase: "revealing"} | {phase: "answer"; answer: Resource | null});

export default function CardsPaneBody() {
  const today = useAccountToday();
  const visible = usePaneIsPresented();
  const { cardsNewPerDay, cardsPacingPending, calendarTimeZone } = useAuthenticatedAccount();
  const due = useAuthoredQuery(today === null || cardsPacingPending || !visible ? null : {kind: "cards_due", local_date: today, new_per_day: cardsNewPerDay});
  const {history, error} = useWorkHistory();
  const {say} = useOutcome();
  const [held, setHeld] = useState<Held | null>(null);
  const [restoredRef, setRestoredRef] = useState<string | null>(null);
  const [afterRevision, setAfterRevision] = useState(0n);
  const [lastReviewDay, setLastReviewDay] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<{error: unknown} | null>(null);
  const submitting = useRef(false);
  const root = useRef<HTMLDivElement>(null);
  const [title, setTitle] = useState<HTMLParagraphElement | null>(null);
  const show = useRef<HTMLButtonElement>(null);
  const forgot = useRef<HTMLButtonElement>(null);
  const empty = useRef<HTMLParagraphElement>(null);
  const focusNext = useRef(false);

  const current = due.data !== null && BigInt(due.data.store_revision) >= afterRevision ? due.data.cards_due : null;
  const head = held === null && current !== null ? restoredRef ?? current.head : null;
  const question = useAuthoredQuery(head === null ? null : {kind: "resource", ref: head});
  const candidate = question.data?.rows[0]?.resource;
  const dueRevision = due.data?.store_revision;
  const questionRevision = question.data?.store_revision;
  const {retry: retryQuestion} = question;
  useEffect(() => {
    if (head !== null && dueRevision !== undefined && questionRevision !== undefined && BigInt(questionRevision) < BigInt(dueRevision))
      retryQuestion();
  }, [head, dueRevision, questionRevision, retryQuestion]);

  const answerRead = useCardAnswer(held?.phase === "revealing" ? held.card : null);
  if (!visible) {
    if (held !== null) setHeld(null);
    if (restoredRef !== null) setRestoredRef(null);
  } else if (held === null && question.data !== null && questionRevision === dueRevision) {
    if (candidate?.work?.designation.enabled && candidate.work.card) setHeld({card: candidate, visit: Symbol(), phase: "question"});
    if (restoredRef !== null) setRestoredRef(null);
  } else if (held?.phase === "revealing" && answerRead.result !== null) {
    setHeld({...held, phase: "answer", answer: answerRead.result.resource});
  }

  const advance = (revision: string, visit?: symbol) => {
    setAfterRevision(previous => BigInt(revision) > previous ? BigInt(revision) : previous);
    setHeld(previous => visit !== undefined && previous?.visit !== visit ? previous : null);
  };
  const pane = usePaneRuntime();
  const card = held?.card ?? null;
  const authored = useAuthoredThing(card, history ?? undefined);
  const label = useMemo(() => card === null ? "cards" : localResourceLabel(card), [card]);
  const thing = authored.thing();
  const href = card === null ? null : localResourceHref(card);
  usePaneChrome(held === null || thing.kind !== "Authored" ? {displayTitle: "cards"} : {
    displayTitle: "cards",
    headerMenu: {
      title: label, here: [], revalidate: authored.revalidate, link: directLinkSource(held.card.ref, label),
      open: pane && href ? {originPaneId: pane.paneId, target: {href, labelHint: label}} : null,
      thing: {...thing, onCommitted: revision => advance(revision, held.visit)},
    },
  });
  usePaneTitleYield(title);
  const settledEmpty = current?.total === 0 && head === null;
  usePaneReturnReady(today === null || held !== null || settledEmpty || due.error !== null || question.error !== null, dueRevision);

  useLayoutEffect(() => {
    const target = held?.phase === "answer" ? forgot.current : show.current ?? empty.current;
    if (!focusNext.current || !target) return;
    focusNext.current = false;
    if (document.activeElement === document.body || root.current?.contains(document.activeElement)) target.focus({preventScroll: true});
  });

  function reveal() {
    focusNext.current = true;
    setHeld(previous => previous?.phase === "question" ? {...previous, phase: "revealing"} : previous);
  }

  async function grade(value: 1 | 3) {
    if (held?.phase !== "answer" || history === null || submitting.current) return;
    const ref = held.card.ref;
    const at = Date.now();
    const day = formatLocalDateInTimeZone(new Date(at), calendarTimeZone);
    if (day === null) { say({fact: ACCOUNT_DAY_UNAVAILABLE}); return; }
    const reviewId = createRandomId();
    submitting.current = true;
    setBusy(true);
    try {
      const commit = await tryWorkCommand(history, {
        kind: "review_card", ref, review_id: reviewId, local_date: day,
        at_ms: Math.min(MAX_PAGE_WORK_AT_MS, Math.max(1, at)), grade: value, today: day,
      }, say, {settled: receipt => {
        const review = receipt.change.card_reviews.find(row => row.id === reviewId);
        if (!review) return;
        setRestoredRef(review.grade.value === null ? ref : null);
        if (review.grade.value !== null) setLastReviewDay(review.local_date);
        focusNext.current = true;
        advance(receipt.store_revision);
      }});
      focusNext.current = true;
      if (commit !== null) {
        setLastReviewDay(day);
        advance(commit.store_revision, held.visit);
      } else {
        // The held card can become unavailable elsewhere while it is on screen.
        advance((await (await history.runtime.store).readReplica()).store_revision, held.visit);
      }
    } catch (error) {
      setFailure({error});
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  useEffect(() => {
    const pane = root.current?.closest<HTMLElement>("[data-pane-shell]");
    if (!pane || held === null) return;
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey ||
          isEditableTarget(event.target)) return;
      if (held.phase === "question" && (event.key === " " || event.key === "Enter") && !isInteractiveTarget(event.target)) {
        event.preventDefault();
        if (!event.repeat) reveal();
      } else if (held.phase === "answer" && (event.key === "1" || event.key === "2")) {
        event.preventDefault();
        if (!event.repeat) void grade(event.key === "1" ? 1 : 3);
      }
    };
    pane.addEventListener("keydown", key);
    return () => pane.removeEventListener("keydown", key);
  });

  if (error !== null) throw error;
  if (failure !== null) throw failure.error;

  return <Leaf ref={root} className={styles.pane}>
    <header className={styles.header}>
      <p ref={setTitle} className="reader-display" tabIndex={-1}>cards</p>
      {current && current.total > 0 ? <span className={styles.count}>{cardsDueLabel(current.total)}</span> : null}
    </header>
    {held === null ? <>
      {today === null ? <AccountCalendarUnavailable/> : null}
      <AuthoredReadFailure {...due} noun="cards due"/>
      <AuthoredReadFailure {...question} noun="this card"/>
      {settledEmpty ? <p ref={empty} tabIndex={-1}>{lastReviewDay === today ? "done for today" : "nothing due"}</p>
        : today !== null && due.error === null && question.error === null ? <Ruling/> : null}
    </> : <>
      <div className={styles.question}><CardNote resource={held.card}/></div>
      {today === null ? <AccountCalendarUnavailable/> : null}
      {held.phase === "question" ? <div className={styles.controls}><Button ref={show} aria-keyshortcuts="Space Enter" onClick={reveal}>show</Button></div> : <>
        <div className={styles.answer}>
          {held.phase === "revealing" ? answerRead.failure.error === null ? <Ruling/> : <AuthoredReadFailure {...answerRead.failure} noun="this answer"/>
            : held.answer === null ? <p>answer missing</p>
            : held.answer.kind === "note" ? <CardNote resource={held.answer}/> : <SourceExcerpt resource={held.answer}/>}
        </div>
        {held.phase === "answer" ? <div className={styles.controls}>
          <Button ref={forgot} aria-keyshortcuts="1" disabled={history === null || today === null} aria-disabled={busy || undefined} onClick={() => void grade(1)}>forgot</Button>
          <Button aria-keyshortcuts="2" disabled={history === null || today === null} aria-disabled={busy || undefined} onClick={() => void grade(3)}>got it</Button>
        </div> : null}
      </>}
    </>}
    {history?.canUndo() ? <div className={styles.controls}><Button disabled={busy} onClick={history.undo}>undo</Button></div> : null}
  </Leaf>;
}

/** The stored answer is readable only through its visible pair. An unlinked or
 * vanished endpoint is an ordinary missing answer and does not block grading. */
function useCardAnswer(card: Resource | null) {
  const ref = card?.work?.card?.answer ?? null;
  const pair = card === null || ref === null ? null : sortedEndpoints(card.ref, ref);
  const binding = useAuthoredQuery(pair === null ? null : {
    kind: "binding", key: {kind: "link", endpoint_a: pair[0], endpoint_b: pair[1]},
  });
  const linkId = binding.data?.binding_id ?? null;
  const link = useAuthoredQuery(card === null || linkId === null ? null : {
    kind: "positions", ref: card.ref, exclude_link_id: null, at: {kind: "neighbors", link_id: linkId, side: "after"},
  });
  const linked = linkId !== null && link.data?.positions.some(position => position.link_id === linkId) === true;
  const note = useAuthoredQuery(!linked || ref === null ? null : ref.startsWith("note_block:") ? {kind: "resource", ref} : {kind: "excerpt", ref, reading_ref: null});
  const missing = binding.data !== null && (linkId === null || link.data !== null && !linked);
  return {
    result: missing || note.data !== null ? {resource: note.data?.rows[0]?.resource ?? null} : null,
    failure: binding.error !== null ? binding : link.error !== null ? link : note,
  };
}

/** Split only at excerpt atoms so ordinary note text keeps its original marks. */
function CardNote({resource}: {resource: Resource}) {
  const body = parseBody(resource.body_pm_json);
  const pieces: ReactNode[] = [];
  let run: InlineNode[] = [];
  const flush = () => {
    if (!run.length) return;
    pieces.push(<NoteBodyPreview key={pieces.length} body={parseBody({...body.body_pm_json, content: run})}/>);
    run = [];
  };
  for (const node of body.body_pm_json.content ?? []) {
    if (node.type === "resource_embed" && String(node.attrs?.resource_ref).startsWith("passage_anchor:")) {
      const ref = String(node.attrs!.resource_ref);
      flush();
      pieces.push(<EmbeddedPassage key={`${pieces.length}:${ref}`} refId={ref} label={node.attrs?.label}/>);
    } else run.push(node);
  }
  flush();
  return pieces;
}

function EmbeddedPassage({refId, label}: {refId: string; label: unknown}) {
  const read = useAuthoredQuery({kind: "excerpt", ref: refId, reading_ref: null});
  const [shown, setShown] = useState<Resource | null>(null);
  const resource = read.data?.rows[0]?.resource;
  if (shown === null && resource) setShown(resource);
  if (shown) return <SourceExcerpt resource={shown}/>;
  if (read.data !== null) return <p>{typeof label === "string" ? label : "passage unavailable"}</p>;
  return read.error === null ? <Ruling/> : <AuthoredReadFailure {...read} noun="this passage"/>;
}

function SourceExcerpt({resource}: {resource: Resource}) {
  if (resource.excerpt === null) return <p>answer missing</p>;
  const href = resource.kind === "highlight" ? highlightSourceHref(resource) : localResourceHref(resource);
  const locator = resource.selection?.locator;
  return <>
    <Passage excerpt={resource.excerpt} color={resource.color} density={{kind: "whole"}} door={href === null ? null : {target: {href}}} />
    <PassageSource sourceRef={resource.source_ref} page={locator?.type === "pdf_page_geometry" ? locator.page_number : null} href={href} />
  </>;
}
