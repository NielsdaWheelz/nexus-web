import {useId, useRef, useState} from "react";
import type {LocalDate, TodoLifecycle, TodoState} from "@nexus/authored/types";
import {isLocalDate, nextWeekday, shiftLocalDate} from "@/lib/localDate";
import * as Icon from "@/lib/ui/icons";
import Input from "@/components/ui/Input";
import styles from "./todoFacts.module.css";

const states = ["backlog", "next_up", "doing_now", "blocked", "done", "cancelled"] as const satisfies readonly TodoState[];

export type TodoFact = {kind: "lifecycle"; lifecycle: TodoLifecycle} | {kind: "deadline"; due: LocalDate | null};

export default function TodoFacts({lifecycle, deadline, today, disabled, presentation, onCommit, onDiscard}: {
  lifecycle: TodoLifecycle; deadline: LocalDate | null; today: LocalDate | null; disabled: boolean;
  presentation: "menu" | "sheet"; onCommit(fact: TodoFact): void; onDiscard(): void;
}) {
  const tabIndex = presentation === "menu" ? -1 : undefined;
  const locked = disabled || today === null;
  const deadlines = [
    ["none", null], ["today", today], ["tomorrow", today && shiftLocalDate(today, 1)], ["next week", today && nextWeekday(today, 1)],
  ] as const;
  return <div className={styles.facts}>
    <div className={styles.rail} role="group" aria-label="todo state">
      {states.map(state => <button type="button" key={state} disabled={locked} tabIndex={tabIndex}
        role={presentation === "menu" ? "menuitemradio" : undefined}
        aria-label={state.replaceAll("_", " ")}
        aria-checked={presentation === "menu" ? state === lifecycle.state : undefined}
        aria-pressed={presentation === "sheet" ? state === lifecycle.state : undefined}
        data-selected={state === lifecycle.state}
        onClick={() => onCommit({kind: "lifecycle", lifecycle: {state,
          completed_on: state !== "done" ? null : lifecycle.state === "done" ? lifecycle.completed_on : today}})}>
        <Icon.Work sign={{kind: "todo", state}} size={14}/>
      </button>)}
    </div>
    {lifecycle.state === "done" && <DateFact label="done on" value={lifecycle.completed_on} latest={today}
      tabIndex={tabIndex} disabled={locked} onDiscard={onDiscard} onCommit={completed_on => {
        if (completed_on !== null) onCommit({kind: "lifecycle", lifecycle: {state: "done", completed_on}});
      }}/>}
    <div className={styles.deadlines} role="group" aria-label="deadline choices">
      {deadlines.map(([label, due]) => <button key={label} type="button" tabIndex={tabIndex} disabled={locked}
        role={presentation === "menu" ? "menuitem" : undefined}
        onClick={() => onCommit({kind: "deadline", due})}>{label}</button>)}
    </div>
    <DateFact label="deadline" value={deadline} latest={null} tabIndex={tabIndex} disabled={locked}
      onDiscard={onDiscard} onCommit={due => onCommit({kind: "deadline", due})}/>
  </div>;
}

function DateFact({label, value, latest, tabIndex, disabled, onCommit, onDiscard}: {
  label: string; value: LocalDate | null; latest: LocalDate | null; tabIndex?: number; disabled: boolean;
  onCommit(date: LocalDate | null): void; onDiscard(): void;
}) {
  const errorId = useId();
  const finished = useRef(false);
  const [error, setError] = useState("");
  const commit = (input: HTMLInputElement) => {
    if (disabled || finished.current || !input.validity.badInput && input.value === (value ?? "")) return;
    const date = input.value;
    const message = input.validity.badInput || date !== "" && !isLocalDate(date) ? "enter a full date"
      : latest !== null && !date ? "keep a completion date"
      : latest !== null && date > latest ? "choose today or earlier" : "";
    input.setCustomValidity(message);
    setError(message);
    if (message) return;
    finished.current = true;
    onCommit(date || null);
  };
  return <label className={styles.date}>
    {label}
    <Input aria-label={label} type="date" size="sm" min="0001-01-01" max={latest ?? undefined}
      data-menu-field aria-invalid={error ? true : undefined} aria-describedby={errorId}
      defaultValue={value ?? ""} disabled={disabled} tabIndex={tabIndex}
      onChange={event => {event.currentTarget.setCustomValidity(""); setError("");}}
      onKeyDown={event => {
        // The input owns its segments. Native Tab may leave the field and commit via blur.
        if (event.key !== "Tab" || tabIndex === -1) event.stopPropagation();
        if (event.nativeEvent.isComposing || event.keyCode === 229) return;
        if (event.key === "Escape") {
          event.preventDefault();
          finished.current = true;
          onDiscard();
        } else if (event.key === "Enter") {
          event.preventDefault();
          commit(event.currentTarget);
        }
      }} onBlur={event => commit(event.currentTarget)}/>
    <span id={errorId} role="status" className={styles.error}>{error}</span>
  </label>;
}
