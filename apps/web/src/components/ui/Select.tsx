import * as Icon from "@/lib/ui/icons";
import type { ComponentProps } from "react";
import { cx } from "@/lib/ui/cx";
import styles from "./Field.module.css";

/** A native select with the field appearance and a chevron. */
export default function Select({
  size = "md",
  className,
  children,
  ...rest
}: Omit<ComponentProps<"select">, "size"> & { size?: "sm" | "md" }) {
  return (
    <div className={cx(styles.selectWrap, styles[size], className)}>
      <select
        className={cx(styles.field, styles.boxed, styles.select, styles[size])}
        {...rest}
      >
        {children}
      </select>
      <Icon.Choose
        size={size === "sm" ? 14 : 16}
        className={styles.chevron}
        aria-hidden="true"
      />
    </div>
  );
}
