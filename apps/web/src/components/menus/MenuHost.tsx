"use client";

import { createContext, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal, flushSync } from "react-dom";
import MobileSheet from "@/components/ui/MobileSheet";
import { busyActionIds, useActionRuntime } from "@/lib/actions/ResourceActionsProvider";
import { admissionReason } from "@/lib/actions/command";
import { isStaleBuild } from "@/lib/api/client";
import { lecternControl, lecternMembershipIntent } from "@/lib/lectern/lectern";
import { externalMediaId } from "@/lib/menus/external";
import { CLOSED, step, type HostEvent, type HostState } from "@/lib/menus/machine";
import { runChoice } from "@/lib/menus/perform";
import type { Run } from "@/lib/menus/perform/command";
import { feedRef, type MenuOrigin, type Subject, type Thing } from "@/lib/menus/subject";
import { verbs, type Device, type Menu as MenuData, type Row } from "@/lib/menus/verbs";
import { useMobileChromeHold } from "@/lib/mobileShell/chrome";
import { remoteAdmission } from "@/lib/native/admission";
import { playbackPhaseFor, queueBlock } from "@/lib/player/playerRuntime";
import { getBrowserViewportKind } from "@/lib/renderEnvironment/provider";
import { suppressPointerReleaseClick } from "@/lib/ui/dragGesture";
import { getModalForTarget, interactionOwnedElsewhere, OverlayContext, useOverlay, useOverlayContainer } from "@/lib/ui/overlay";
import { useAnchoredPosition, type Side } from "@/lib/ui/useAnchoredPosition";
import { usePress } from "@/lib/ui/usePress";
import Menu, { liveRow, MenuSheetHeader, menuControl, menuTarget } from "./Menu";

type OpeningInput<Event> = Event extends HostEvent ? Omit<Event, "id"> : never;
export type Start = OpeningInput<Extract<HostEvent, { kind: "Open" }>>;
export type Source = Readonly<{
  opener: HTMLElement;
  returnFocus: MenuOrigin["returnFocus"];
  build: () => Subject | MenuData | null;
  retain: () => (() => void) | undefined;
  run: Run;
  rect: DOMRect;
  position: "Point" | "Control" | "Thing";
}>;
type Presentation = { menu: MenuData; refresh: () => void; release: (() => void) | undefined; invocation: Source; sheet: boolean };
type Frame = Presentation & {
  id: number;
  turn: { row: number; ask: Extract<Row, { kind: "Turn" }>["ask"]; rect: DOMRect } | null;
};
type Router = {
  begin(source: Source, event: Start): void;
  contact(event: MouseEvent): PointerEvent | null;
  tap: ReturnType<typeof usePress>["tap"];
  hold: ReturnType<typeof usePress>["hold"];
};
export const MenuContext = createContext<Router | null>(null);

const playbackVerb = { Idle: "Play", Playing: "Pause", Buffering: "Pause", Ended: "Replay", Paused: "Resume" } as const;

export function deviceFor({ ctx, busy }: ReturnType<typeof useActionRuntime>, thing: Thing, activity = busy.keys()): Device {
  const id = thing.kind === "Media" ? thing.summary.media_id : thing.kind === "External" ? externalMediaId(thing) ?? "" : "";
  const ref = thing.kind === "Feed" || thing.kind === "FeedRead" ? feedRef(thing.feed)
    : thing.kind === "Library" ? `library:${thing.library.id}`
    : thing.kind === "Message" || thing.kind === "Capture" ? thing.ref
    : thing.kind === "Authored" ? thing.record.ref
    : thing.kind === "External" && id === "" ? `external:${thing.media.target}` : `media:${id}`;
  const keys = busyActionIds(activity, ref);
  const { state, queue } = ctx.player;
  const { read, revision, collectionPending, itemsById, receipts } = ctx.lectern;
  const lectern = lecternControl({ read, revision, pending: ctx.lectern.pending.get(id), collectionPending,
    intent: lecternMembershipIntent(read, receipts.get(id), itemsById.has(id)),
    blocked: null, busy: keys.has("LecternMembership"), online: ctx.online, admission: remoteAdmission() });
  const refresh = ctx.admissions.pending("SourceRefresh", id);
  return {
    online: ctx.online, admissionReason: ctx.online ? undefined : admissionReason(), busy: keys, undo: ctx.consumptionUndoItems,
    playback: playbackVerb[playbackPhaseFor(ctx.player, id)],
    queue: queue.header, queueReason: queueBlock(queue, state, "Queue")?.reason,
    lectern,
    pins: ctx.pins, refresh, staleRefresh: !!refresh && isStaleBuild(refresh.error), canReload: ctx.remedy === "Reload",
  };
}

