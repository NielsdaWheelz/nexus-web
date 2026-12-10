"use client";

import {useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefCallback} from "react";
import {readBody} from "@nexus/authored/documents";
import {CommandTooLargeError, WorkUnavailableError, type WorkIndexItem} from "@nexus/authored/types";
import {Announcement} from "@/components/feedback/Announcement";
import {useOutcome} from "@/components/feedback/Feedback";
import AccountCalendarUnavailable from "@/components/notes/AccountCalendarUnavailable";
import AuthoredReadFailure from "@/components/notes/AuthoredReadFailure";
import BoundNoteEditor from "@/components/notes/BoundNoteEditor";
import WorkCheckbox, {type WorkCompletion} from "@/components/notes/WorkCheckbox";
import Button from "@/components/ui/Button";
import ButtonLink from "@/components/ui/ButtonLink";
import Input from "@/components/ui/Input";
import ResourceList from "@/components/ui/ResourceList";
import {useAuthenticatedAccount} from "@/lib/account/authenticatedAccount";
import {useAuthoredAccountId} from "@/lib/authored/provider";
import {IndexRowWindow} from "@/lib/collections/indexRowWindow";
import {useVariableIndex} from "@/lib/collections/variableIndex";
import {calendarDateAtUtcNoon, shiftLocalDate} from "@/lib/localDate";
import {useAccountToday} from "@/lib/notes/accountDay";
import {captureTodoToday} from "@/lib/notes/api";
import {trailingDate} from "@/lib/notes/dateWords";
import {useAuthoredQuery, useWritingDocument} from "@/lib/notes/hooks";
import {LocalCommitError, type LocalCommit} from "@/lib/notes/runtime";
import {inverseWork, type OutlineHistory} from "@/lib/notes/structure";
import {cardsDueLabel, tryWorkCommand, useOpenHabitHistory, WorkOverlayContext} from "@/lib/notes/work";
import {useResourceDraft} from "@/lib/resourceGraph/useResourceDraft";
import * as Icon from "@/lib/ui/icons";
import {useActionFocusRecovery} from "@/lib/ui/useActionFocusRecovery";
import {PaneRefreshAnchor, usePaneIndexRevision} from "@/lib/workspace/paneReturnMemento";
import HabitWeek from "./HabitWeek";
import WorkTail from "./WorkTail";
import {WorkRowMenu} from "./WorkRowMenu";
import {compareCapturedWork, compareWork, useWorkOrder, useWorkRegister, workPlacement} from "./workRegister";
import styles from "./dailyWork.module.css";

const HOLD_MS = 800;
const FOLD_MS = 240;
const WEEKDAY = new Intl.DateTimeFormat("en", {weekday:"short", timeZone:"UTC"});
const SHORT_DATE = new Intl.DateTimeFormat("en-GB", {weekday:"short", day:"numeric", month:"short", timeZone:"UTC"});

type ListKind = "work_agenda" | "work_waiting" | "work_habits";
type Held = {list: ListKind; row: WorkIndexItem};
type Departure = Held & {press: object; at: number; revision: string | null};
type Presence =
  | Departure & {phase: "leaving"; exit: "hold" | "undo" | "fold"; write: Promise<LocalCommit | null>}
  | Departure & {phase: "gone"}
  | Held & {phase: "returning"; press: object; revision: string};
type Step = (ref: string, press: object, update: (current: Presence) => Presence | null) => void;
type Board = ReturnType<typeof useWorkBoard>;
type Register = ReturnType<typeof useWorkRegister>;

