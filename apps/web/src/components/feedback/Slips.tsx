"use client";

/** The stage's one presentation: a frame per anchor, portaled into it, with the same anatomy in
 * every room. It renders what `stage.ts` decided and reports what the hand did; it decides
 * nothing about where or when. A frame is a labelled region after its anchor's content in tab
 * order, so it is reachable without ever taking focus. Only the topmost room speaks. */
import * as Icon from "@/lib/ui/icons";
import { useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type AnimationEvent as ReactAnimationEvent, type FocusEvent, type PointerEvent, type RefObject } from "react";
import { createPortal } from "react-dom";
import Button from "@/components/ui/Button";
import { useMobileViewport } from "@/lib/mobileShell/viewport";
import { useRenderEnvironment } from "@/lib/renderEnvironment/provider";
import { matchesShortcut, SHORTCUTS } from "@/lib/shortcuts";
import { suppressPointerReleaseClick } from "@/lib/ui/dragGesture";
import { MODAL_GEOMETRY_CHANGE, OverlayContext } from "@/lib/ui/overlay";
import { findActivePaneLandmarkFocusTarget } from "@/lib/workspace/paneDom";
import { takeFocus, useFocusReturn, VerbControl } from "./Fact";
import { Announcement } from "./Announcement";
import { useStage, type Anchor, type RoomView, type SlipView, type Speech, type SweepMotion } from "./stage";
import styles from "./Slips.module.css";

const SWIPE_STARTS_PX = 4;
const SWIPE_DISMISSES_PX = 32;
const SWIPE_DISMISSES_PX_PER_MS = 0.11;
/** Speed is the hand's over this span before the lift, so a finger that stopped reads still and
 * one quick sample is no flick. */
const SWIPE_SPEED_SPAN_MS = 100;
const TAP_MS = 300;

/** The frame on the finger, or back in place. */
function follow(element: HTMLElement | null, offset: { x: number; y: number } | null) {
  if (!element) return;
  element.toggleAttribute("data-dragging", offset !== null);
  element.style.translate = offset === null ? "" : `${offset.x}px ${offset.y}px`;
}

type TouchPoint = { x: number; y: number; at: number };
const touchPoint = (event: PointerEvent): TouchPoint => ({ x: event.clientX, y: event.clientY, at: event.timeStamp });

/** The notice owns this contact without taking the editor's focus or accessory. */
export function keepsNoticeTouchFocus(event: Pick<globalThis.PointerEvent, "pointerType" | "isPrimary" | "button" | "target">): boolean {
  return event.pointerType === "touch" && event.isPrimary && event.button === 0
    && event.target instanceof Element
    && event.target.closest("[data-stage-frame], button, a")?.hasAttribute("data-stage-frame") === true;
}

/** Implicit touch capture keeps moves on their original target, including a verb. */
function useSwipe(frame: RefObject<HTMLElement | null>, leaving: boolean, sweep: (motion: SweepMotion) => void) {
  const drag = useRef<{ pointer: number; start: TouchPoint; end: 1 | -1; tap: boolean; trail: TouchPoint[] } | null>(null);
  // A frame that stops leaving outlived its sweep, so it stands back where it belongs.
  useLayoutEffect(() => { if (!leaving) follow(frame.current, null); }, [frame, leaving]);
  const cancel = useCallback(() => {
    if (drag.current === null) return;
    drag.current = null;
    follow(frame.current, null);
  }, [frame]);
  return {
    cancel,
    onPointerDown(event: PointerEvent) {
      if (event.pointerType !== "touch" || !event.isPrimary) return;
      const tap = keepsNoticeTouchFocus(event);
      if (tap) event.preventDefault();
      if (leaving) return;
      const start = touchPoint(event);
      drag.current = {
        pointer: event.pointerId,
        start,
        end: getComputedStyle(event.currentTarget).direction === "rtl" ? -1 : 1,
        tap,
        trail: [start],
      };
    },
    onPointerMove(event: PointerEvent) {
      const current = drag.current;
      if (current?.pointer !== event.pointerId) return;
      const point = touchPoint(event);
      const x = point.x - current.start.x;
      const y = point.y - current.start.y;
      current.trail.push(point);
      if (Math.hypot(x, y) <= SWIPE_STARTS_PX) {
        follow(frame.current, null);
        return;
      }
      current.tap = false;
      follow(frame.current, { x: x * current.end < 0 ? x * 0.3 : x, y: y < 0 ? y * 0.3 : y });
    },
    onPointerUp(event: PointerEvent) {
      const current = drag.current;
      if (current?.pointer !== event.pointerId) return;
      drag.current = null;
      const point = touchPoint(event);
      const from = current.trail.findLast(({ at }) => at <= point.at - SWIPE_SPEED_SPAN_MS) ?? current.start;
      const elapsed = Math.max(1, point.at - from.at);
      const dismisses = (distance: number, recent: number) => distance >= SWIPE_STARTS_PX
        && (distance > SWIPE_DISMISSES_PX || recent / elapsed >= SWIPE_DISMISSES_PX_PER_MS);
      const x = point.x - current.start.x;
      const y = point.y - current.start.y;
      const tap = current.tap && Math.hypot(x, y) <= SWIPE_STARTS_PX && point.at - current.start.at <= TAP_MS
        && !document.elementFromPoint(point.x, point.y)?.closest("button, a");
      if (tap || dismisses(x * current.end, (point.x - from.x) * current.end) || dismisses(y, point.y - from.y)) {
        suppressPointerReleaseClick(event.pointerId);
        sweep(tap ? "Immediate" : "Animated");
      } else follow(frame.current, null);
    },
  };
}

