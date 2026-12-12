"use client";

import type {ResourceProjection, WorkIndexItem} from "@nexus/authored/types";
import type {HTMLAttributes} from "react";
import type {OutlineHistory} from "@/lib/notes/structure";
import {useWorkCheck, workChecked, workSignLabel, type WorkIntent, type WorkSign} from "@/lib/notes/work";
import {localResourceLabel} from "@/lib/resources/localResource";
import * as Icon from "@/lib/ui/icons";
import styles from "./WorkCheckbox.module.css";

export interface WorkCompletion {intent: WorkIntent; keyboard: boolean; at: number}

export default function WorkCheckbox({resource, today, date = today, history, presentDone = false, pending = false, onComplete, onUndo, menu}: {
  resource:WorkIndexItem | ResourceProjection; today:string | null; date?:string | null; history:OutlineHistory;
  presentDone?:boolean; pending?:boolean; onComplete?(completion:WorkCompletion):void; onUndo?(at:number):void;
  menu?:Pick<HTMLAttributes<HTMLElement>, "aria-haspopup" | "onPointerDown" | "onKeyDown" | "onContextMenu">;
}) {
  const label = "label" in resource ? (resource.label ?? "note") || "empty note" : localResourceLabel(resource);
  const check = useWorkCheck({...resource, label}, today, history, date);
  if (check === null || resource.work === null) return null;
  const sign: WorkSign = presentDone ? {kind:"todo", state:"done"} : check.sign;
  const name = presentDone ? workSignLabel(sign, label, resource.work.due_date, date, today, true) : check.label;
  if (!resource.work.designation.enabled)
    return <span role="img" aria-label={name} className={styles.checkbox}><Icon.Work sign={sign}/></span>;
  return <button {...menu} type="button" role="checkbox"
    className={styles.checkbox} aria-checked={workChecked(sign)} aria-disabled={pending || check.busy || check.disabled || presentDone && !onUndo}
    aria-label={name} data-row-focusable="true"
    onPointerDown={event => {
      menu?.onPointerDown?.(event);
      if (event.button === 0) event.preventDefault();
      event.stopPropagation();
    }}
    onKeyDown={event => {
      menu?.onKeyDown?.(event);
      if (!event.defaultPrevented) check.onKeyDown(event);
      event.stopPropagation();
    }}
    onClick={event => {
      event.stopPropagation();
      if (pending || check.disabled) return;
      if (presentDone) {onUndo?.(event.timeStamp); return;}
      if (check.intent === null) return;
      if (onComplete && check.intent.kind === "set_todo" && check.intent.lifecycle?.state === "done") {
        onComplete({intent:check.intent, keyboard:event.detail === 0 && document.activeElement === event.currentTarget, at:event.timeStamp});
      } else void check.toggle();
    }}><Icon.Work sign={sign}/></button>;
}
