"use client";

import {useEffect, useRef, useState} from "react";
import {WorkUnavailableError, type TodoLifecycle, type TodoState, type WorkView} from "@nexus/authored/types";
import {useAuthoredQuery} from "@/lib/notes/hooks";
import {useAccountToday} from "@/lib/notes/accountDay";
import {workCommand} from "@/lib/notes/work";
import type {OutlineHistory} from "@/lib/notes/structure";
import type {ReturnFocusTarget} from "@/lib/ui/overlay";
import {isLocalDate} from "@/lib/localDate";
import {localResourceLabel} from "@/lib/resources/localResource";
import Dialog from "@/components/ui/Dialog";
import Input from "@/components/ui/Input";
import SelectField from "@/components/ui/SelectField";
import Button from "@/components/ui/Button";
import {Ruling} from "@/components/feedback/Ruling";
import AuthoredReadFailure from "./AuthoredReadFailure";
import AccountCalendarUnavailable from "./AccountCalendarUnavailable";
import styles from "./AuthoredPaneRoot.module.css";

export default function TaskCompletionDialog({noteRef, history, onClose, returnFocusTo, returnFocusFallback}: {
  noteRef: string; history: OutlineHistory; onClose(): void; returnFocusTo: ReturnFocusTarget; returnFocusFallback: ReturnFocusTarget;
}) {
  const read = useAuthoredQuery({kind: "resource", ref: noteRef});
  const resource = read.data?.rows[0]?.resource;
  const work = resource?.work;
  return <Dialog open title="todo details" onClose={onClose} returnFocusTo={returnFocusTo} returnFocusFallback={returnFocusFallback}
    initialFocus={panel => panel.querySelector<HTMLSelectElement>("select:not(:disabled)")}>
    <AuthoredReadFailure {...read} noun="this todo"/>
    {resource && work?.designation.kind === "todo" && work.designation.enabled
      ? <TodoForm title={localResourceLabel(resource)} work={work} noteRef={noteRef} history={history} onClose={onClose} readFailed={read.error !== null}/>
      : read.data ? <p>this todo is no longer being tracked.</p> : read.error === null ? <Ruling/> : null}
  </Dialog>;
}

const states = ["backlog", "next_up", "doing_now", "blocked", "done", "cancelled"] as const satisfies readonly TodoState[];

function TodoForm({title, work, noteRef, history, onClose, readFailed}: {
  title: string; work: WorkView; noteRef: string; history: OutlineHistory; onClose(): void; readFailed: boolean;
}) {
  const today = useAccountToday();
  const current = work.lifecycle ?? {state: "backlog", completed_on: null};
  // Untouched fields follow incoming revisions and are omitted from the command.
  const [edit, setEdit] = useState<TodoLifecycle | null>(null);
  const [deadline, setDeadline] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{cause: unknown} | null>(null);
  const active = useRef(true);
  useEffect(() => {active.current = true; return () => {active.current = false;};}, []);
  const shown = edit ?? current;
  const clearing = edit?.state === "done" && edit.completed_on === null && current.completed_on !== null;
  const lifecycle = clearing ? {state: "backlog" as const, completed_on: null} : shown;
  const changeState = lifecycle.state !== current.state || lifecycle.completed_on !== current.completed_on;
  const due = deadline ?? work.due_date ?? "";
  const changeDue = (due || null) !== work.due_date;
  const missingDay = lifecycle.state === "done" && lifecycle.completed_on === null && current.state !== "done";
  const dayAllowed = !missingDay && (!changeState || lifecycle.completed_on === null ||
    (today !== null && isLocalDate(lifecycle.completed_on) && lifecycle.completed_on <= today));
  const locked = busy || today === null || readFailed;
  if (error) throw error.cause;
  return <form className={styles.todoForm} onSubmit={event => {
    event.preventDefault();
    if (locked || today === null || !dayAllowed || (!changeState && !changeDue) || (due && !isLocalDate(due))) return;
    setBusy(true);
    void workCommand(history, {kind: "set_todo", ref: noteRef, today, lifecycle: changeState ? lifecycle : null,
      ...(changeDue ? {due_date: due || null} : {})}).then(() => {
      if (active.current) onClose();
    }, cause => {
      if (active.current && !(cause instanceof WorkUnavailableError)) setError({cause});
    }).finally(() => {if (active.current) setBusy(false);});
  }}>
    <p>{title}</p>
    <SelectField label="state" value={shown.state} disabled={locked} onChange={event => {
      const state = states.find(value => value === event.target.value);
      if (state) setEdit({state, completed_on: state === "done" ? current.state === "done" ? current.completed_on : today : null});
    }}>
      {states.map(state => <option key={state} value={state}>{state.replaceAll("_", " ")}</option>)}
    </SelectField>
    {shown.state === "done" ? <label>completed on
      <Input type="date" min="0001-01-01" max={changeState ? today ?? undefined : undefined} disabled={locked}
        value={shown.completed_on ?? ""} onChange={event => setEdit({state: "done", completed_on: event.target.value || null})}/>
    </label> : null}
    {clearing ? <p>clearing the completion date reopens this todo in backlog.</p> :
      shown.state === "done" && shown.completed_on === null && !missingDay ? <p>completion date unknown.</p> : null}
    <label>deadline <span className={styles.optional}>(optional)</span>
      <Input type="date" min="0001-01-01" value={due} disabled={locked} onChange={event => setDeadline(event.target.value)}/>
    </label>
    {today === null ? <AccountCalendarUnavailable/> : !dayAllowed ? <p>choose today or an earlier completion date.</p> : null}
    <div><Button type="submit" emphasis="strong" disabled={locked || !dayAllowed || (!changeState && !changeDue)}>save</Button>{" "}
      <Button onClick={onClose}>cancel</Button></div>
  </form>;
}