const ROOT: Anchor = { kind: "Root" };
const FOOT: Anchor = { kind: "Foot" };
/** A hint would take the frame's first Escape. */
const NO_HINT = { text: "" };
/** The frame's verbs precede its put-away; an unsigned sentence still has a way in. */
const firstControl = (room: HTMLElement | null) => room?.querySelector<HTMLElement>("button, a") ?? null;

/** An interrupted animation's queued end cannot end a new exit. The exit fills forwards. */
const finishedExit = (event: ReactAnimationEvent) => event.currentTarget.getAnimations().some(animation =>
  animation instanceof CSSAnimation && animation.animationName === event.animationName && animation.playState === "finished");

function useRoom(anchor: Anchor, floor = false) {
  const stage = useStage();
  const element = useRef<HTMLDivElement>(null);
  // justify-type-assertion: the anchor's own element, committed before this layout effect.
  useLayoutEffect(() => stage.anchor(anchor, element.current!, floor), [stage, anchor, floor]);
  return element;
}

/** An anchor's floor can stand above the viewport's, so what covers it is projected onto it. */
function useProjection(element: RefObject<HTMLElement | null>) {
  const viewport = useMobileViewport();
  // justify-type-assertion: the anchor's own element, committed before this layout effect.
  useLayoutEffect(() => viewport.registerStageAnchor(element.current!), [viewport, element]);
}

function RootAnchor() {
  const element = useRoom(ROOT);
  useProjection(element);
  return <div ref={element} className={styles.anchor} />;
}

function FootAnchor() {
  const element = useRoom(FOOT);
  return <div ref={element} className={styles.footAnchor} data-stage-foot />;
}

function PaneAnchor({ paneId, floor, below }: { paneId: string; floor: boolean; below?: HTMLElement | null }) {
  const element = useRoom(useMemo(() => ({ kind: "Pane", paneId }), [paneId]), floor);
  useProjection(element);
  useLayoutEffect(() => {
    const anchor = element.current;
    if (!anchor || !below) return;
    const controls = `.${styles.frame}, .${styles.bead}`;
    const measure = () => {
      const top = anchor.getBoundingClientRect().top;
      const clearance = [...anchor.querySelectorAll<HTMLElement>(controls)].reduce(
        (height, control) => Math.max(height, top - control.getBoundingClientRect().top), 0,
      );
      below.style.setProperty("--pane-notice-clearance", `${clearance}px`);
    };
    const boxes = new ResizeObserver(measure);
    const observe = () => {
      boxes.disconnect();
      boxes.observe(anchor);
      anchor.querySelectorAll(controls).forEach(control => boxes.observe(control));
      measure();
    };
    const changes = new MutationObserver(observe);
    changes.observe(anchor, { childList: true, subtree: true });
    observe();
    return () => {
      changes.disconnect();
      boxes.disconnect();
      below.style.removeProperty("--pane-notice-clearance");
    };
  }, [below, element]);
  return <div ref={element} className={floor ? styles.anchor : `${styles.anchor} ${styles.brow}`} />;
}