function useWorkBoard(history: OutlineHistory) {
  const {say} = useOutcome();
  const [held, setHeld] = useState<ReadonlyMap<string, Held>>(() => new Map());
  const [presence, setPresence] = useState<ReadonlyMap<string, Presence>>(() => new Map());
  const [speech, setSpeech] = useState<readonly {text:string; occurrence:object}[]>([]);
  const [failure, setFailure] = useState<{error:unknown} | null>(null);
  const hold = useCallback((list: ListKind, row: WorkIndexItem, keep: boolean) => setHeld(previous => {
    const current = previous.get(row.ref);
    if (keep ? current?.list === list && current.row === row : current?.list !== list) return previous;
    const next = new Map(previous);
    if (keep) next.set(row.ref, {list, row}); else next.delete(row.ref);
    return next;
  }), []);
  const step = useCallback<Step>((ref, press, update) => setPresence(previous => {
    const current = previous.get(ref);
    if (current?.press !== press) return previous;
    const value = update(current);
    if (value === current) return previous;
    const next = new Map(previous);
    if (value === null) next.delete(ref); else next.set(ref, value);
    return next;
  }), []);
  const returnRow = (ref: string, press: object, commit: LocalCommit | null) => {
    const lifecycle = commit?.change.todos.find(todo => todo.ref === ref)?.lifecycle?.value;
    step(ref, press, current => commit === null || !lifecycle ? null : {
      ...current, phase:"returning", row:{...current.row, work:{...current.row.work, lifecycle}}, revision:commit.store_revision,
    });
  };
  const complete = (list: ListKind, row: WorkIndexItem, {intent, at}: WorkCompletion) => {
    const ref = row.ref, press = {};
    const write = tryWorkCommand(history, intent, say, {admitted: (redo, committed) => {
      if (redo) return;
      step(ref, press, current => current.phase === "leaving" ? {...current, exit:"undo"} : current);
      void committed.then(commit => returnRow(ref, press, commit), () => step(ref, press, () => null));
    }});
    setPresence(previous => new Map(previous).set(ref, {phase:"leaving", exit:"hold", list, row, press, at, revision:null, write}));
    void write.then(commit => {
      if (commit === null) {
        step(ref, press, () => null);
        return;
      }
      step(ref, press, current => current.phase === "returning" ? current : {...current, revision:commit.store_revision});
      if (commit.change.todos.some(todo => todo.ref === ref && todo.lifecycle !== null))
        setSpeech(previous => [...previous, {text:`completed: ${row.label || "empty note"}`, occurrence:press}]);
    }, error => {step(ref, press, () => null); setFailure({error});});
  };
  const undo = ({row:{ref}, press, at, write}: Extract<Presence, {phase:"leaving"}>, pressedAt: number) => {
    if (pressedAt >= at + HOLD_MS) return;
    step(ref, press, current => current.phase === "leaving" && current.exit === "hold" ? {...current, exit:"undo"} : current);
    void write.then(async commit => {
      const inverse = commit && inverseWork(commit).find(action => action.kind === "restore_todo_lifecycle" && action.ref === ref);
      if (commit === null) return null;
      const undo = inverse?.kind === "restore_todo_lifecycle" ? await tryWorkCommand(history, inverse, say) : null;
      if (undo?.change.todos.some(todo => todo.ref === ref && todo.lifecycle !== null)) return undo;
      say({fact:"this todo changed after completion."});
      return null;
    }, () => null).then(result => returnRow(ref, press, result),
    error => {step(ref, press, () => null); setFailure({error});});
  };
  if (failure) throw failure.error;
  return {held, presence, speech:speech[0], hold, step, complete, undo, spoke: (occurrence: object) => requestAnimationFrame(() => {
    setSpeech(previous => previous[0]?.occurrence === occurrence ? previous.slice(1) : previous);
  })};
}

