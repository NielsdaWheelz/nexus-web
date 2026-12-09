"use client";

import { useId, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent as ReactMouseEvent } from "react";
import { Fact, Failed } from "@/components/feedback/Fact";
import { Ruling } from "@/components/feedback/Ruling";
import { sentence } from "@/components/feedback/stage";
import PickerSurface from "@/components/ui/PickerSurface";
import { Ramp, Rungs } from "@/components/ui/Ramp";
import { ControlContents } from "@/components/ui/control";
import { TRANSPORT_LINES, transportOf } from "@/lib/api/failure";
import type { ServerValue } from "@/lib/api/serverState";
import { find, move, settle, standing, type Cursor, type Move } from "@/lib/chat/rosterNav";
import { roster, select, unreadyReason, type ResolvedSelection, type RunnableRoad, type Selected, type Stop } from "@/lib/chat/selection";
import type { Catalog, Selection } from "@/lib/chat/wire";
import { revealCollectionItem } from "@/lib/ui/collection";
import * as Icon from "@/lib/ui/icons";
import { usePointerGesture } from "@/lib/ui/pointerGesture";
import collection from "@/components/ui/Collection.module.css";
import styles from "./GenerationPicker.module.css";

const moves = new Map<string, Move>([
  ["ArrowUp", "up"], ["ArrowDown", "down"], ["ArrowLeft", "left"], ["ArrowRight", "right"], ["Home", "home"], ["End", "end"],
]);
const isTouchClick = (event: MouseEvent) => event instanceof PointerEvent && event.pointerType === "touch";

