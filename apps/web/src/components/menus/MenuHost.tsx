"use client";

import { createContext, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal, flushSync } from "react-dom";
import MobileSheet from "@/components/ui/MobileSheet";
import { busyActionIds, useActionRuntime } from "@/lib/actions/ResourceActionsProvider";
import { admissionReason } from "@/lib/actions/catalog";
import { isStaleBuild } from "@/lib/api/client";
import { lecternControl, lecternMembershipIntent } from "@/lib/lectern/lectern";
import { verbDefinition } from "@/lib/menus/catalog";
import { externalMediaId } from "@/lib/menus/external";
import { CLOSED, step, type HostEvent, type HostState } from "@/lib/menus/machine";
import { performResource } from "@/lib/menus/perform/command";
import { performExternal } from "@/lib/menus/perform/external";
import { performMedia } from "@/lib/menus/perform/media";
import { performFeed } from "@/lib/menus/perform/feed";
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
import Menu, { MenuSheetHeader, menuTarget } from "./Menu";

type Run = ReturnType<typeof useActionRuntime>["run"];
type OpeningInput<Event> = Event extends HostEvent ? Omit<Event, "id" | "first"> : never;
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
type Open = Extract<HostState, { kind: "Open" }>;
type Presentation = { menu: MenuData; refresh: () => void; release: (() => void) | undefined; invocation: Source; sheet: boolean };
type Frame = Presentation & {
  state: Pick<Open, "id" | "face" | "lit">;
  turn: { ask: Extract<Row, { kind: "Turn" }>["ask"]; rect: DOMRect } | null;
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
const liveRow = '[data-menu-kind]:not([inert] *)';

export function runChoice(row: Extract<Row, { kind: "Act" | "Turn" }>, origin: MenuOrigin,
  ctx: ReturnType<typeof useActionRuntime>["ctx"], submit: Run, refresh: () => void) {
  const { choice } = row;
  const kind = verbDefinition(row.verb).class;
  const writes = kind !== "Chooser" && kind !== "Navigate";
  const run: Run = command => submit(writes ? { ...command, execute: async acknowledged => {
    try { return await command.execute(acknowledged); } finally { refresh(); }
  } } : command);
  switch (choice.kind) {
    case "Media": return performMedia(choice, ctx, run, origin);
    case "External": return performExternal(choice, ctx, run, origin);
    case "Feed": return performFeed(choice, ctx, run, origin);
    case "Resource": return performResource(choice, ctx, run, origin);
    case "Go": ctx.workspace().activateWorkspaceTarget({ ...choice.target, disposition: { kind: choice.disposition } }); break;
    case "Link": ctx.overlays.open({ kind: "LinkItem", source: choice.source },
      { anchor: () => origin.opener, returnFocusFallback: origin.returnFocus }); break;
    case "Here": return (async () => {
      try { await choice.run(origin); }
      catch (error) { ctx.reportDefect({ error }); }
      finally { if (writes) refresh(); }
    })();
  }
}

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
  const button = clone.querySelector<HTMLElement>(`[data-menu-row="${row}"]`);
  if (button) {
    clone.querySelector('[data-lit="true"]')?.removeAttribute("data-lit");
    button.dataset.lit = "true";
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
      : root?.querySelector<HTMLElement>('[data-menu-face="Verbs"]'));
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
  const dispatch = (event: HostEvent, opening?: Presentation) => {
    const before = inner.frame;
    const { state, effects } = step(inner.interaction, event);
    inner.interaction = state;
    for (const effect of effects) {
      if (effect.kind === "SuppressClick") {
        suppressPointerReleaseClick(effect.pointer, effect.button);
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
        menuRect: exit?.rect ?? null, word: row.word, openIntent: "default" };
      void runChoice(row, origin, latest.current.ctx, invocation.run, refresh);
    }

    if (state.kind !== "Open") return;
    if (before?.state.face === state.face && before.state.lit === state.lit) return;
    const presentation = opening ?? before!;
    let turn = before?.turn ?? null;
    if (state.face.kind === "Turned" && turn === null) {
      const row = presentation.menu.rows[state.face.row];
      const rect = root.current?.querySelector(`[data-menu-row="${state.face.row}"]`)?.getBoundingClientRect();
      if (row?.kind !== "Turn" || !rect) { dispatch({ kind: "Cancel", id: state.id }); return; }
      turn = { ask: row.ask, rect };
    }
    paint({ ...presentation, state: { id: state.id, face: state.face, lit: state.lit }, turn });
    const target = state.lit === null ? root.current?.querySelector<HTMLElement>('[data-menu-face="Verbs"]')
      : roomOf(root.current, presentation.sheet)?.querySelector<HTMLElement>(`${liveRow}[data-menu-row="${state.lit}"]`);
    target?.focus({ preventScroll: true });
    if (opening) requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(opening.refresh, 0)));
  };
  const send = useRef(dispatch);
  send.current = dispatch;
  const reflowTurn = useRef(() => {});
  reflowTurn.current = () => {
    const view = inner.frame;
    if (!view?.turn || view.state.face.kind !== "Turned") return;
    const selector = `[data-menu-face="Verbs"] [data-menu-row="${view.state.face.row}"]`;
    const row = root.current?.querySelector<HTMLElement>(selector);
    row?.scrollIntoView({ block: "nearest" });
    const rect = row?.getBoundingClientRect();
    if (rect) paint({ ...view, turn: { ...view.turn, rect } });
  };
  const [router] = useState<Router>(() => ({
    ...press,
    begin(source, incoming) {
      if (interactionOwnedElsewhere(source.opener)) return;
      const current = inner.frame;
      const toggle = source.position === "Control" && current?.invocation.opener === source.opener;
      if (current) send.current({ kind: "Cancel", id: current.state.id });
      if (toggle) return;
      const built = source.build();
      if (!built) return;
      const { menu, refresh } = "thing" in built
        ? { menu: verbs(built, deviceFor(latest.current, built.thing)), refresh: built.revalidate }
        : { menu: built, refresh: () => undefined };
      if (!menu) return;
      inner.remnant?.remove();
      inner.remnant = null;
      const id = ++inner.sequence;
      const presentation = { invocation: source, menu, refresh,
        release: source.retain(), sheet: getBrowserViewportKind() === "mobile" };
      if (source.position === "Control") source.opener.setAttribute("aria-expanded", "true");
      const first = incoming.by === "Key" ? menu.rows.findIndex(row => row.kind !== "Line") : -1;
      send.current(incoming.by === "Mouse" ? { ...incoming, id } : { ...incoming, id, first: first < 0 ? null : first }, presentation);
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
    const cancel = () => { if (inner.frame) send.current({ kind: "Cancel", id: inner.frame.state.id }); };
    const forward = (kind: "PointerDown" | "PointerMove" | "PointerUp", event: PointerEvent) => {
      if (!event.isPrimary) return;
      if (kind === "PointerDown") inner.lastDown = event;
      const frame = inner.frame;
      if (!frame) return;
      const target = menuTarget(document.elementFromPoint(event.clientX, event.clientY));
      const touch = event.pointerType === "touch";
      const { id } = frame.state;
      send.current({ id, kind, pointer: event.pointerId, point: point(event), now: event.timeStamp, target, button: event.button, touch });
      if (kind === "PointerMove" && !touch) send.current({ kind: "Light", id, row: target?.row ?? null });
      if (kind === "PointerDown" && touch && target) send.current({ kind: "Light", id, row: target.row });
    };
    window.addEventListener("pointerdown", event => forward("PointerDown", event), options);
    window.addEventListener("pointermove", event => forward("PointerMove", event), options);
    window.addEventListener("pointerup", event => forward("PointerUp", event), options);
    window.addEventListener("pointercancel", event => {
      if (inner.frame) send.current({ kind: "CancelPointer", id: inner.frame.state.id, pointer: event.pointerId });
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
    const id = frame.state.id;
    const close = () => dispatch({ kind: "Cancel", id });
    const menu = <Menu menu={frame.menu} state={frame.state} sheet={frame.sheet} turn={frame.turn} rootRef={root}
      onLight={row => dispatch({ kind: "Light", id, row })}
      onActivate={(target, repeat) => dispatch({ kind: "Activate", id, target, repeat, now: performance.now() })} />;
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