const point = (event: MouseEvent) => ({ x: event.clientX, y: event.clientY });
const roomOf = (root: HTMLElement | null, sheet: boolean) => sheet ? root?.closest("[data-modal-backdrop]") : root;
const verbsFace = '[data-menu-face="Verbs"]';

function leaveCopy(box: HTMLElement, row: number | null) {
  const rect = box.getBoundingClientRect();
  // justify-type-assertion: cloning an HTML element preserves its element type.
  const clone = box.cloneNode(true) as HTMLElement;
  clone.inert = true;
  clone.setAttribute("aria-hidden", "true");
  clone.removeAttribute("role");
  Object.assign(clone.style, { position: "fixed", left: `${rect.left}px`, top: `${rect.top}px`,
    width: `${rect.width}px`, height: `${rect.height}px`, bottom: "auto", transform: "none",
    animation: "none", zIndex: "var(--z-popover)", pointerEvents: "none" });
  document.body.append(clone);
  clone.scrollTop = box.scrollTop;
  const content = clone.querySelector<HTMLElement>("[data-sheet-content]");
  if (content) content.scrollTop = box.querySelector<HTMLElement>("[data-sheet-content]")!.scrollTop;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const highlighted = row ?? box.querySelector<HTMLElement>("[data-menu-row]:focus")?.dataset.menuRow;
  const button = clone.querySelector<HTMLElement>(`[data-menu-row="${highlighted}"]`);
  button?.setAttribute("data-lit", "true");
  if (button && row !== null) {
    const lit = getComputedStyle(button).backgroundColor;
    button.animate([
      { backgroundColor: "transparent", offset: 0 }, { backgroundColor: "transparent", offset: 0.416 },
      { backgroundColor: lit, offset: 0.417 }, { backgroundColor: lit, offset: 1 },
    ], { duration: 120 });
  }
  const exit = clone.animate([{ opacity: 1 }, { opacity: 0 }], { duration: reduced ? 0 : 150, delay: row === null ? 0 : 120, fill: "both" });
  void exit.finished.then(() => clone.remove(), () => clone.remove());
  return { clone, rect };
}

function menuFace(root: HTMLElement | null, sheet: boolean) {
  return roomOf(root, sheet)?.querySelector<HTMLElement>('[data-menu-face="Turned"]')
    ?? (sheet ? root?.closest<HTMLElement>("[data-modal-panel][id]")
      : root?.querySelector<HTMLElement>(verbsFace));
}

