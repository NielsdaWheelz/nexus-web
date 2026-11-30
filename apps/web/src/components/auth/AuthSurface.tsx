import type { ReactNode } from "react";
import EntryCanvas, { EntryIdentity } from "@/components/EntryCanvas";
import styles from "./AuthSurface.module.css";

interface AuthSurfaceProps {
  readonly title: string;
  readonly description?: string;
  readonly children: ReactNode;
}

export default function AuthSurface({
  title,
  description,
  children,
}: AuthSurfaceProps) {
  return (
    <EntryCanvas>
      <main className={styles.surface}>
        <EntryIdentity prominent />
        <section className={styles.task}>
          <div className={styles.introduction}>
            <h1 className={styles.title}>{title}</h1>
            {description ? (
              <p className={styles.description}>{description}</p>
            ) : null}
          </div>
          {children}
        </section>
      </main>
    </EntryCanvas>
  );
}