export default function WorkSection({history}:{history:OutlineHistory}) {
  const today = useAccountToday();
  const board = useWorkBoard(history);
  const {cardsNewPerDay, cardsPacingPending} = useAuthenticatedAccount();
  const cards = useAuthoredQuery(today === null || cardsPacingPending ? null : {kind:"cards_due", local_date:today, new_per_day:cardsNewPerDay});
  const cardsDue = cards.data?.cards_due.total ?? 0;
  const {value:open, set:setOpen} = useResourceDraft("Work.Waiting", () => false);
  const waitingId = useId();
  const agenda = useWorkRegister(useMemo(() => today === null ? null : {kind:"work_agenda", local_date:today}, [today]));
  const habits = useWorkRegister(useMemo(() => today === null ? null : {kind:"work_habits", local_date:today}, [today]));
  const waitingPresence = [...board.presence.values()].filter(item => item.list === "work_waiting");
  const waitingInUse = [...board.held.values()].some(item => item.list === "work_waiting") ||
    waitingPresence.some(item => item.phase !== "gone");
  const waitingActive = open || waitingInUse || waitingPresence.length > 0;
  const tally = agenda.description?.waiting;
  const readWaiting = waitingActive || !!(tally?.backlog || tally?.blocked);
  const waiting = useWorkRegister(useMemo(() => !readWaiting || today === null ? null : {kind:"work_waiting", local_date:today}, [readWaiting, today]), waitingActive);
  // The two subscriptions can deliver different revisions. When both contain a
  // ref, the newer read owns it unless the reader still holds the other row.
  const waitingNewer = waiting.revision !== null && agenda.revision !== null && BigInt(waiting.revision) > BigInt(agenda.revision);
  const duplicates = useMemo(() => new Map<string, Held>([...agenda.rows].flatMap(([ref, row]) => {
    const other = waiting.rows.get(ref);
    return other === undefined ? [] : [[ref, waitingNewer ? {list:"work_waiting", row:other} : {list:"work_agenda", row}] as const];
  })), [agenda.rows, waiting.rows, waitingNewer]);
  const summary = [tally?.backlog ? `${tally.backlog} in backlog` : "", tally?.blocked ? `${tally.blocked} blocked` : ""].filter(Boolean).join(" · ");
  const week = today === null ? [] : Array.from({length:7}, (_, index) => shiftLocalDate(today, index - 6));
  const kept = habits.description?.all_kept ?? false;
  return <section className={styles.work} aria-label="work">
    {today === null ? <AccountCalendarUnavailable /> : null}
    <WorkList kind="work_agenda" work={agenda} today={today} history={history} board={board} ariaLabel="agenda" duplicates={duplicates}/>
    <TodoCapture today={today} history={history} empty={agenda.description?.total === 0 && ![...board.presence.values()].some(item => item.list === "work_agenda" && item.phase !== "gone")}/>
    <div className={styles.habits}>
      <ButtonLink href="/habits">habits</ButtonLink>
      {week.length === 0 ? null : <span className={styles.weekLabels} aria-hidden="true" data-kept={kept || undefined}>
        {week.map(day => <span key={day} data-today={day === today || undefined}>{WEEKDAY.format(calendarDateAtUtcNoon(day)).toLowerCase()[0]}</span>)}
      </span>}
    </div>
    <WorkList kind="work_habits" work={habits} today={today} history={history} board={board} ariaLabel="habits"/>
    {summary || cardsDue > 0 ? <div className={styles.foot}>
      {summary ? <Button aria-expanded={open} aria-controls={waitingId}
        onClick={() => setOpen(value => !value)}>{summary}</Button> : null}
      {cardsDue > 0 ? <ButtonLink href="/cards">{cardsDueLabel(cardsDue)}</ButtonLink> : null}
    </div> : null}
    <div id={waitingId} hidden={!open || !summary && !waitingInUse}>
      {waitingActive ? <WorkList kind="work_waiting" work={waiting} today={today} history={history} board={board} ariaLabel="waiting todos" duplicates={duplicates}/> : null}
    </div>
    <Announcement text={board.speech?.text ?? ""} occurrence={board.speech?.occurrence} onPublish={board.spoke} level="Polite"/>
  </section>;
}