export default function GenerationPicker({ catalogRead, choice, refused, recallPending, onChange, returnFocus }: {
  catalogRead: ServerValue<Catalog>;
  choice: ResolvedSelection;
  refused(value: Selection): boolean;
  recallPending: boolean;
  onChange(value: Selected): void;
  returnFocus(): void;
}) {
  const [open, setOpen] = useState<{ cursor: Cursor | null; touch: boolean } | null>(null);
  const [pressSize, setPressSize] = useState<{ width: number; height: number } | null>(null);
  usePointerGesture({ enabled: true, onComplete: () => setPressSize(null) });
  const trigger = useRef<HTMLButtonElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const skipReturn = useRef(false);
  const typed = useRef({ text: "", until: 0 });
  const id = useId();
  const descriptionId = `${id}-description`;
  const rowId = (key: string) => `${id}-${encodeURIComponent(key)}`;
  const cellId = (key: string, stop: string | null) => `${rowId(key)}:${stop === null ? "name" : encodeURIComponent(JSON.stringify(stop))}`;
  const catalog = catalogRead.status === "ready" ? catalogRead.data : null;
  const { value, road, stop, name, reason } = choice;
  const selection = value.kind === "Selected" ? value.selection : null;
  const visibleCatalog = open ? catalog : null;
  const makers = useMemo(() => visibleCatalog ? roster(visibleCatalog, refused) : [], [visibleCatalog, refused]);
  const cursor = open && settle(makers, selection, open.cursor);
  const roads = makers.flatMap(maker => maker.families.flatMap(family => family.roads));
  const current = roads.find(row => row.key === cursor?.road);
  const touch = open?.touch ?? false;
  // Reconcile before rendering. A removed cursor must not reappear in a later catalog.
  if (open && (open.cursor || !touch) && (open.cursor?.road !== cursor?.road || open.cursor?.stop !== cursor?.stop)) {
    setOpen({ ...open, cursor: touch && open.cursor?.road !== cursor?.road ? null : cursor });
  }

  const busy = (selection === null && recallPending) || catalogRead.status === "loading" || (catalogRead.status === "failed" && catalogRead.retrying);
  const description = reason ?? (catalogRead.status === "loading" ? "models are loading."
    : catalogRead.status === "failed" ? sentence(TRANSPORT_LINES[transportOf(catalogRead.error)].read("models")) : null);
  const readyRoad = road?.kind === "Runnable" && stop ? road : null;
  const mode = road && road.model.reasoning.some(item => item.mode !== road.mode)
    ? road.model.reasoning.find(item => item.mode === road.mode)?.mode_label : null;
  const metered = road?.route.billing.kind === "MeteredApi";

  const show = (touch: boolean) => {
    if (open) return;
    skipReturn.current = false;
    typed.current = { text: "", until: 0 };
    setOpen({ cursor: null, touch });
    if (catalogRead.status === "ready") void (catalogRead.error ? catalogRead.refetch() : catalogRead.revalidate());
    else if (catalogRead.status === "failed" && !catalogRead.retrying) void catalogRead.refetch();
  };
  const arm = (next: Cursor) => {
    if (open && (next.road !== open.cursor?.road || next.stop !== open.cursor?.stop)) setOpen({ ...open, cursor: next });
  };
  const commit = (row: RunnableRoad, target: Stop | null, byTouch = false) => {
    if (!target) return;
    onChange(select(row, target));
    if (touch) arm({ road: row.key, stop: target.key });
    else {
      skipReturn.current = true;
      setOpen(null);
      // A narrow keyboard-opened sheet must release the text field before focus can move.
      if (!byTouch) requestAnimationFrame(() => {
        if (trigger.current?.getAttribute("aria-expanded") === "false") returnFocus();
      });
    }
  };
  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!cursor || current?.kind !== "Runnable" || event.nativeEvent.isComposing
      || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey && event.key.length !== 1) return;
    const direction = moves.get(event.key);
    const activating = event.key === "Enter" || event.key === " ";
    if (!activating && !direction && !/^\p{L}$/u.test(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    if (activating) {
      if (!event.repeat) commit(current, current.ladder.find(stop => stop.key === cursor.stop) ?? null);
      return;
    }
    const now = performance.now();
    if (!direction) typed.current = { text: (typed.current.until > now ? typed.current.text : "") + event.key, until: now + 700 };
    const next = direction ? move(makers, selection, cursor, direction) : find(makers, selection, cursor, typed.current.text);
    arm(next);
    const row = document.getElementById(rowId(next.road));
    if (row && next.road !== cursor.road) {
      const port = event.currentTarget.closest<HTMLElement>('[data-collection-constrained="true"]') ?? event.currentTarget;
      const { top, bottom } = port.getBoundingClientRect();
      revealCollectionItem(event.currentTarget, row, { top: top + (row.parentElement?.firstElementChild?.clientHeight ?? 0), bottom });
    }
  };

  return <>
    <button ref={trigger} type="button" className={styles.trigger}
      style={pressSize ? { minInlineSize: pressSize.width, minBlockSize: pressSize.height } : undefined}
      aria-describedby={description ? descriptionId : undefined} aria-haspopup="dialog" aria-expanded={open !== null}
      aria-controls={open ? id : undefined} aria-busy={busy || undefined}
      onPointerDown={event => {
        if (event.button !== 0 || !event.isPrimary) return;
        // Recall can shorten the name between pointerdown and click.
        const { width, height } = event.currentTarget.getBoundingClientRect();
        setPressSize({ width, height });
      }}
      onClick={event => {
        event.stopPropagation();
        if (open) setOpen(null);
        else show(isTouchClick(event.nativeEvent));
      }}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        if (event.repeat && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault(); event.stopPropagation();
        } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault(); event.stopPropagation(); show(false);
        }
      }}>
      {reason !== null || catalogRead.status === "failed" ? <Icon.Warning size={16} aria-hidden="true" className={styles.warning} /> : null}
      <span className={styles.name}>{name ?? "model"}{mode ? ` · ${mode}` : ""}</span>
      {metered ? <span className={styles.tag}>metered</span> : null}
      <span className={styles.chevron}><ControlContents busy={busy} icon={<Icon.Choose size={12} aria-hidden="true" />} /></span>
    </button>
    {description ? <span id={descriptionId} className="sr-only">{description}</span> : null}
    {readyRoad && stop && (readyRoad.ladder.length === 1 ? <span className={styles.fixed}>{stop.effort_label}</span>
      : <span className={styles.inline} onClick={event => {
        if (isTouchClick(event.nativeEvent)) show(true);
      }}>
        <Ramp key={readyRoad.key} label="effort" layout="inline" stops={readyRoad.ladder.map(item => item.effort_label)}
          value={readyRoad.ladder.indexOf(stop)} onChange={index => onChange(select(readyRoad, readyRoad.ladder[index]))} />
      </span>)}
    <PickerSurface active={open !== null} onClose={() => setOpen(null)} anchor={() => trigger.current}
      skipReturnFocus={() => skipReturn.current} returnFocusOnOutside title="model and effort" panelId={id}
      placement="above" flip={false} heightLimit="available" className={styles.surface} slipContent={viewport}
      initialFocus={() => {
        const port = viewport.current;
        const row = cursor && document.getElementById(rowId(cursor.road));
        if (port && row) {
          const scroll = port.closest<HTMLElement>('[data-collection-constrained="true"]') ?? port;
          scroll.scrollTop += row.getBoundingClientRect().top - scroll.getBoundingClientRect().top
            - (scroll.clientHeight - row.offsetHeight) / 2;
        }
        return touch ? null : port;
      }}>
      <div ref={viewport} className={`${collection.contentViewport} ${styles.roster}`} data-collection-viewport=""
        role={touch ? "list" : "grid"} aria-label="model and effort" tabIndex={touch ? undefined : 0}
        aria-activedescendant={!touch && cursor ? cellId(cursor.road, cursor.stop) : undefined} onKeyDown={touch ? undefined : keys}>
        {makers.map(maker => <div key={maker.label} role={touch ? "presentation" : "rowgroup"} aria-label={touch ? undefined : maker.label}>
          <div className={styles.head} role="presentation">{maker.label}</div>
          {maker.families.flatMap(family => family.roads.map((row, index) => {
            const armed = cursor?.road === row.key;
            const selected = road?.key === row.key ? stop : null;
            const label = <span className={styles.whom}><span className={styles.name}>{family.label}</span><span className={styles.tag}>{row.tag}</span></span>;
            if (row.kind === "Unrunnable") return <div id={rowId(row.key)} key={row.key} className={styles.row}
              role={touch ? "listitem" : "row"} aria-disabled="true" aria-describedby={`${rowId(row.key)}-reason`} data-repeat={index > 0 || undefined}>
              <span role={touch ? undefined : "rowheader"}>{label}</span>
              <span id={`${rowId(row.key)}-reason`} className={styles.level}>{row.reason}</span>
            </div>;
            const home = standing(row, selection);
            const chosen = selected && row.ladder.indexOf(selected);
            const rest = selected ? null : home && row.ladder.indexOf(home);
            const preview = armed ? row.ladder.findIndex(item => item.key === cursor.stop) : -1;
            const labels = row.ladder.map(item => item.effort_label);
            const ask = home === null;
            const prompt = ask ? `${rowId(row.key)}-effort` : undefined;
            const level = row.ladder[preview]?.effort_label ?? selected?.effort_label;
            if (touch) return <div id={rowId(row.key)} key={row.key} role="listitem">
              <button type="button" className={`${styles.row} ${styles.touch}`} data-repeat={index > 0 || undefined}
                aria-label={[family.label, row.tag, selected?.effort_label].filter(Boolean).join(", ")}
                aria-current={selected ? true : undefined} aria-describedby={prompt}
                onClick={() => { if (home) commit(row, home); else arm({ road: row.key, stop: null }); }}>
                {label}
                <span className={styles.dial}>
                  {labels.length > 1 ? <Rungs stops={labels} chosen={chosen} preview={null} rest={rest} labelled={false} /> : null}
                  {ask ? <span id={prompt} className={styles.level}>choose effort</span> : null}
                </span>
              </button>
              {open?.cursor?.road === row.key ? <div className={styles.unfold}>
                {labels.length > 1 ? <Ramp label="effort" layout="ladder" stops={labels} value={chosen}
                  onChange={index => commit(row, row.ladder[index])} />
                  : <button type="button" onClick={() => commit(row, row.ladder[0])}>{labels[0]}</button>}
              </div> : null}
            </div>;
            const cell = (index: number) => {
              const item = row.ladder[index];
              return {
                id: cellId(row.key, item.key), role: "gridcell", "aria-label": item.effort_label, "aria-selected": index === chosen,
                onPointerMove: () => arm({ road: row.key, stop: item.key }),
                onClick: (event: ReactMouseEvent<HTMLElement>) => commit(row, item, isTouchClick(event.nativeEvent)),
              };
            };
            return <div id={rowId(row.key)} key={row.key} className={styles.row} role="row"
              data-repeat={index > 0 || undefined} data-active={armed || undefined} data-selected={selected !== null || undefined}>
              <span role="rowheader" id={cellId(row.key, null)} aria-describedby={prompt}
                onPointerMove={() => arm({ road: row.key, stop: home?.key ?? null })}
                onClick={event => commit(row, home, isTouchClick(event.nativeEvent))}>{label}</span>
              <span className={styles.dial} role="presentation">
                {labels.length > 1 ? <Rungs stops={labels} chosen={chosen}
                  preview={preview < 0 ? null : preview} rest={rest} labelled={false} cell={cell} />
                  : <span className={styles.level} {...cell(0)}>{labels[0]}</span>}
                {labels.length > 1 && level ? <span className={styles.level} aria-hidden="true">{level}</span> : null}
                {ask ? <span id={prompt} className={preview < 0 ? styles.level : "sr-only"}>choose effort</span> : null}
              </span>
            </div>;
          }))}
        </div>)}
      </div>
      {catalogRead.status === "loading" ? <Ruling /> : null}
      {catalogRead.status === "failed" ? <Failed error={catalogRead.error} noun="models" retry={{ run: catalogRead.refetch, busy: catalogRead.retrying }} /> : null}
      {catalog && !roads.length ? <p className={styles.empty}>no chat models available.</p> : null}
      {catalogRead.status === "ready" && catalogRead.data.routes.map(route => route.readiness.kind === "Ready" ? null : <div key={route.label} className={styles.footer}><Fact
        line={{ fact: `${route.label}: ${unreadyReason(route.readiness)}` }}
        verbs={[{ label: "retry", commandKey: "read model catalog", run: catalogRead.refetch, busy: catalogRead.refreshing }]} /></div>)}
      {!touch && cursor ? <div className={styles.legend} aria-hidden="true">
        <span><kbd>↑↓</kbd> model</span><span><kbd>←→</kbd> effort</span><span><kbd>↵</kbd> choose</span><span><kbd>a–z</kbd> find</span>
      </div> : null}
    </PickerSurface>
  </>;
}
