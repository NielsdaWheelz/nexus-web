import { useId, type KeyboardEvent, type ReactNode } from "react";
import { cx } from "@/lib/ui/cx";
import ChoiceField from "./ChoiceField";
import Segments from "./Segments";
import styles from "./ChoiceField.module.css";
import segments from "./Segments.module.css";

/** Native exclusive choice: one fieldset, its radios sharing one name. */
export default function RadioGroup<V extends string>({
  label, value, choices, onChange, disabled, description, presentation = "Inline", legend = "Visible",
  ordinal, trackClassName, "aria-describedby": describedBy,
}: {
  readonly label: string;
  readonly value: V;
  readonly choices: readonly { readonly value: V; readonly label: ReactNode; readonly glyph?: ReactNode; readonly disabled?: boolean; readonly help?: string }[];
  readonly onChange: (value: V) => void;
  readonly disabled?: boolean;
  readonly description?: string;
  readonly presentation?: "Inline" | "Segmented";
  readonly legend?: "Visible" | "Hidden";
  readonly ordinal?: true;
  readonly trackClassName?: string;
  readonly "aria-describedby"?: string;
}) {
  const name = useId();
  const descriptionId = useId();
  const segmented = presentation === "Segmented";
  function stopAtEdge(event: KeyboardEvent<HTMLFieldSetElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !(event.target instanceof HTMLInputElement)) return;
    const current = event.target.value;
    if ((event.key === "ArrowRight" || event.key === "ArrowDown") && current === choices.at(-1)?.value ||
      (event.key === "ArrowLeft" || event.key === "ArrowUp") && current === choices[0]?.value) event.preventDefault();
  }
  const fields = choices.map((choice) => segmented && choice.glyph !== undefined
    ? <label key={choice.value} className={segments.segment} data-step={ordinal ? choice.value : undefined} data-indicated={value === choice.value || undefined}>
        <input className={styles.coveringInput} type="radio" name={name} value={choice.value} checked={value === choice.value}
          disabled={choice.disabled} onChange={() => onChange(choice.value)} />
        <span aria-hidden="true">{choice.glyph}</span><span className="sr-only">{choice.label}</span>
      </label>
    : <ChoiceField key={choice.value} type="radio" name={name} value={choice.value} label={choice.label} help={choice.help} disabled={choice.disabled} presentation={segmented ? "Segment" : "Inline"} checked={value === choice.value} onChange={() => onChange(choice.value)} />);
  return (
    <fieldset className={styles.group} disabled={disabled} onKeyDown={ordinal ? stopAtEdge : undefined}
      aria-describedby={cx(describedBy, description && descriptionId) || undefined}>
      <legend className={legend === "Hidden" ? "sr-only" : undefined}>{label}</legend>
      {segmented ? <Segments value={value} className={trackClassName}>{fields}</Segments> : <div className={styles.choices}>{fields}</div>}
      {description ? <p id={descriptionId} className={styles.groupDescription}>{description}</p> : null}
    </fieldset>
  );
}