function WorkList({kind, work, today, history, board, ariaLabel, duplicates}: {
  kind: ListKind; work: Register; today: string | null; history: OutlineHistory; board: Board; ariaLabel: string;
  duplicates?: ReadonlyMap<string, Held>;
}) {
  const account = useAuthoredAccountId();
  const list = useRef<HTMLUListElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const {held, presence, step} = board;
  const records = useMemo(() => new Map([...presence].filter(([, item]) => item.list === kind)), [presence, kind]);
  const retained = useMemo(() => {
    const rows = new Map([...duplicates ?? [], ...presence, ...held]);
    return new Map([...rows].filter(([, item]) => kind === "work_habits" ? item.list === kind : item.list !== "work_habits"));
  }, [held, presence, kind, duplicates]);
  const excluded = useMemo(() => new Set([...retained].filter(([ref, item]) => item.list !== kind || records.get(ref)?.phase === "gone").map(([ref]) => ref)),
    [retained, records, kind]);
  const rows = useMemo(() => new Map([...retained].map(([ref,item]) => [ref, item.row])), [retained]);
  const place = useAuthoredQuery(kind !== "work_habits" && work.sparse && today !== null && work.revision !== null && rows.size
    ? {kind, local_date:today, expected_revision:work.revision, at:{kind:"place", rows:[...rows.values()].map(workPlacement)}} : null);
  const answer = place.data?.work_index;
  const placements = place.data?.store_revision === work.revision && answer?.kind === "placements" ? answer.items : null;
  useLayoutEffect(() => {
    if (work.revision === null || work.sparse && placements === null) return;
    const listed = work.sparse ? new Set(placements?.filter(row => row.present).map(row => row.ref)) : work.rows;
    const revision = BigInt(work.revision);
    for (const [ref, item] of records) {
      if (item.revision === null || revision < BigInt(item.revision)) continue;
      if (item.phase === "returning" ? !listed.has(ref) || work.rows.has(ref) :
          item.phase === "gone" || item.exit !== "undo" && listed.has(ref)) step(ref, item.press, () => null);
    }
  }, [work.revision, work.rows, work.sparse, placements, records, step]);
  const current = work.presentation !== null && work.presentation.revision === work.revision;
  const admitted = current && (kind === "work_habits" || !work.sparse || rows.size === 0 || placements !== null);
  const ranked = useWorkOrder(work.presentation?.ranked, current ? placements : null, rows, excluded);
  const visible = useMemo(() => {
    const view = new Map([...rows, ...work.rows]);
    for (const ref of excluded) view.delete(ref);
    return view;
  }, [rows, work.rows, excluded]);
  const ids = useMemo(() => {
    return [...visible.values()].sort(kind === "work_habits" ? compareCapturedWork : compareWork).map(row => row.ref);
  }, [kind, visible]);
  const proposed = {account, today, revision:work.presentation?.revision ?? null, ranked, ids};
  const published = useRef<typeof proposed | null>(null);
  const view = !admitted && published.current?.account === account && published.current.today === today ? published.current : proposed;
  useLayoutEffect(() => {if (admitted) published.current = proposed;});
  const pins = useMemo(() => new Set([...retained].filter(([ref, item]) => item.list === kind && !excluded.has(ref)).map(([ref]) => ref)),
    [retained, excluded, kind]);
  const index = useVariableIndex({scope:kind, ids:view.ids, ranked:view.ranked, list, estimate:48, pinned:pins, windowed:view.ranked !== undefined});
  usePaneIndexRevision(kind, view.revision, today === null || view.revision !== null || work.read.error !== null || work.error !== null);
  const layout = useMemo(() => ({result:work.read.data, retained, records, windowed:index.windowed}), [work.read.data, retained, records, index.windowed]);
  const listFocus = () => root.current?.getClientRects().length ? root.current
    : root.current?.closest("section")?.querySelector<HTMLElement>('[aria-label="agenda"][tabindex="-1"]') ?? null;
  const nextSign = (rank: number) => {
    const live = [...(list.current?.querySelectorAll<HTMLElement>('[data-index] [role="checkbox"]:not([aria-disabled="true"])') ?? [])]
      .filter(sign => Number(sign.closest<HTMLElement>("[data-index]")?.dataset.index) !== rank);
    return live.find(sign => Number(sign.closest<HTMLElement>("[data-index]")?.dataset.index) > rank) ?? live.at(-1) ?? listFocus();
  };
  // The first publication can move the journal below the reading line.
  return <PaneRefreshAnchor identity={kind} value={layout} ready>
    <div ref={root} tabIndex={-1} aria-label={ariaLabel}>
      <AuthoredReadFailure {...(work.read.error ? work.read : place.error ? place : {error:work.error, retry:work.retry})} noun={ariaLabel}/>
      <ResourceList ref={list} returnScope={kind} ariaLabel={ariaLabel} busy={work.read.pending && work.read.data === null}
        windowed={index.windowed} height={index.height}>
        {index.slots.map(({id, rank, top, size}) => {
          const item = records.get(id);
          const row = visible.get(id);
          const style: CSSProperties | undefined = top === undefined ? undefined :
            {position:"absolute", insetInline:0, top, blockSize:size, overflowY:size === undefined ? undefined : "clip"};
          if (!row || excluded.has(id)) return <li key={id} aria-hidden="true" role="presentation" style={style}/>;
          return <WorkRow key={id} row={row} listed={work.rows.has(id)} kind={kind} today={today} history={history}
            item={item} board={board} recover={listFocus} afterKeyboardPress={() => nextSign(rank)?.focus({preventScroll:true})} slot={{ref:index.measure, rank, count:index.count, style}}/>;
        })}
      </ResourceList>
    </div>
  </PaneRefreshAnchor>;
}

