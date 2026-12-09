import type {LocalDate, WorkView} from "@nexus/authored/types";
import {workWhen} from "@/lib/notes/work";
import styles from "./workTail.module.css";

export default function WorkTail({work, today}: {work: WorkView; today: LocalDate | null}) {
  const when = workWhen(work, today);
  return when === null ? null : <span className={styles.when} data-work-tail data-tone={when.tone}>{when.text}</span>;
}
