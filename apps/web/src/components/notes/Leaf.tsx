"use client";

import type { ComponentProps, ReactElement } from "react";
import { readerType } from "@/lib/reader/typography";
import { cx } from "@/lib/ui/cx";
import styles from "./Leaf.module.css";

/** The paper of a writing pane: the reader's type, its measure and margins, its text edge. */
export function Leaf({ className, ...props }: ComponentProps<"div">): ReactElement {
  return <div {...props} {...readerType} data-leaf="" className={cx(styles.leaf, className)} />;
}