function TodoCapture({today, history, empty}: {today:string | null; history:OutlineHistory; empty:boolean}) {
  const {say} = useOutcome();
  const input = useRef<HTMLInputElement>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const [failure, setFailure] = useState<{error:unknown} | null>(null);
  const draft = useResourceDraft("Work.Capture", () => ({text:"", due:null as string | null, dismissed:false}),
    value => ({changed:value.text.length > 0, unconfirmed:false, stopsBrowserWork:false}));
  const candidate = today === null || draft.value.dismissed ? null : trailingDate(draft.value.text, today);
  const clear = () => draft.set({text:"", due:null, dismissed:false});
  const accept = () => {
    if (candidate === null) return;
    draft.set({text:candidate.words, due:candidate.date, dismissed:true});
    input.current?.focus();
  };
  if (failure) throw failure.error;
  return <form className={styles.capture} data-collection-row-id="capture" onSubmit={event => {
    event.preventDefault();
    const {text, due} = draft.read();
    if (today === null || !text.trim()) return;
    clear();
    queue.current = queue.current.then(async () => {
      try {await captureTodoToday(history, today, text, due);}
      catch (error) {if (error instanceof LocalCommitError) await error.completion; else throw error;}
    }).catch(error => {
      if (error instanceof WorkUnavailableError || error instanceof CommandTooLargeError) say({fact:`couldn't add "${text}".`});
      else setFailure({error});
    });
  }}>
    <span className={styles.sign} aria-hidden="true"><Icon.Work sign={{kind:"todo", state:"backlog"}}/></span>
    {empty ? <span className={styles.empty}>nothing owed.</span> : null}
    <Input ref={input} bare aria-label="todo" placeholder="todo" value={draft.value.text} disabled={today === null}
      onChange={event => {const text = event.target.value; draft.set(value => ({...value, text, dismissed:false}));}}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === "Tab" && !event.shiftKey && candidate !== null) {event.preventDefault(); accept();}
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          if (candidate === null) clear(); else draft.set(value => ({...value, dismissed:true}));
        }
      }}/>
    {candidate === null ? null : <Button className={styles.chip} onClick={accept}>
      {`${candidate.word} → ${SHORT_DATE.format(calendarDateAtUtcNoon(candidate.date)).replace(",", "").toLowerCase()}`}
    </Button>}
    {draft.value.due === null || candidate !== null ? null : <span className={styles.accepted}>
      {SHORT_DATE.format(calendarDateAtUtcNoon(draft.value.due)).replace(",", "").toLowerCase()}
    </span>}
  </form>;
}

type WorkSlot = {ref: RefCallback<HTMLLIElement> | undefined; rank:number; count:number; style:CSSProperties | undefined};