/** The visual panel owns layout; its sibling anchor owns placement. A constrained room borrows
 * only the owner's content rectangle, which excludes fixed controls. Geometry changes can move a
 * held frame; feedback changes cannot. The band's clip also contains swipe and tuck travel. */
function ModalAnchor({ panel, content, motionElement }: { panel: HTMLElement | null; content: RefObject<HTMLElement | null>; motionElement?: RefObject<HTMLElement | null> }) {
  const layer = useContext(OverlayContext);
  if (!layer) throw new Error("a modal stage anchor requires its ModalFrame");
  const element = useRoom(useMemo(() => ({ kind: "Modal", layer }), [layer]));
  useLayoutEffect(() => {
    const anchor = element.current;
    const room = layer.element;
    if (!anchor || !room || !panel) return;
    const viewport = window.visualViewport;
    let selected: number | null = null;
    let observedFrame: HTMLElement | null = null;
    let observedContent: HTMLElement | null = null;
    const place = (geometry = false) => {
      const frame = anchor.querySelector<HTMLElement>("[aria-label='notices']");
      const scroller = frame?.querySelector<HTMLElement>(`.${styles.scroller}`);
      if (frame !== observedFrame) {
        if (observedFrame) observer.unobserve(observedFrame);
        if (frame) observer.observe(frame);
        observedFrame = frame;
      }
      if (!geometry && anchor.hasAttribute("data-stage-held") && selected !== null) return;
      const body = content.current;
      if (!body) return;
      if (content.current !== observedContent) {
        if (observedContent) observer.unobserve(observedContent);
        if (content.current) observer.observe(content.current);
        observedContent = content.current;
      }
      const bounds = room.getBoundingClientRect();
      const safe = getComputedStyle(anchor);
      const left = Math.max(bounds.left, viewport?.offsetLeft ?? 0) + parseFloat(safe.paddingLeft);
      const right = Math.min(bounds.right, (viewport?.offsetLeft ?? 0) + (viewport?.width ?? innerWidth)) - parseFloat(safe.paddingRight);
      const top = Math.max(bounds.top, viewport?.offsetTop ?? 0) + parseFloat(safe.paddingTop);
      const bottom = Math.min(bounds.bottom, (viewport?.offsetTop ?? 0) + (viewport?.height ?? innerHeight)) - parseFloat(safe.paddingBottom);
      const p = panel.getBoundingClientRect();
      const bands = [
        { left, right, top: Math.max(top, p.bottom), bottom },
        { left, right, top, bottom: Math.min(bottom, p.top) },
        { left: Math.max(left, p.right), right, top, bottom },
        { left, right: Math.min(right, p.left), top, bottom },
      ];
      const apply = (band: typeof bands[number]) => Object.assign(anchor.style, {
        left: `${band.left - bounds.left}px`, top: `${band.top - bounds.top}px`,
        width: `${Math.max(0, band.right - band.left)}px`, height: `${Math.max(0, band.bottom - band.top)}px`,
      });
      anchor.removeAttribute("data-constrained");
      const fits = (index: number) => {
        const band = bands[index];
        if (band.right - band.left < 44 + 24) return false;
        apply(band);
        const rowHeight = scroller ? Math.max(...Array.from(scroller.children, child => child.getBoundingClientRect().height)) : 0;
        return band.bottom - band.top >= Math.max(rowHeight, 42) + 26
          && (!scroller || scroller.scrollWidth <= scroller.clientWidth);
      };
      const order = [0, 1, 2, 3];
      if (selected !== null && selected >= 0) order.unshift(...order.splice(order.indexOf(selected), 1));
      const index = order.find(fits) ?? -1;
      let band = bands[index];
      if (index < 0) {
        // This rectangle is an explicit family contract, never inferred from modal descendants.
        const c = body.getBoundingClientRect();
        band = { left: Math.max(left, c.left), right: Math.min(right, c.right),
          top: Math.max(top, c.top), bottom: Math.min(bottom, c.bottom) };
      }
      selected = index;
      anchor.toggleAttribute("data-constrained", index < 0);
      apply(band);
    };
    const observer = new ResizeObserver(entries => place(entries.some(({ target }) => target === room || target === panel || target === content.current)));
    observer.observe(room);
    observer.observe(panel);
    const changes = new MutationObserver(() => place());
    changes.observe(anchor, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["data-stage-held"] });
    const geometry = () => place(true);
    const motion = motionElement?.current ?? panel;
    let animationFrame: number | null = null;
    // justify-polling: CSS transform travel has no geometry event. Sample the family's exact
    // finite entrance at paint cadence, only until its end, cancellation or unmount.
    const followEntrance = () => {
      geometry();
      animationFrame = requestAnimationFrame(followEntrance);
    };
    const startEntrance = (event: AnimationEvent) => {
      if (event.target === motion && animationFrame === null) followEntrance();
    };
    const endEntrance = (event: AnimationEvent) => {
      if (event.target !== motion) return;
      if (animationFrame !== null) cancelAnimationFrame(animationFrame);
      animationFrame = null;
      geometry();
    };
    panel.addEventListener(MODAL_GEOMETRY_CHANGE, geometry);
    motion.addEventListener("animationstart", startEntrance);
    motion.addEventListener("animationend", endEntrance);
    motion.addEventListener("animationcancel", endEntrance);
    if (motion.getAnimations().some(animation => animation.playState === "running")) followEntrance();
    window.addEventListener("resize", geometry);
    viewport?.addEventListener("resize", geometry);
    viewport?.addEventListener("scroll", geometry);
    place(true);
    return () => {
      observer.disconnect(); changes.disconnect();
      if (animationFrame !== null) cancelAnimationFrame(animationFrame);
      panel.removeEventListener(MODAL_GEOMETRY_CHANGE, geometry);
      motion.removeEventListener("animationstart", startEntrance);
      motion.removeEventListener("animationend", endEntrance);
      motion.removeEventListener("animationcancel", endEntrance);
      window.removeEventListener("resize", geometry);
      viewport?.removeEventListener("resize", geometry);
      viewport?.removeEventListener("scroll", geometry);
    };
  }, [content, element, layer, motionElement, panel]);
  return <div ref={element} className={`${styles.anchor} ${styles.modalAnchor}`} />;
}

