"use client";

import { createContext, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal, flushSync } from "react-dom";
import MobileSheet from "@/components/ui/MobileSheet";
import { busyActionIds, useActionRuntime } from "@/lib/actions/ResourceActionsProvider";
import { admissionReason } from "@/lib/actions/command";
import { isStaleBuild } from "@/lib/api/client";
import { lecternControl, lecternMembershipIntent } from "@/lib/lectern/lectern";
import { externalMediaId } from "@/lib/menus/external";
import { openGesture, step, type Gesture, type GestureEvent, type Start } from "@/lib/menus/machine";
import { runChoice } from "@/lib/menus/perform";
import type { Run } from "@/lib/menus/perform/command";
import { feedRef, type MenuOrigin, type Subject, type Thing } from "@/lib/menus/subject";
import { verbs, type Device, type Menu as MenuData } from "@/lib/menus/verbs";
import { useMobileChromeHold } from "@/lib/mobileShell/chrome";
import { remoteAdmission } from "@/lib/native/admission";
import { playbackPhaseFor, queueBlock } from "@/lib/player/playerRuntime";
import { getBrowserViewportKind } from "@/lib/renderEnvironment/provider";
import { suppressPointerReleaseClick } from "@/lib/ui/dragGesture";
import { getModalForTarget, interactionOwnedElsewhere, onOverlayStack, OverlayContext, subscribeOverlayStack, useOverlay, useOverlayContainer, type Layer } from "@/lib/ui/overlay";
import { useAnchoredPosition, type Side } from "@/lib/ui/useAnchoredPosition";
import { usePress } from "@/lib/ui/usePress";
import Menu, { liveRow, MenuSheetHeader, menuControl, menuTarget, type Turn } from "./Menu";

export type { Start } from "@/lib/menus/machine";
export type Source = Readonly<{
  opener: HTMLElement;
  returnFocus: MenuOrigin["returnFocus"];
  build: () => Subject | MenuData | null;
  retain: () => (() => void) | undefined;
  run: Run;
  rect: DOMRect;
  position: "Point" | "Control" | "Thing";
}>;
type Invocation = {
  readonly id: number;
  readonly source: Source;
  readonly modal: Layer | null;
  readonly paneId: string | null;
  readonly menu: MenuData;
  readonly sheet: boolean;
  readonly refresh: () => void;
  readonly release: (() => void) | undefined;
  gesture: Gesture;
};
type View = { readonly invocation: Invocation; readonly turn: Turn | null };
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

const hitControl = ({ clientX, clientY }: PointerEvent) => menuControl(document.elementFromPoint(clientX, clientY));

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
  if (row !== null) {
    // The chosen control is in the captured face.
    const lit = getComputedStyle(button!).backgroundColor;
    button!.animate([
      { backgroundColor: "transparent", offset: 0 }, { backgroundColor: "transparent", offset: 0.416 },
      { backgroundColor: lit, offset: 0.417 }, { backgroundColor: lit, offset: 1 },
    ], { duration: 120 });
  }
  const exit = clone.animate([{ opacity: 1 }, { opacity: 0 }], { duration: reduced ? 0 : 150, delay: row === null ? 0 : 120, fill: "both" });
  void exit.finished.then(() => clone.remove(), () => clone.remove());
  return { clone, rect };
}

