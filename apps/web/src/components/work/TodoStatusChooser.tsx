import type {LocalDate, TodoLifecycle, TodoState} from "@nexus/authored/types";
import Button from "@/components/ui/Button";
import * as Icon from "@/lib/ui/icons";
import {TodoDateField} from "./TodoDueChooser";
import styles from "./todoChooser.module.css";

const states = ["backlog", "next_up", "doing_now", "blocked", "done", "cancelled"] as const satisfies readonly TodoState[];

export default function TodoStatusChooser({lifecycle, today, onChoose}: {
  readonly lifecycle: TodoLifecycle; readonly today: LocalDate; readonly onChoose: (value: TodoLifecycle) => void;
}) {
  return <div className={styles.chooser}>
    <div className={styles.choices}>
      {states.map(state => <Button key={state} aria-pressed={state === lifecycle.state}
        icon={<Icon.Work sign={{kind: "todo", state}} size={14}/>}
        onClick={() => onChoose(state === lifecycle.state ? lifecycle : {state, completed_on: state === "done" ? today : null})}>
        {state.replaceAll("_", " ")}
      </Button>)}
    </div>
    {lifecycle.state === "done" && <TodoDateField label="done on" value={lifecycle.completed_on} max={today}
      onChoose={completed_on => onChoose({state: "done", completed_on})}/>}
  </div>;
}