/** Where slips land. Root is the canvas, or a host's root element, which keeps tabindex -1 to take
 * focus back from a frame whose origin is gone. Modal sits beside its panel, borrowing only scrollable content when constrained. Pane sits above its
 * content: `floor` is the shell's own, and any composer's stands over it while it stands, the
 * latest of them winning. A composer's is a zero-height box at its top edge, outside any clip. */
export function StageAnchor(props: { kind: "Root" } | { kind: "Foot" } | { kind: "Pane"; paneId: string; floor: true } | { kind: "Pane"; paneId: string; below?: HTMLElement | null } | { kind: "Modal"; panel: HTMLElement | null; content: RefObject<HTMLElement | null>; motionElement?: RefObject<HTMLElement | null> }) {
  switch (props.kind) {
    case "Root": return <RootAnchor />;
    case "Foot": return <FootAnchor />;
    case "Pane": return <PaneAnchor paneId={props.paneId} floor={"floor" in props} below={"below" in props ? props.below : undefined} />;
    case "Modal": return <ModalAnchor panel={props.panel} content={props.content} motionElement={props.motionElement} />;
  }
}

export default function Slips() {
  const stage = useStage();
  const view = useSyncExternalStore(stage.subscribe, stage.snapshot, stage.snapshot);
  const { platform } = useRenderEnvironment();
  useEffect(() => {
    const reach = (event: KeyboardEvent) => {
      if (!matchesShortcut(SHORTCUTS["Stage.Reach"], event, platform)) return;
      const target = firstControl(stage.reachable());
      if (!target) return;
      event.preventDefault();
      takeFocus(target);
    };
    document.addEventListener("keydown", reach);
    return () => document.removeEventListener("keydown", reach);
  }, [stage, platform]);
  // Root and pane rooms share a floor and root paints later, so a root room stands clear of all
  // that pane rooms show. A held room stays put, and rises when the hold ends.
  useLayoutEffect(() => {
    const root = view.rooms.findLast(({ anchor }) => anchor.kind === "Root");
    if (!root || root.held) return;
    const tops = view.rooms.flatMap(({ anchor, element }) => anchor.kind === "Pane" ? [...element.querySelectorAll<HTMLElement>(`.${styles.frame}, .${styles.bead}`)].map(child => child.getBoundingClientRect().top) : []);
    const clearance = tops.length > 0 ? root.element.getBoundingClientRect().bottom - Math.min(...tops) : 0;
    root.element.style.setProperty("--stage-pane-clearance", `${clearance}px`);
  }, [view]);
  return view.rooms.map(room => createPortal(<Room room={room} speech={view.speech} />, room.element, String(room.id)));
}

