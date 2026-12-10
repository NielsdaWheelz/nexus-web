"use client";

import { useId, useLayoutEffect, useRef, useSyncExternalStore, type ButtonHTMLAttributes, type CSSProperties, type KeyboardEvent, type RefObject } from "react";
import { createPortal } from "react-dom";
import Artwork from "@/components/ui/Artwork";
import { readMobileCssLength } from "@/lib/mobileShell/viewport";
import { verbDefinition, type Ask } from "@/lib/menus/catalog";
import type { Target } from "@/lib/menus/machine";
import type { MenuHead } from "@/lib/menus/subject";
import type { Menu as MenuModel, Row } from "@/lib/menus/verbs";
import { cx } from "@/lib/ui/cx";
import { isPointerClick } from "@/lib/ui/dragGesture";
import { hasMenuChord, isActivationKey, isComposingKey, nextRovingIndexForKey, nextRovingMatch } from "@/lib/ui/rovingIndex";
import styles from "./Menu.module.css";

const targetSelector = "button[data-menu-kind][data-menu-row]:not([inert] *)";

export function menuTarget(node: EventTarget | null): Target | null {
  const button = node instanceof Element && node.closest<HTMLButtonElement>(targetSelector);
  return button ? { kind: button.dataset.menuKind as Target["kind"], row: Number(button.dataset.menuRow) } : null;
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

function LiveLine({ row, id }: { readonly row: Extract<Row, { kind: "Line" }>; readonly id: string }) {
  const line = useSyncExternalStore(row.subscribe, row.read, row.read);
  return <p id={id} className={styles.live}>{line}</p>;
}

type RowSurface = Pick<ButtonHTMLAttributes<HTMLButtonElement>, "role" | "tabIndex">;
type ButtonRow = Exclude<Row, { kind: "Line" }> | { readonly kind: "Keep" | "Destroy"; readonly word: string };

function MenuRow({ row, index, description, lit, surface }: {
  readonly row: ButtonRow; readonly index: number; readonly description?: string;
  readonly lit: number | null; readonly surface: RowSurface;
}) {
  const blocked = row.kind === "Blocked";
  return <button type="button" {...surface}
    className={styles.row} aria-label={row.word} aria-disabled={blocked}
    aria-describedby={description}
    data-menu-row={index} data-menu-kind={row.kind} data-lit={lit === index}>
    <span className={styles.word} dir="auto">{row.word}</span>
    {blocked && <span className={styles.reason} id={description}>{row.reason}</span>}
  </button>;
}

type Turn = { readonly ask: Ask; readonly rect: DOMRectReadOnly };

function TurnedFace({ turn, sheet, lit, id, surface }: {
  readonly turn: Turn; readonly sheet: boolean; readonly lit: number | null; readonly id: string; readonly surface: RowSurface;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { ask, rect } = turn;
  useLayoutEffect(() => {
    const panel = ref.current!;
    const keep = panel.querySelector<HTMLButtonElement>('[data-menu-kind="Keep"]')!;
    const copy = panel.firstElementChild as HTMLElement;
    const viewport = window.visualViewport;
    const top = (viewport?.offsetTop ?? 0) + 8 + readMobileCssLength("var(--viewport-safe-top)");
    const bottom = (viewport ? viewport.offsetTop + viewport.height : innerHeight) - 8
      - readMobileCssLength("var(--viewport-safe-bottom)");
    const panelTop = () => rect.top + panel.getBoundingClientRect().top - keep.getBoundingClientRect().top;
    const style = getComputedStyle(panel);
    const left = parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth);
    const right = parseFloat(style.paddingRight) + parseFloat(style.borderRightWidth);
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
  }, [rect]);
  return <div ref={ref} role={sheet ? "group" : "menu"} data-menu-face="Turned"
    aria-labelledby={`${id}-question`} aria-describedby={`${id}-consequence`}
    className={cx(styles.panel, styles.turned, sheet && styles.turnedSheet)}
    style={{ "--keep-height": `${rect.height}px` } as CSSProperties}>
    <div className={styles.copy}>
      <p id={`${id}-question`} className={styles.question}>{ask.question}</p>
      <p id={`${id}-consequence`} className={styles.consequence}>{ask.consequence}</p>
    </div>
    <MenuRow row={{ kind: "Destroy", word: ask.act }} index={1} lit={lit} surface={surface} />
    <div className={styles.gap} />
    <MenuRow row={{ kind: "Keep", word: "keep" }} index={0} lit={lit} surface={surface}
      description={`${id}-question ${id}-consequence`} />
  </div>;
}

export default function Menu({ menu, state, sheet, turn, onLight, onActivate, rootRef }: {
  readonly menu: MenuModel; readonly state: { readonly lit: number | null };
  readonly sheet: boolean; readonly turn: Turn | null; readonly rootRef: RefObject<HTMLDivElement | null>;
  readonly onLight: (row: number | null) => void; readonly onActivate: (target: Target, repeat: boolean) => void;
}) {
  const id = useId();
  const typeahead = useRef({ word: "", until: 0, turned: false });
  const retiring = turn !== null;
  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.defaultPrevented || isComposingKey(event.nativeEvent) || hasMenuChord(event)) return;
    const { key } = event;
    if (isActivationKey(key)) {
      event.stopPropagation();
      if (event.repeat) event.preventDefault();
      return;
    }
    const face = (event.target as Element).closest<HTMLElement>("[data-menu-face]") ?? event.currentTarget;
    const rows = [...face.querySelectorAll<HTMLButtonElement>(targetSelector)];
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
      onLight(Number(row.dataset.menuRow));
    }
  }
  const surface: RowSurface = sheet ? { tabIndex: 0 } : { role: "menuitem", tabIndex: -1 };
  const lineIds: string[] = [];
  const lit = retiring ? null : state.lit;
  let previousSlot = "";
  const rows = menu.rows.flatMap((row, index) => {
    if (row.kind === "Line") {
      const lineId = `${id}-line-${index}`;
      lineIds.push(lineId);
      return <LiveLine key={row.key} row={row} id={lineId} />;
    }
    const slot = verbDefinition(row.verb).slot;
    const separate = previousSlot !== "" && previousSlot !== slot;
    previousSlot = slot;
    return [separate && <div key={`separator:${row.key}`} role="separator" className={styles.separator} />,
      <MenuRow key={row.key} row={row} index={index} lit={lit} surface={surface}
        description={row.kind === "Blocked" ? `${id}-reason-${index}` : undefined} />];
  });
  const turned = turn && <TurnedFace turn={turn} sheet={sheet} lit={state.lit} id={id} surface={surface} />;
  const room = turn && sheet && rootRef.current?.closest("[data-modal-backdrop]");
  return <div ref={rootRef} tabIndex={-1} className={styles.root}
    onKeyDown={keyDown}
    onContextMenu={event => event.preventDefault()}
    onFocus={event => { const target = menuTarget(event.target); if (target) onLight(target.row); }}
    onClick={event => {
      const target = menuTarget(event.target);
      if (!target) return;
      event.preventDefault();
      event.stopPropagation();
      if (!isPointerClick(event.nativeEvent)) onActivate(target, false);
    }}>
    <div className={cx(sheet ? styles.sheet : styles.panel, retiring && styles.retiring)}
      role={sheet ? undefined : "menu"} aria-label={sheet ? undefined : menu.head.title}
      aria-describedby={lineIds.join(" ") || undefined} data-menu-face="Verbs" tabIndex={-1}
      inert={retiring} aria-hidden={retiring}>
      <div className={styles.face}>{rows}</div>
    </div>
    {room ? createPortal(turned, room) : turned}
  </div>;
}
