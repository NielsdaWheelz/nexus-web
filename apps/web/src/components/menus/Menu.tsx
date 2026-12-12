"use client";

import { useId, useLayoutEffect, useRef, useSyncExternalStore, type ButtonHTMLAttributes, type KeyboardEvent, type RefObject } from "react";
import { createPortal } from "react-dom";
import Artwork from "@/components/ui/Artwork";
import { readMobileCssLength } from "@/lib/mobileShell/viewport";
import { verbDefinition, type Ask } from "@/lib/menus/catalog";
import type { ActivationTarget, Target } from "@/lib/menus/machine";
import type { MenuHead } from "@/lib/menus/subject";
import type { Menu as MenuModel, Row } from "@/lib/menus/verbs";
import { cx } from "@/lib/ui/cx";
import { isPointerClick } from "@/lib/ui/dragGesture";
import { useOverlayContainer } from "@/lib/ui/overlay";
import { hasMenuChord, isActivationKey, isComposingKey, nextRovingIndexForKey, nextRovingMatch } from "@/lib/ui/rovingIndex";
import { workspaceTargetActivationIntent, type TargetActivationEvent } from "@/lib/ui/targetActivation";
import styles from "./Menu.module.css";

export const liveRow = "[data-menu-kind][data-menu-row]:not([inert] *)";

export function menuControl(node: EventTarget | null): HTMLElement | null {
  return node instanceof Element ? node.closest<HTMLElement>(liveRow) : null;
}

export function menuTarget(control: HTMLElement | null, event?: TargetActivationEvent): ActivationTarget | null {
  if (!control) return null;
  const activation = event && control.hasAttribute("aria-keyshortcuts")
    ? workspaceTargetActivationIntent(event, "activate") : { kind: "Open", intent: "default" } as const;
  return activation.kind === "Open" ? { kind: control.dataset.menuKind as Target["kind"],
    row: Number(control.dataset.menuRow), fork: activation.intent === "new_pane" ? true : undefined } : null;
}

export function MenuSheetHeader({ head }: { readonly head: MenuHead }) {
  return <div className={styles.header}>
    <Artwork title={head.title} source={head.cover ?? { kind: "Absent" }} size={40} />
    <div className={styles.identity}>
      <h2 className={styles.title}>{head.title}</h2>
      {head.byline && <p className={styles.line}>{head.byline}</p>}
    </div>
  </div>;
}

type RowSurface = Pick<ButtonHTMLAttributes<HTMLButtonElement>, "role" | "tabIndex">;
type ButtonRow = Row | { readonly kind: "Keep" | "Destroy"; readonly word: string };
const beside = (row: ButtonRow) => row.kind === "Act" && row.choice.kind === "Go" && row.choice.beside;

function MenuRow({ row, index, description, surface }: {
  readonly row: ButtonRow; readonly index: number; readonly description?: string;
  readonly surface: RowSurface;
}) {
  const blocked = row.kind === "Blocked";
  const link = beside(row);
  const checked = row.kind === "Act" && row.choice.kind === "Here" ? row.choice.checked : undefined;
  const toggle = checked === undefined ? undefined : surface.role === "menuitem"
    ? { role: "menuitemcheckbox" as const, "aria-checked": checked }
    : { "aria-pressed": checked };
  const props = {
    ...surface, ...toggle, className: styles.row, "aria-label": row.word, "aria-disabled": blocked,
    "aria-describedby": description, "aria-haspopup": "verb" in row ? verbDefinition(row.verb).popup : undefined,
    "aria-current": "current" in row ? row.current : undefined, "aria-keyshortcuts": link ? "Shift+Enter" : undefined,
    "data-menu-row": index, "data-menu-kind": row.kind,
  };
  const body = <>
    <span className={styles.word} dir="auto">{row.word}</span>
    {blocked && <span className={styles.reason} id={description}>{row.reason}</span>}
  </>;
  return link && link.href ? <a {...props} href={link.href} data-workspace-rich-target="true">{body}</a>
    : <button type="button" {...props}>{body}</button>;
}