export function MenuHost({ children }: { readonly children: ReactNode }) {
  const runtime = useActionRuntime();
  const latest = useRef(runtime);
  latest.current = runtime;
  const press = usePress({ active: true, admits: element => !interactionOwnedElsewhere(element ?? null), resetOn: null });
  const [frame, setFrame] = useState<Frame | null>(null);
  const root = useRef<HTMLDivElement | null>(null);
  const inner = useRef<{
    sequence: number; interaction: HostState; lastDown: PointerEvent | null; frame: Frame | null; remnant: HTMLElement | null;
  }>({ sequence: 0, interaction: CLOSED, lastDown: null, frame: null, remnant: null }).current;
  const paint = (view: Frame | null) => {
    inner.frame = view;
    flushSync(() => setFrame(view));
  };
  const focusRest = (sheet: boolean) => {
    roomOf(root.current, sheet)?.querySelector<HTMLElement>(`${verbsFace}:not([inert]), [data-menu-kind="Keep"]`)
      ?.focus({ preventScroll: true });
  };
  const dispatch = (event: HostEvent, opening?: Presentation) => {
    const before = inner.frame;
    const { state, effects } = step(inner.interaction, event);
    inner.interaction = state;
    for (const effect of effects) {
      if (effect.kind === "SuppressClick") {
        suppressPointerReleaseClick(effect.pointer, effect.button);
        continue;
      }
      if (effect.kind === "FocusRest") {
        focusRest(before!.sheet);
        continue;
      }
      const { invocation, menu, refresh, sheet, release } = before!;
      const { opener } = invocation;
      if (invocation.position === "Control") opener.setAttribute("aria-expanded", "false");
      const box = !sheet || effect.selected ? menuFace(root.current, sheet) : null;
      const exit = box && leaveCopy(box, effect.selected?.blink ?? null);
      inner.remnant = exit?.clone ?? null;
      paint(null);
      release?.();
      if (!effect.selected) continue;
      const row = menu.rows[effect.selected.perform];
      if (row?.kind !== "Act" && row?.kind !== "Turn") continue;
      const origin: MenuOrigin = { opener, returnFocus: invocation.returnFocus,
        paneId: opener.closest<HTMLElement>("[data-pane-id]")?.dataset.paneId ?? null,
        menuRect: exit?.rect ?? null, word: row.word };
      void runChoice(row, origin, latest.current.ctx, invocation.run, refresh, effect.selected.fork);
    }

    if (state.kind !== "Open") return;
    const turned = state.face.kind === "Turned";
    if (before && (before.turn !== null) === turned) return;
    const presentation = opening ?? before!;
    let turn: Frame["turn"] = null;
    if (turned) {
      const at = state.face.row;
      const row = presentation.menu.rows[at];
      const rect = root.current?.querySelector(`[data-menu-row="${at}"]`)?.getBoundingClientRect();
      if (row?.kind !== "Turn" || !rect) { dispatch({ kind: "Cancel", id: state.id }); return; }
      turn = { row: at, ask: row.ask, rect };
    }
    const view = { ...presentation, id: state.id, turn };
    paint(view);
    if (event.kind === "Open" && event.by === "Key") root.current?.querySelector<HTMLElement>(liveRow)?.focus({ preventScroll: true });
    else {
      const current = opening && root.current?.querySelector<HTMLElement>(`[aria-current="location"]${liveRow}`);
      current?.scrollIntoView({ block: "nearest", inline: "nearest" });
      if (current && !view.sheet) current.focus({ preventScroll: true });
      else focusRest(view.sheet);
    }
    if (opening) requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(opening.refresh, 0)));
  };
  const send = useRef(dispatch);
  send.current = dispatch;
  const reflowTurn = useRef(() => {});
  reflowTurn.current = () => {
    const view = inner.frame;
    if (!view?.turn) return;
    const row = root.current?.querySelector(`${verbsFace} [data-menu-row="${view.turn.row}"]`);
    if (!row) return;
    // A shorter viewport can leave the chosen row below its original scrollport.
    row.scrollIntoView({ block: "nearest", inline: "nearest" });
    paint({ ...view, turn: { ...view.turn, rect: row.getBoundingClientRect() } });
  };
  const [router] = useState<Router>(() => ({
    ...press,
    begin(source, incoming) {
      if (interactionOwnedElsewhere(source.opener)) return;
      const current = inner.frame;
      const toggle = source.position === "Control" && current?.invocation.opener === source.opener;
      if (current) send.current({ kind: "Cancel", id: current.id });
      if (toggle) return;
      const built = source.build();
      if (!built) return;
      const [menu, refresh] = "thing" in built
        ? [verbs(built, deviceFor(latest.current, built.thing)), built.revalidate] as const
        : [built, () => {}] as const;
      if (!menu) return;
      inner.remnant?.remove();
      inner.remnant = null;
      const id = ++inner.sequence;
      const presentation = { invocation: source, menu, refresh,
        release: source.retain(), sheet: getBrowserViewportKind() === "mobile" };
      if (source.position === "Control") source.opener.setAttribute("aria-expanded", "true");
      send.current({ ...incoming, id }, presentation);
    },
    contact(event) {
      if (event instanceof PointerEvent && event.pointerType === "touch") return event;
      const last = inner.lastDown;
      if (last && Math.abs(event.timeStamp - last.timeStamp) <= 1000
          && Math.hypot(event.clientX - last.clientX, event.clientY - last.clientY) <= 8) return last;
      return event instanceof PointerEvent && event.pointerId >= 0 ? event : null;
    },
  }));
  useLayoutEffect(() => {
    const lifetime = new AbortController();
    const options = { capture: true, signal: lifetime.signal };
    let resizeFrame = 0;
    const cancel = () => { if (inner.frame) send.current({ kind: "Cancel", id: inner.frame.id }); };
    const forward = (kind: "PointerDown" | "PointerMove" | "PointerUp", event: PointerEvent) => {
      if (!event.isPrimary) return;
      if (kind === "PointerDown") inner.lastDown = event;
      const frame = inner.frame;
      if (!frame) return;
      const control = menuControl(document.elementFromPoint(event.clientX, event.clientY));
      const touch = event.pointerType === "touch";
      const { id } = frame;
      send.current({ id, kind, pointer: event.pointerId, point: point(event), now: event.timeStamp,
        target: menuTarget(control, kind === "PointerUp" ? event : undefined), button: event.button, touch });
      if (kind === "PointerMove" && !touch) {
        const hover = control ?? root.current?.querySelector<HTMLElement>(`${verbsFace}:not([inert])`);
        hover?.focus({ preventScroll: true });
      }
      if (kind === "PointerDown" && touch) control?.focus({ preventScroll: true });
    };
    window.addEventListener("pointerdown", event => forward("PointerDown", event), options);
    window.addEventListener("pointermove", event => forward("PointerMove", event), options);
    window.addEventListener("pointerup", event => forward("PointerUp", event), options);
    window.addEventListener("pointercancel", event => {
      if (inner.frame) send.current({ kind: "CancelPointer", id: inner.frame.id, pointer: event.pointerId });
    }, options);
    window.addEventListener("blur", cancel, { signal: lifetime.signal });
    const resize = () => {
      if (!inner.frame?.sheet || !inner.frame.turn) return;
      const state = inner.interaction;
      if (state.kind === "Open" && state.contact) {
        send.current({ kind: "CancelPointer", id: state.id, pointer: state.contact.pointer });
      }
      cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(() => reflowTurn.current());
    };
    window.addEventListener("resize", resize, options);
    window.visualViewport?.addEventListener("resize", resize, options);
    window.visualViewport?.addEventListener("scroll", resize, options);
    return () => {
      lifetime.abort();
      cancelAnimationFrame(resizeFrame);
      inner.frame?.release?.();
      inner.remnant?.remove();
    };
  }, [inner]);
  useMobileChromeHold(frame?.sheet === true);
  let presentation: ReactNode = null;
  if (frame) {
    const id = frame.id;
    const close = () => dispatch({ kind: "Cancel", id });
    const menu = <Menu menu={frame.menu} sheet={frame.sheet} turn={frame.turn} rootRef={root}
      onActivate={target => dispatch({ kind: "Activate", id, target, now: performance.now() })} />;
    presentation = frame.sheet
      ? <MobileSheet active stationaryEntrance heightLimit="available" ariaLabel={frame.menu.head.title} panelId={`menu-sheet-${id}`}
          renderHeader={() => <MenuSheetHeader head={frame.menu.head} />} onDismiss={close} returnFocusTo={frame.invocation.returnFocus}>
          {menu}
        </MobileSheet>
      : <OverlayContext.Provider value={getModalForTarget(frame.invocation.opener)}>
          <Popover key={id} invocation={frame.invocation} root={root} close={close}>{menu}</Popover>
        </OverlayContext.Provider>;
  }
  return <MenuContext.Provider value={router}>{children}{presentation}</MenuContext.Provider>;
}

