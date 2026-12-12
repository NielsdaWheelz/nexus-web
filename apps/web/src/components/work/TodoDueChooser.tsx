import {useId} from "react";
import type {LocalDate} from "@nexus/authored/types";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import {isLocalDate, nextWeekday, shiftLocalDate} from "@/lib/localDate";
import styles from "./todoChooser.module.css";

export default function TodoDueChooser({date, today, onChoose}: {
  readonly date: LocalDate | null; readonly today: LocalDate; readonly onChoose: (value: LocalDate | null) => void;
}) {
  const presets = [
    ["none", null], ["today", today], ["tomorrow", shiftLocalDate(today, 1)], ["next week", nextWeekday(today, 1)],
  ] as const;
  return <div className={styles.chooser}>
    <div className={styles.choices}>
      {presets.map(([label, value]) => <Button key={label} aria-pressed={value === date}
        onClick={() => onChoose(value)}>{label}</Button>)}
    </div>
    <TodoDateField label="custom date" value={date} onChoose={onChoose}/>
  </div>;
}

export function TodoDateField({label, value, max, onChoose}: {
  readonly label: string; readonly value: LocalDate | null; readonly max?: LocalDate;
  readonly onChoose: (value: LocalDate) => void;
}) {
  const id = useId();
  return <form className={styles.date} onSubmit={event => {
    event.preventDefault();
    const date = new FormData(event.currentTarget).get("date");
    if (typeof date === "string" && isLocalDate(date)) onChoose(date);
  }}>
    <label htmlFor={id}>{label}</label>
    <Input id={id} name="date" type="date" required min="0001-01-01" max={max} defaultValue={value ?? ""}/>
    <Button type="submit">set date</Button>
  </form>;
}
