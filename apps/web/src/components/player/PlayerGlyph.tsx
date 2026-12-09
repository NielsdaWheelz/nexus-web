import * as Icon from "@/lib/ui/icons";
import { cx } from "@/lib/ui/cx";
import styles from "./PlayerGlyph.module.css";

export function PlayerGlyph({ failed, sounding }: { failed: boolean; sounding: boolean }) {
  return <span className={styles.glyph} aria-hidden="true">
    <Icon.Player size={20} />
    {failed || sounding ? <span className={cx(styles.marker, failed && styles.failure)}>{failed ? "!" : null}</span> : null}
  </span>;
}