function StatusLine({ line }: { readonly line: NonNullable<MenuModel["line"]> }) {
  return <div className={styles.status} role="status">{useSyncExternalStore(line.subscribe, line.read, line.read)}</div>;
}

export type Turn = {
  readonly ask: Ask;
  readonly anchor: HTMLElement;
  readonly rect: DOMRectReadOnly;
  cancelContact(): void;
};

function TurnedFace({ turn, sheet, id, surface, faceRef }: {
  readonly turn: Turn; readonly sheet: boolean; readonly id: string; readonly surface: RowSurface;
  readonly faceRef: RefObject<HTMLDivElement | null>;
}) {
  const { ask } = turn;
  useLayoutEffect(() => {
    const panel = faceRef.current!;
    const keep = panel.querySelector<HTMLButtonElement>('[data-menu-kind="Keep"]')!;
    const copy = panel.firstElementChild as HTMLElement;
    const viewport = window.visualViewport;
    const place = (rect: DOMRectReadOnly) => {
      const top = (viewport?.offsetTop ?? 0) + 8 + readMobileCssLength("var(--viewport-safe-top)");
      const bottom = (viewport ? viewport.offsetTop + viewport.height : innerHeight) - 8
        - readMobileCssLength("var(--viewport-safe-bottom)");
      const panelTop = () => rect.top + panel.getBoundingClientRect().top - keep.getBoundingClientRect().top;
      const style = getComputedStyle(panel);
      const left = parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth);
      const right = parseFloat(style.paddingRight) + parseFloat(style.borderRightWidth);
      panel.style.setProperty("--keep-height", `${rect.height}px`);
      panel.style.left = `${rect.left - left}px`;
      panel.style.width = `${rect.width + left + right}px`;
      copy.style.maxHeight = "";
      for (const order of ["above", "split", "below"]) {
        panel.dataset.order = order;
        const y = panelTop();
        if (y >= top && y + panel.offsetHeight <= bottom) {
          panel.style.top = `${y}px`;
          return;
        }
      }
      const above = rect.top - top;
      const below = bottom - rect.bottom;
      panel.dataset.order = above > below ? "above" : "below";
      copy.style.maxHeight = `${Math.max(0, copy.offsetHeight + Math.max(above, below) - panel.offsetHeight + rect.height)}px`;
      panel.style.top = `${panelTop()}px`;
    };
    place(turn.rect);
    if (!sheet) return;
    const lifetime = new AbortController();
    const options = { signal: lifetime.signal };
    let frame = 0;
    const resize = () => {
      turn.cancelContact();
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        // A shorter viewport can leave the original row below its scrollport.
        turn.anchor.scrollIntoView({ block: "nearest", inline: "nearest" });
        place(turn.anchor.getBoundingClientRect());
      });
    };
    window.addEventListener("resize", resize, options);
    viewport?.addEventListener("resize", resize, options);
    viewport?.addEventListener("scroll", resize, options);
    return () => { lifetime.abort(); cancelAnimationFrame(frame); };
  }, [turn, sheet, faceRef]);
  return <div ref={faceRef} role={sheet ? "group" : "menu"} data-menu-face="Turned"
    aria-labelledby={`${id}-question`} aria-describedby={`${id}-consequence`}
    className={cx(styles.panel, styles.turned, sheet && styles.turnedSheet)}>
    <div className={styles.copy}>
      <p id={`${id}-question`} className={styles.question}>{ask.question}</p>
      <p id={`${id}-consequence`} className={styles.consequence}>{ask.consequence}</p>
    </div>
    <MenuRow row={{ kind: "Destroy", word: ask.act }} index={1} surface={surface} />
    <div className={styles.gap} />
    <MenuRow row={{ kind: "Keep", word: "keep" }} index={0} surface={surface}
      description={`${id}-question ${id}-consequence`} />
  </div>;
}