type FocusHome = {
  frame: RefObject<HTMLElement | null>;
  /** A verb that navigated took focus with it. */
  navigated: RefObject<boolean>;
  /** Where focus goes when the room gives it up. */
  target(): HTMLElement | null;
  /** Where focus goes when one of the room's own controls withdraws. */
  stay(): HTMLElement | null;
  /** Focus arrived in the room. */
  entered(event: FocusEvent): void;
  /** Focus left the room. */
  left(event: FocusEvent): void;
  /** Focus moves between the room's own controls, so its origin stands, whatever the event says. */
  pass(next: HTMLElement): void;
};

function Room({ room, speech }: { room: RoomView; speech: Speech }) {
  const stage = useStage();
  useLayoutEffect(() => { room.element.toggleAttribute("data-stage-held", room.held); }, [room.element, room.held]);
  const frame = useRef<HTMLElement>(null);
  const origin = useRef<HTMLElement>(null);
  const navigated = useRef(false);
  /** The control the window went away from, which stays the document's focus meanwhile. */
  const away = useRef<EventTarget>(null);
  const target = () => navigated.current ? null
    : origin.current?.isConnected ? origin.current
    : room.anchor.kind === "Root" || room.anchor.kind === "Foot" ? findActivePaneLandmarkFocusTarget() ?? room.element.closest<HTMLElement>("[tabindex='-1']")
    : room.element.closest<HTMLElement>("[data-pane-focus-landmark], [role='dialog']");
  const focus: FocusHome = {
    frame,
    navigated,
    target,
    stay: () => firstControl(frame.current) ?? target(),
    entered({ target: control, relatedTarget: from }) {
      // The window came back to where it left: focus never left the room, so its origin stands.
      const returned = from === null && control === away.current;
      away.current = null;
      if (returned || from instanceof Node && room.element.contains(from)) return;
      origin.current = from instanceof HTMLElement ? from : null;
      navigated.current = false;
    },
    left({ target: control, relatedTarget: to }) {
      away.current = to === null && document.activeElement === control ? control : null;
    },
    pass(next) {
      const from = origin.current;
      takeFocus(next);
      origin.current = from;
    },
  };
  const polite = room.speaks ? speech.Polite : null;
  const assertive = room.speaks ? speech.Assertive : null;
  return <>
    {room.anchor.kind === "Pane" || room.anchor.kind === "Foot" ? null : <>
      <Announcement text={polite?.text ?? ""} level="Polite" occurrence={polite?.occurrence} onPublish={() => stage.delivered("Polite")} />
      <Announcement text={assertive?.text ?? ""} level="Assertive" occurrence={assertive?.occurrence} onPublish={() => stage.delivered("Assertive")} />
    </>}
    <div className={styles.group}>
      {room.slips.length > 0 ? <Frame room={room} focus={focus} /> : room.tucked.length > 0 ? <Bead room={room} focus={focus} /> : null}
    </div>
  </>;
}

