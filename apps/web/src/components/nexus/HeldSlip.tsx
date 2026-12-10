import Button from "@/components/ui/Button";
import type { Held } from "@/lib/passage/held";
import styles from "./Nexus.module.css";

export function HeldSlip({ held, useAsWords }: { held: Held; useAsWords(): void }) {
  return <div className={styles.heldSlip}>
    <div className={styles.heldContent}>
      <p className={styles.heldWords}>{held.text}</p>
      {held.kind === "Passage" && held.source !== null ? <p className={styles.heldSource}>{held.source}</p> : null}
    </div>
    <Button onClick={useAsWords}>use as words</Button>
  </div>;
}
