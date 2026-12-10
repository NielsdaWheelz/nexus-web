"use client";

import { Fragment, useId, useLayoutEffect, useRef, useSyncExternalStore, type ButtonHTMLAttributes, type CSSProperties, type KeyboardEvent, type RefObject } from "react";
import { createPortal } from "react-dom";
import Artwork from "@/components/ui/Artwork";
import { readMobileCssLength } from "@/lib/mobileShell/viewport";
import { verbDefinition, type Ask } from "@/lib/menus/catalog";
import type { HostState, Target } from "@/lib/menus/machine";
import type { MenuHead } from "@/lib/menus/subject";
import type { Menu as MenuModel, Row } from "@/lib/menus/verbs";
import { cx } from "@/lib/ui/cx";
import { isPointerClick } from "@/lib/ui/dragGesture";
import { nextRovingIndexForKey } from "@/lib/ui/rovingIndex";
import styles from "./Menu.module.css";

const targetSelector = "button[data-menu-kind][data-menu-row]:not([inert] *)";

export function menuTarget(node: EventTarget | null): Target | null {
  const button = node instanceof Element ? node.closest<HTMLButtonElement>(targetSelector) : null;
  if (!button) return null;
  return { kind: button.dataset.menuKind as Target["kind"], row: Number(button.dataset.menuRow) };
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

function MenuRow({ target, word, reason, description, lit, surface }: {
  readonly target: Target; readonly word: string; readonly reason?: string; readonly description?: string;
  readonly lit: number | null; readonly surface: RowSurface;
}) {
  const reasonId = useId();
  return <button type="button" {...surface}
    className={styles.row} aria-label={word} aria-disabled={target.kind === "Blocked"}
    aria-describedby={reason !== undefined ? reasonId : description}
    data-menu-row={target.row} data-menu-kind={target.kind} data-lit={lit === target.row}>
    <span className={styles.word} dir="auto">{word}</span>
    {reason !== undefined && <span className={styles.reason} id={reasonId}>{reason}</span>}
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
    const frame = panel.getBoundingClientRect();
    const initial = keep.getBoundingClientRect();
    panel.style.left = `${frame.left + rect.left - initial.left}px`;
    panel.style.width = `${frame.width + rect.width - initial.width}px`;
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
    style={{ left: `calc(${rect.left}px - var(--menu-inset) - var(--stroke-hairline))`,
      width: `calc(${rect.width}px + 2 * (var(--menu-inset) + var(--stroke-hairline)))`,
      "--keep-height": `${rect.height}px` } as CSSProperties}>
    <div className={styles.copy}>
      <p id={`${id}-question`} className={styles.question}>{ask.question}</p>
      <p id={`${id}-consequence`} className={styles.consequence}>{ask.consequence}</p>
    </div>
    <MenuRow target={{ kind: "Destroy", row: 1 }} word={ask.act} lit={lit} surface={surface} />
    <div className={styles.gap} />
    <MenuRow target={{ kind: "Keep", row: 0 }} word="keep" lit={lit} surface={surface}
      description={`${id}-question ${id}-consequence`} />
  </div>;
}

export default function Menu({ menu, state, sheet, turn, onLight, onActivate, rootRef }: {
  readonly menu: MenuModel; readonly state: Pick<Extract<HostState, { kind: "Open" }>, "face" | "lit">;
  readonly sheet: boolean; readonly turn: Turn | null; readonly rootRef: RefObject<HTMLDivElement | null>;
  readonly onLight: (row: number | null) => void; readonly onActivate: (target: Target, repeat: boolean) => void;
}) {
  const id = useId();
  const typeahead = useRef({ word: "", until: 0, face: "" });
  const retiring = state.face.kind === "Turned";
  const lineIds = menu.rows.flatMap((row, j) => row.kind === "Line" ? [`${id}-line-${j}`] : []).join(" ");
  let previousSlot = "";
  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.nativeEvent.isComposing || event.keyCode === 229
      || event.altKey || event.ctrlKey || event.metaKey) return;
    const { key } = event;
    if (key === "Enter" || key === " ") {
      event.stopPropagation();
      if (event.repeat) event.preventDefault();
      return;
    }
    const face = (event.target as Element).closest("[data-menu-face]") ?? event.currentTarget;
    const rows = [...face.querySelectorAll<HTMLButtonElement>(targetSelector)].sort((a, b) => a.offsetTop - b.offsetTop);
    const current = rows.findIndex(row => row === event.target);
    let index = nextRovingIndexForKey({ key, currentIndex: current === -1 && key === "ArrowUp" ? 0 : current,
      itemCount: rows.length, orientation: "vertical", wrap: true, pageSize: 5 });
    if (index === null && key.length === 1) {
      const char = key.toLocaleLowerCase();
      const last = typeahead.current;
      const prefix = last.face === state.face.kind && event.timeStamp < last.until && last.word !== char ? last.word : "";
      const word = prefix + char;
      const from = Math.max(0, current + Number(prefix.length === 0));
      const matches = (row: HTMLButtonElement) => row.getAttribute("aria-label")?.toLocaleLowerCase().startsWith(word);
      index = [...rows.slice(from), ...rows.slice(0, from)].findIndex(matches);
      if (index >= 0) {
        index = (index + from) % rows.length;
        typeahead.current = { word, until: event.timeStamp + 1000, face: state.face.kind };
      }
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
  const turned = turn && <TurnedFace turn={turn} sheet={sheet} lit={state.lit} id={id} surface={surface} />;
  const room = sheet && turn ? rootRef.current?.closest("[data-modal-backdrop]") : null;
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
      aria-describedby={lineIds || undefined} data-menu-face="Verbs" tabIndex={-1}
      inert={retiring} aria-hidden={retiring}>
      <div className={styles.face}>{menu.rows.map((row, index) => {
        if (row.kind === "Line") return <LiveLine key={row.key} row={row} id={`${id}-line-${index}`} />;
        const slot = verbDefinition(row.verb).slot;
        const separate = previousSlot !== "" && previousSlot !== slot;
        previousSlot = slot;
        return <Fragment key={row.key}>
          {separate && <div role="separator" className={styles.separator} />}
          <MenuRow target={{ kind: row.kind, row: index }} word={row.word}
            reason={row.kind === "Blocked" ? row.reason : undefined} lit={retiring ? null : state.lit} surface={surface} />
        </Fragment>;
      })}</div>
    </div>
    {room && turned ? createPortal(turned, room) : turned}
  </div>;
}
