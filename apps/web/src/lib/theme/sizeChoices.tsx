import RadioGroup from "@/components/ui/RadioGroup";
import { parseStep, setStep, STEPS, useStep, type Step } from "./size";
import styles from "./sizeChoices.module.css";

const names: Record<Step, string> = {
  [-2]: "2 steps smaller",
  [-1]: "1 step smaller",
  0: "default",
  1: "1 step larger",
  2: "2 steps larger",
  3: "3 steps larger",
  4: "4 steps larger",
};

export const sizeChoices = STEPS.map(step => ({
  value: String(step),
  label: <>
    <span className={styles.glyph} data-step={step} aria-hidden="true"><span>A</span></span>
    <span className="sr-only">{names[step]}</span>
  </>,
}));

export function SizeSegments({ label, description }: { readonly label: string; readonly description?: string }) {
  const step = useStep();
  return <div className={styles.sizeGroup}>
    <RadioGroup label={label} description={description} legend={description ? "Visible" : "Hidden"}
      presentation="Segmented" ordinal value={String(step)} choices={sizeChoices} onChange={value => setStep(parseStep(value))} />
  </div>;
}