function Frame({ room, focus }: { room: RoomView; focus: FocusHome }) {
  const stage = useStage();
  const { frame } = focus;
  const [onset, setOnset] = useState(true);
  const scroller = useRef<HTMLDivElement>(null);
  const standing = useRef(false);
  const end = useRef<HTMLElement>(null);
  const pressed = useRef<number | null>(null);
  useFocusReturn(frame, focus.target);
  useLayoutEffect(() => {
    const element = frame.current;
    if (element) element.style.inlineSize = room.held ? getComputedStyle(element).inlineSize : "";
  }, [frame, room.held]);
  // Three rows, then internal scroll. The frame ends at the third, and a hold keeps that row: what
  // lands grows the frame above the rows that stand, and the cap returns when the hold ends.
  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const third = element.children[2];
    if (!room.held || end.current?.parentElement !== element) end.current = third instanceof HTMLElement ? third : null;
    const measure = () => {
      if (element.children.length > 3 && end.current)
        element.style.setProperty("--stage-rows", `${end.current.offsetTop + end.current.offsetHeight}px`);
      else element.style.removeProperty("--stage-rows");
      element.toggleAttribute("data-scrolls", element.scrollHeight > element.clientHeight);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    for (const child of element.children) observer.observe(child);
    return () => observer.disconnect();
  }, [room.slips, room.held]);
  const leaving = room.slips.some(slip => slip.leaving === null) ? null : room.slips[0].leaving;
  if (leaving && onset) setOnset(false);
  const putAway = () => stage.sweep(room.id, "Animated");
  const { cancel: cancelSwipe, ...swipe } = useSwipe(frame, leaving !== null, motion => stage.sweep(room.id, motion));
  useEffect(() => {
    standing.current = true;
    const release = (event: Event) => {
      if (pressed.current === null || event instanceof globalThis.PointerEvent && pressed.current !== event.pointerId) return;
      pressed.current = null;
      cancelSwipe();
      stage.holdRoom(room.id, "Press", false);
    };
    const releases = ["pointerup", "pointercancel", "lostpointercapture", "blur"];
    for (const name of releases) window.addEventListener(name, release);
    return () => {
      for (const name of releases) window.removeEventListener(name, release);
      stage.releaseRoom(room.id);
    };
  }, [stage, room.id, cancelSwipe]);
  return <section
    ref={frame}
    className={styles.frame}
    aria-label="notices"
    data-stage-frame
    data-onset={onset || undefined}
    data-leaving={leaving ?? undefined}
    onAnimationEnd={event => {
      if (event.target !== event.currentTarget) return;
      setOnset(false);
      if (leaving && finishedExit(event)) for (const { row } of room.slips) stage.gone(row.key);
    }}
    onPointerEnter={event => { if (event.pointerType === "mouse") stage.holdRoom(room.id, "Pointer", true); }}
    onPointerLeave={event => { if (event.pointerType === "mouse") stage.holdRoom(room.id, "Pointer", false); }}
    {...swipe}
    onPointerDown={event => {
      if (!event.isPrimary || event.button !== 0) return;
      pressed.current = event.pointerId;
      stage.holdRoom(room.id, "Press", true);
      swipe.onPointerDown(event);
    }}
    onFocus={event => {
      stage.holdRoom(room.id, "Focus", true);
      focus.entered(event);
    }}
    onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) stage.holdRoom(room.id, "Focus", false);
      focus.left(event);
    }}
    onKeyDown={event => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      putAway();
    }}
  >
    <div ref={scroller} className={styles.scroller}>
      {room.slips.toReversed().map(slip => <Slip key={slip.id} slip={slip} stacked={standing.current} frameLeaving={leaving !== null} focus={focus} />)}
    </div>
    <Button className={styles.putAway} iconOnly icon={<Icon.Dismiss />} aria-label="put away" tooltip={NO_HINT} onClick={putAway} />
  </section>;
}

function NoticeSign({ weight }: { weight: "Held" | "Risk" }) {
  return <span className={styles.sign} role="img" aria-label={weight === "Risk" ? "at risk" : "unsettled"}>
    {weight === "Risk" ? <Icon.Diesis size={15} aria-hidden="true" /> : <Icon.Obelus size={15} aria-hidden="true" />}
  </span>;
}