function Popover({ invocation, root, close, children }: {
  invocation: Source; root: { readonly current: HTMLElement | null }; close(): void; children: ReactNode;
}) {
  const container = useOverlayContainer();
  const { ref, style, side } = useAnchoredPosition<HTMLDivElement>(invocation.rect,
    { enabled: true, track: false, flip: true, ...placement[invocation.position] });
  const appearance = { ...style, zIndex: "var(--z-popover)", "--menu-origin": originForSide[side] };
  useOverlay(true, { kind: "transient", dismissOnNavigation: true, onDismiss: close,
    inside: () => [root.current, invocation.position === "Control" ? invocation.opener : null], tabContinuation: () => root.current,
    returnFocus: true, returnFocusTo: invocation.returnFocus });
  useLayoutEffect(() => {
    const lifetime = new AbortController();
    window.addEventListener("resize", close, { signal: lifetime.signal });
    window.visualViewport?.addEventListener("resize", close, { signal: lifetime.signal });
    window.addEventListener("scroll", event => {
      if (event.target instanceof Node && root.current?.contains(event.target)) return;
      close();
    }, { capture: true, passive: true, signal: lifetime.signal });
    return () => lifetime.abort();
  }, [close, root]);
  return container && createPortal(<div ref={ref} style={appearance}>{children}</div>, container);
}

const placement = {
  Point: { placement: "right", gap: -6, align: "start" },
  Control: { placement: "below", align: "end", keepAnchorVisible: true },
  Thing: { placement: "below", align: "start", keepAnchorVisible: true },
} as const;
const originForSide: Record<Side, string> = {
  above: "right bottom", below: "left top", left: "right top", right: "left top", edge: "left top",
};
