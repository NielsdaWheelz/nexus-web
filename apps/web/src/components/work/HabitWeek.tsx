import {useId} from "react";
import type {LocalDate} from "@nexus/authored/types";
import {formatDay, shiftLocalDate} from "@/lib/localDate";
import styles from "./workTail.module.css";

export default function HabitWeek({day, dates, label, onOpen}: {
  day: LocalDate | null; dates: readonly LocalDate[]; label: string; onOpen(day: LocalDate): void;
}) {
  const descriptionId = useId();
  if (day === null) return null;
  const days = Array.from({length: 7}, (_, index) => shiftLocalDate(day, index - 6));
  const kept = days.map(date => dates.includes(date));
  const described = kept.flatMap((checked, index) => checked ? [formatDay(days[index]!, day).toLowerCase()] : []);
  const description = described.length ? `kept: ${described.join(". ")}` : "no checks this week";
  return <button type="button" className={styles.week} data-habit-history data-row-focusable="true"
    aria-label={`habit history: ${label}, ${formatDay(day, null).toLowerCase()}`} aria-describedby={descriptionId}
    onKeyDown={event => event.stopPropagation()}
    onClick={event => {event.stopPropagation(); onOpen(day);}}>
    <span id={descriptionId} className="sr-only">{description}</span>
    {days.map((date, index) => <span key={date} aria-hidden="true" data-day={date} data-last={date === day}
      data-kept={kept[index]} data-joined={index > 0 && kept[index] && kept[index - 1]}/>)}
  </button>;
}