function Slip({ slip, stacked, frameLeaving, focus }: { slip: SlipView; stacked: boolean; frameLeaving: boolean; focus: FocusHome }) {
  const stage = useStage();
  const { row, leaving } = slip;
  const element = useRef<HTMLDivElement>(null);
  const underline = useRef<HTMLSpanElement>(null);
  const lineId = useId();
  const [outgoing, setOutgoing] = useState(slip.replaced);
  const [onset, setOnset] = useState(stacked && outgoing === null);
  if (leaving && onset) setOnset(false);
  useFocusReturn(element, focus.stay, focus.pass);
  const withdrawal = { target: focus.stay, give: focus.pass };
  const plain = row.weight === "Plain";
  const clock = plain && row.verbs ? slip.clock : null;
  useLayoutEffect(() => {
    if (!clock || !underline.current) return;
    const animation = underline.current.animate([{ scale: "1 1" }, { scale: "0 1" }], { duration: clock.life, fill: "both" });
    animation.currentTime = clock.life - clock.remaining;
    if (!clock.running) animation.pause();
    return () => animation.cancel();
  }, [clock]);
  return <div
    ref={element}
    className={styles.row}
    data-weight={row.weight}
    data-onset={onset || undefined}
    data-two-verbs={row.verbs?.length === 2 || undefined}
    data-leaving={frameLeaving ? undefined : leaving ?? undefined}
    onAnimationEnd={event => {
      if (event.target !== event.currentTarget) return;
      setOnset(false);
      if (leaving && !frameLeaving && finishedExit(event)) stage.gone(row.key);
    }}
  >
    <div className={styles.sentence}>
      {row.weight !== "Plain" ? <NoticeSign weight={row.weight} /> : null}
      <p id={lineId} className={styles.line}>
        {outgoing ? <span className={styles.outgoing} aria-hidden="true" onAnimationEnd={() => setOutgoing(null)}>
          <span className={styles.fact}>{outgoing.fact}</span>{outgoing.reason ? <span className={styles.reason}> {outgoing.reason}</span> : null}
        </span> : null}
        <span className={styles.fact}>{row.line.fact}</span>{row.line.reason ? <span className={styles.reason}> {row.line.reason}</span> : null}
      </p>
    </div>
    {row.verbs ? <div className={styles.verbs}>
      {row.verbs.map((verb, index) => <div key={index} className={styles.verb}>
        <VerbControl verb={verb} contextId={lineId} withdrawal={withdrawal} onActivated={movement => {
          focus.navigated.current = movement === "Moved";
          if (plain) stage.dismiss(row.key);
        }} />
        {index === 0 && clock ? <span ref={underline} className={styles.underline} aria-hidden="true" /> : null}
      </div>)}
    </div> : null}
  </div>;
}

/** Folded rows yield the frame's place only while something stands there. */
function Bead({ room, focus }: { room: RoomView; focus: FocusHome }) {
  const stage = useStage();
  const element = useRef<HTMLButtonElement>(null);
  const press = useRef<{ pointer: number; x: number; y: number } | null>(null);
  const cancelClick = useRef(false);
  const moved = (event: PointerEvent) => {
    const start = press.current;
    if (start?.pointer === event.pointerId) cancelClick.current ||= Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8;
  };
  const count = room.tucked.length;
  const weight = room.tucked.some(row => row.weight === "Risk") ? "Risk" : "Held";
  useFocusReturn(element, focus.stay, focus.pass);
  return <button
    ref={element}
    type="button"
    className={styles.bead}
    data-stage-bead
    data-weight={weight}
    aria-label={count > 1 ? `show ${count} notices` : "show notice"}
    onFocus={focus.entered}
    onBlur={focus.left}
    onPointerDown={event => {
      if (!event.isPrimary || event.button !== 0) return;
      press.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY };
      cancelClick.current = false;
      event.currentTarget.setPointerCapture(event.pointerId);
    }}
    onPointerMove={moved}
    onPointerUp={event => {
      if (press.current?.pointer !== event.pointerId) return;
      moved(event);
      press.current = null;
    }}
    onPointerCancel={event => {
      if (press.current?.pointer !== event.pointerId) return;
      cancelClick.current = true;
      press.current = null;
    }}
    onLostPointerCapture={event => {
      if (press.current?.pointer !== event.pointerId) return;
      cancelClick.current = true;
      press.current = null;
    }}
    onClick={event => {
      if (event.detail > 0 && cancelClick.current) return;
      stage.restore(room.id);
    }}
    onKeyDown={event => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      const target = focus.target();
      if (target) takeFocus(target);
    }}
  ><span className={styles.beadFace} aria-hidden="true"><NoticeSign weight={weight} />{count > 1 ? <span>{count}</span> : null}</span></button>;
}
