"use client";

import type { ComponentProps, ReactElement } from "react";
import { useReaderProfile } from "@/lib/reader/ReaderProfileContext";
import { readerType } from "@/lib/reader/typography";
import { cx } from "@/lib/ui/cx";
import styles from "./Leaf.module.css";

/** The paper of a writing pane: the reader's type, its measure and margins, its text edge. */
export function Leaf({ className, style, ...props }: ComponentProps<"div">): ReactElement {
  const { style: typography, ...role } = readerType(useReaderProfile());
  return <div {...props} {...role} data-leaf="" className={cx(styles.leaf, className)} style={{ ...typography, ...style }} />;
}
