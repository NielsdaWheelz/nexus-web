import { STEPS, type Step } from "./size";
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
  label: names[step],
  glyph: <span className={styles.glyph}>A</span>,
}));