export default function Menu({ menu, sheet, turn, onActivate, faceRef }: {
  readonly menu: MenuModel;
  readonly sheet: boolean; readonly turn: Turn | null;
  readonly onActivate: (target: ActivationTarget) => void;
  readonly faceRef: RefObject<HTMLDivElement | null>;
}) {
  const id = useId();
  const room = useOverlayContainer();
  const typeahead = useRef({ word: "", until: 0, turned: false });
  const retiring = turn !== null;
  const shortcut = !sheet && menu.rows.some(beside) ? `${id}-beside` : undefined;
  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.defaultPrevented || isComposingKey(event.nativeEvent) || hasMenuChord(event)) return;
    const { key } = event;
    if (isActivationKey(key)) {
      event.stopPropagation();
      if (event.repeat) { event.preventDefault(); return; }
      const control = menuControl(event.target);
      const target = key === "Enter" ? menuTarget(control, event) : control instanceof HTMLAnchorElement ? menuTarget(control) : null;
      if (target && (target.fork || key === " ")) { event.preventDefault(); onActivate(target); }
      return;
    }
    const face = (event.target as Element).closest<HTMLElement>("[data-menu-face]") ?? event.currentTarget;
    const rows = [...face.querySelectorAll<HTMLElement>(liveRow)];
    if (face.dataset.order === "below") rows.reverse();
    const current = rows.findIndex(row => row === event.target);
    let index = nextRovingIndexForKey({ key, currentIndex: current,
      itemCount: rows.length, orientation: "vertical", wrap: true, pageSize: 5 });
    if (index === null && key.length === 1) {
      const char = key.toLocaleLowerCase();
      const last = typeahead.current;
      const prefix = last.turned === retiring && event.timeStamp < last.until && last.word !== char ? last.word : "";
      const word = prefix + char;
      const from = Math.max(0, current + Number(prefix.length === 0));
      index = nextRovingMatch(rows, from, word, row => row.getAttribute("aria-label"));
      if (index >= 0)
        typeahead.current = { word, until: event.timeStamp + 1000, turned: retiring };
    }
    if (index === null) return;
    event.preventDefault();
    event.stopPropagation();
    const row = rows[index];
    if (row) {
      row.scrollIntoView({ block: "nearest", inline: "nearest" });
      row.focus({ preventScroll: true });
    }
  }
  const surface: RowSurface = sheet ? { tabIndex: 0 } : { role: "menuitem", tabIndex: -1 };
  let previousSlot = menu.rows[0].slot;
  const rows = menu.rows.flatMap((row, index) => {
    const { slot } = row;
    const separate = previousSlot !== slot;
    previousSlot = slot;
    return [separate && <div key={`separator:${row.key}`} role="separator" className={styles.separator} />,
      <MenuRow key={row.key} row={row} index={index} surface={surface}
        description={row.kind === "Blocked" ? `${id}-reason-${index}` : undefined} />];
  });
  const turned = turn && <TurnedFace turn={turn} sheet={sheet} id={id} surface={surface} faceRef={faceRef} />;
  return <div onKeyDown={keyDown}
    onContextMenu={event => {
      if (!(menuControl(event.target) instanceof HTMLAnchorElement)) event.preventDefault();
    }}
    onClick={event => {
      const control = menuControl(event.target);
      if (!control) return;
      event.stopPropagation();
      const target = menuTarget(control, event);
      if (!target) return;
      event.preventDefault();
      if (!isPointerClick(event.nativeEvent)) onActivate(target);
    }}>
    <div ref={retiring ? undefined : faceRef} className={cx(sheet ? styles.sheet : styles.panel, retiring && styles.retiring)}
      role={sheet ? undefined : "menu"} aria-label={sheet ? undefined : menu.head.title} aria-describedby={shortcut}
      data-menu-face="Verbs" tabIndex={-1}
      inert={retiring} aria-hidden={retiring}>
      <div className={styles.face}>
        {shortcut && <p id={shortcut} className={styles.shortcut}>shift+enter or shift-click to open beside</p>}
        {menu.line && <StatusLine line={menu.line} />}{rows}
      </div>
    </div>
    {sheet && room ? createPortal(turned, room) : turned}
  </div>;
}