export function MenuHost({ children }: { readonly children: ReactNode }) {
  const runtime = useActionRuntime();
  const latest = useRef(runtime);
  latest.current = runtime;
  const press = usePress({ active: true, admits: element => !interactionOwnedElsewhere(element ?? null), resetOn: null });
  const [view, setView] = useState<View | null>(null);
  const face = useRef<HTMLDivElement | null>(null);
  const [owner] = useState(() => {
    let sequence = 0;
    let active: Invocation | null = null;
    let remnant: HTMLElement | null = null;
    let lastDown: PointerEvent | null = null;
    const paint = (next: View | null) => flushSync(() => setView(next));
    const focusRest = () => (face.current?.querySelector<HTMLElement>('[data-menu-kind="Keep"]') ?? face.current)
      ?.focus({ preventScroll: true });
    const dispatch = (invocation: Invocation, event: GestureEvent | { readonly kind: "Cancel" }) => {
      if (active !== invocation) return;
      const change = event.kind === "Cancel" ? { kind: "Close", selected: null, suppress: undefined } as const
        : step(invocation.gesture, event);
      if (change.suppress) suppressPointerReleaseClick(change.suppress.pointer, change.suppress.button);
      const { source, menu, refresh, sheet, release } = invocation;
      if (change.kind === "Close") {
        active = null;
        const { opener } = source;
        if (source.position === "Control") opener.setAttribute("aria-expanded", "false");
        const { selected } = change;
        const box = sheet ? selected && face.current?.closest<HTMLElement>('[data-menu-face="Turned"], [data-modal-panel]')
          : face.current;
        const exit = box?.isConnected ? leaveCopy(box, selected?.blink ?? null) : null;
        remnant = exit?.clone ?? null;
        paint(null);
        release?.();
        if (!selected) return;
        const row = menu.rows[selected.perform];
        if (row?.kind !== "Act" && row?.kind !== "Turn") return;
        const origin: MenuOrigin = { opener, returnFocus: source.returnFocus, paneId: invocation.paneId,
          menuRect: exit?.rect ?? null, word: row.word };
        void runChoice(row, origin, latest.current.ctx, source.run, refresh, selected.fork);
        return;
      }
      invocation.gesture = change.state;
      if (change.kind === "Continue") return;
      if (change.kind === "Turn") {
        const at = change.state.face.row;
        const row = menu.rows[at];
        const anchor = face.current?.querySelector<HTMLElement>(`[data-menu-row="${at}"]`);
        if (row?.kind !== "Turn" || !anchor) { dispatch(invocation, { kind: "Cancel" }); return; }
        paint({ invocation, turn: { ask: row.ask, anchor, rect: anchor.getBoundingClientRect(), cancelContact() {
          const contact = invocation.gesture.contact;
          if (contact) dispatch(invocation, { kind: "CancelPointer", pointer: contact.pointer });
        } } });
      }
      focusRest();
    };
    const router: Router = {
      ...press,
      begin(source, incoming) {
        if (interactionOwnedElsewhere(source.opener)) return;
        const toggle = source.position === "Control" && active?.source.opener === source.opener;
        if (active) dispatch(active, { kind: "Cancel" });
        if (toggle) return;
        const built = source.build();
        if (!built) return;
        const [menu, refresh] = "thing" in built
          ? [verbs(built, deviceFor(latest.current, built.thing)), built.revalidate] as const
          : [built, () => {}] as const;
        if (!menu) return;
        remnant?.remove();
        remnant = null;
        const { state, suppress } = openGesture(incoming);
        const sheet = getBrowserViewportKind() === "mobile";
        const modal = getModalForTarget(source.opener);
        const paneId = source.opener.closest<HTMLElement>("[data-pane-id]")?.dataset.paneId ?? null;
        const invocation = { id: ++sequence, source, modal, paneId, menu, refresh, release: source.retain(), sheet, gesture: state };
        if (source.position === "Control") source.opener.setAttribute("aria-expanded", "true");
        if (suppress) suppressPointerReleaseClick(suppress.pointer, suppress.button);
        active = invocation;
        paint({ invocation, turn: null });
        if (incoming.by === "Key") face.current?.querySelector<HTMLElement>(liveRow)?.focus({ preventScroll: true });
        else {
          const current = face.current?.querySelector<HTMLElement>(`[aria-current="location"]${liveRow}`);
          current?.scrollIntoView({ block: "nearest", inline: "nearest" });
          if (current && !sheet) current.focus({ preventScroll: true });
          else focusRest();
        }
        requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(refresh, 0)));
      },
      contact(event) {
        if (event instanceof PointerEvent && event.pointerType === "touch") return event;
        if (lastDown && Math.abs(event.timeStamp - lastDown.timeStamp) <= 1000
            && Math.hypot(event.clientX - lastDown.clientX, event.clientY - lastDown.clientY) <= 8) return lastDown;
        return event instanceof PointerEvent && event.pointerId >= 0 ? event : null;
      },
    };
    const listen = () => {
      const lifetime = new AbortController();
      const options = { capture: true, signal: lifetime.signal };
      const forward = (kind: "PointerDown" | "PointerMove" | "PointerUp", event: PointerEvent) => {
        if (!event.isPrimary) return;
        if (kind === "PointerDown") lastDown = event;
        if (!active) return;
        const contact = { pointer: event.pointerId, point: { x: event.clientX, y: event.clientY } };
        const touch = event.pointerType === "touch";
        if (kind === "PointerMove") {
          dispatch(active, { kind, ...contact });
          if (!touch) (hitControl(event) ?? face.current?.closest<HTMLElement>('[data-menu-face="Verbs"]'))
            ?.focus({ preventScroll: true });
          return;
        }
        const control = hitControl(event);
        dispatch(active, { kind, ...contact, now: event.timeStamp,
          target: menuTarget(control, kind === "PointerUp" ? event : undefined), button: event.button, touch });
        if (kind === "PointerDown" && touch) control?.focus({ preventScroll: true });
      };
      window.addEventListener("pointerdown", event => forward("PointerDown", event), options);
      window.addEventListener("pointermove", event => forward("PointerMove", event), options);
      window.addEventListener("pointerup", event => forward("PointerUp", event), options);
      window.addEventListener("pointercancel", event => {
        if (active) dispatch(active, { kind: "CancelPointer", pointer: event.pointerId });
      }, options);
      window.addEventListener("blur", () => { if (active) dispatch(active, { kind: "Cancel" }); }, { signal: lifetime.signal });
      const unsubscribe = subscribeOverlayStack(() => {
        const invocation = active;
        if (invocation?.modal && !onOverlayStack(invocation.modal)) {
          // A closing frame unregisters during React's commit.
          queueMicrotask(() => dispatch(invocation, { kind: "Cancel" }));
        }
      });
      return () => {
        lifetime.abort();
        unsubscribe();
        active?.release?.();
        active = null;
        remnant?.remove();
      };
    };
    return { router, listen, dispatch };
  });
  useLayoutEffect(() => owner.listen(), [owner]);
  useMobileChromeHold(view?.invocation.sheet === true);
  let presentation: ReactNode = null;
  if (view) {
    const { invocation, turn } = view;
    const { id, source, sheet, menu } = invocation;
    const close = () => owner.dispatch(invocation, { kind: "Cancel" });
    const content = <Menu menu={menu} sheet={sheet} turn={turn} faceRef={face}
      onActivate={target => owner.dispatch(invocation, { kind: "Activate", target, now: performance.now() })} />;
    presentation = sheet
      ? <MobileSheet active stationaryEntrance heightLimit="available" ariaLabel={menu.head.title} panelId={`menu-sheet-${id}`}
          renderHeader={() => <MenuSheetHeader head={menu.head} />} onDismiss={close} returnFocusTo={source.returnFocus}>
          {content}
        </MobileSheet>
      : <OverlayContext.Provider value={invocation.modal}>
          <Popover key={id} invocation={source} face={face} close={close}>{content}</Popover>
        </OverlayContext.Provider>;
  }
  return <MenuContext.Provider value={owner.router}>{children}{presentation}</MenuContext.Provider>;
}

function Popover({ invocation, face, close, children }: {
  invocation: Source; face: { readonly current: HTMLElement | null }; close(): void; children: ReactNode;
}) {
  const container = useOverlayContainer();
  const { ref, style, side } = useAnchoredPosition<HTMLDivElement>(invocation.rect,
    { enabled: true, track: false, flip: true, ...placement[invocation.position] });
  const appearance = { ...style, zIndex: "var(--z-popover)", "--menu-origin": originForSide[side] };
  useOverlay(true, { kind: "transient", dismissOnNavigation: true, onDismiss: close,
    inside: () => [face.current, invocation.position === "Control" ? invocation.opener : null], tabContinuation: () => face.current,
    returnFocus: true, returnFocusTo: invocation.returnFocus });
  useLayoutEffect(() => {
    const lifetime = new AbortController();
    window.addEventListener("resize", close, { signal: lifetime.signal });
    window.visualViewport?.addEventListener("resize", close, { signal: lifetime.signal });
    window.addEventListener("scroll", event => {
      if (event.target instanceof Node && ref.current?.contains(event.target)) return;
      close();
    }, { capture: true, passive: true, signal: lifetime.signal });
    return () => lifetime.abort();
  }, [close, ref]);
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
