"use client";

import type { Ref } from "react";
import OverflowMenuButton from "@/components/ui/OverflowMenuButton";
import type { Subject } from "@/lib/menus/subject";
import { useThingMenu } from "./useThingMenu";

export default function HeaderMenuButton({ subject, returnFocus, triggerRef, className, chromeFocus }: {
  readonly subject: Subject;
  readonly returnFocus: () => HTMLElement | null;
  readonly triggerRef?: Ref<HTMLButtonElement>;
  readonly className?: string;
  readonly chromeFocus?: true;
}) {
  const { more } = useThingMenu(() => subject, { returnFocus });
  if (subject.thing.kind === "Ref" && subject.here.length === 0 && subject.link === null) return null;
  return <OverflowMenuButton {...more} ref={triggerRef} className={className}
    aria-label={`more actions for ${subject.head.title}`} data-pane-chrome-focus={chromeFocus} />;
}