function WorkRow({slot, row, listed, kind, today, history, item, board, recover, afterKeyboardPress}: {
  slot:WorkSlot; row:WorkIndexItem; listed:boolean; kind:ListKind; today:string | null; history:OutlineHistory;
  item:Presence | undefined; board:Board; recover():HTMLElement | null; afterKeyboardPress():void;
}) {
  const ref = row.ref;
  const {hold, step} = board;
  const read = useAuthoredQuery(listed ? null : {kind:"work_row", ref, local_date:today});
  const proof = read.data?.work_index;
  const latest = proof?.kind === "row" ? proof.item : undefined;
  const showingOpen = item?.phase === "returning" || item?.phase === "leaving" && item.exit === "undo";
  const resource = showingOpen ? item.row : latest ?? row;
  const deleted = latest === null;
  const overlay = useContext(WorkOverlayContext);
  const opened = useWritingDocument(ref);
  const document = opened.document;
  const label = useMemo(() => resource.label ?? (document === null ? null :
    readBody(document.doc).body_text.split("\n", 1)[0]!.trim()), [document, resource.label]);
  const root = useRef<HTMLLIElement>(null);
  useActionFocusRecovery(root, recover);
  const [focused, setFocused] = useState(false), [pins, setPins] = useState(0);
  const [attachment, setAttachment] = useState(false), [reference, setReference] = useState(false);
  const openHabit = useOpenHabitHistory();
  const retaining = focused || pins > 0 || attachment || reference || overlay === ref;
  useLayoutEffect(() => {hold(kind, row, retaining);}, [hold, kind, row, retaining]);
  useEffect(() => {
    const mounted = row;
    return () => hold(kind, mounted, false);
    // The hold belongs to the mounted ref. Subsequent data updates replace its value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hold, kind, ref]);
  const rowWindow = useMemo(() => ({interact: () => {}, pin: () => {
    setPins(value => value + 1);
    return () => setPins(value => value - 1);
  }}), []);
  const leaving = item?.phase === "leaving" ? item : null;
  const press = leaving?.press, at = leaving?.at, exit = leaving?.exit;
  useLayoutEffect(() => {
    if (press === undefined || at === undefined || exit === "undo" || exit === "fold" && retaining) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const depart = () => step(ref, press, current => {
      if (current.phase !== "leaving" || current.exit !== exit) return current;
      return exit === "fold" || reduced && !retaining ? {...current, phase:"gone"} : {...current, exit:"fold"};
    });
    const end = exit === "fold" ? performance.now() + (reduced ? 0 : FOLD_MS) : at + HOLD_MS;
    let timer: ReturnType<typeof setTimeout>;
    const wait = () => {
      const remaining = end - performance.now();
      if (remaining > 0) timer = setTimeout(wait, remaining); else depart();
    };
    wait();
    return () => clearTimeout(timer);
  }, [press, at, exit, retaining, ref, step]);
  if (resource.work.designation.kind === "card" && !retaining) return null;
  const fold = exit === "fold" && !retaining;
  const displayed = {...resource, label};
  return <IndexRowWindow window={rowWindow} id={ref}><WorkRowMenu resource={deleted ? null : displayed} history={history} recover={recover}>
    {(rowMenu, signMenu) => <li {...rowMenu} ref={node => {root.current = node; slot.ref?.(node);}}
    className={styles.row} data-work-ref={ref} data-collection-row-id={ref} data-index={slot.rank} aria-posinset={slot.rank + 1}
    aria-setsize={slot.count} style={slot.style} data-fold={fold || undefined}
    data-done={(leaving !== null && !showingOpen || resource.work.lifecycle?.state === "done") || undefined}
    data-cancelled={resource.work.lifecycle?.state === "cancelled" || undefined}
    onFocusCapture={event => {if (event.currentTarget.contains(event.target)) setFocused(!event.target.closest('[role="checkbox"]'));}}
    onBlurCapture={event => {
      if (event.relatedTarget instanceof Node && root.current?.contains(event.relatedTarget)) return;
      queueMicrotask(() => {if (!root.current?.contains(window.document.activeElement)) setFocused(false);});
    }}>
    <div className={styles.line}>
      <span className={styles.sign}>{deleted ? null : <WorkCheckbox resource={displayed} today={today} history={history}
        presentDone={leaving !== null && !showingOpen} pending={exit === "undo" || fold}
        onUndo={leaving?.exit === "hold" ? at => board.undo(leaving, at) : undefined}
        menu={signMenu}
        onComplete={event => {
          board.complete(kind, displayed, event);
          if (event.keyboard) afterKeyboardPress();
        }}/>}</span>
      <div className={styles.writing}>
        {deleted ? <p className={styles.empty}>this note was deleted.</p> : null}
        <AuthoredReadFailure {...opened} noun="this note"/>
        <AuthoredReadFailure {...read} noun="this work"/>
        {document ? <BoundNoteEditor noteRef={ref} document={document} session={history}
          onAttachmentActiveChange={setAttachment} onLinkInputActiveChange={setReference}/> : null}
      </div>
      <div className={styles.tail} data-leaf-tail="">
        {resource.work.designation.kind === "habit" ?
          <HabitWeek day={today} dates={resource.work.habit_dates} label={label ?? "habit"} onOpen={day => openHabit(ref, day, history)}/> :
          leaving !== null && !showingOpen ? null : <WorkTail work={resource.work} today={today}/>}
      </div>
    </div>
    </li>}
  </WorkRowMenu></IndexRowWindow>;
}
