import type { ReactNode } from "react";
import AsterismMark from "./AsterismMark";
import { PRODUCT_DESCRIPTOR, PRODUCT_NAME } from "@/lib/productIdentity";
import styles from "./EntryCanvas.module.css";

interface EntryCanvasProps {
  readonly children: ReactNode;
}

export default function EntryCanvas({ children }: EntryCanvasProps) {
  return <div className={styles.canvas}>{children}</div>;
}

export function EntryIdentity({ prominent = false }: { prominent?: boolean }) {
  return (
    <div className={styles.identity} data-prominent={prominent || undefined}>
      <AsterismMark size={prominent ? 64 : 48} className={styles.mark} />
      <div className={styles.copy}>
        <p className={styles.name}>{PRODUCT_NAME}</p>
        <p className={styles.descriptor}>{PRODUCT_DESCRIPTOR}</p>
      </div>
    </div>
  );
}
