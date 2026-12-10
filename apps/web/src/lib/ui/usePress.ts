import { useCallback, useLayoutEffect, useRef, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import { isPointerClick, suppressPointerReleaseClick } from "./dragGesture";
import { getInteractionGeneration } from "./overlay";
import { HOLD_MS, HOLD_SLOP_PX } from "./hold";

type HoldOpening = { by: "Hold"; pointer: number; contact: Contact } | { by: "Tap"; contact?: Contact };
type Contact = {
  pointer: number;
  x: number;
  y: number;
  element: HTMLElement;
  began: number;
  generation: number;
};
type Track = (element: HTMLElement, phase: "Waiting" | "Held" | "Ended") => void;
type Press = Contact & (
  | { kind: "Hold"; frame: number | null; timer: number | null; run(opening: HoldOpening): void;
      phase: "Waiting" | "Armed" | "Opened"; track?: Track }
  | { kind: "Tap"; run(): void }
);

export const isMenuKey = ({ key, shiftKey }: Pick<KeyboardEvent, "key" | "shiftKey">) =>
  key === "ContextMenu" || key === "F10" && shiftKey;

function stopHoldClock(press: Extract<Press, { kind: "Hold" }>) {
  if (press.frame !== null) cancelAnimationFrame(press.frame);
  if (press.timer !== null) window.clearTimeout(press.timer);
}

/** Admit one press to its original control. A timed hold hands off the live pointer. */
export function usePress({ active, admits, resetOn }: {
  active: boolean;
  admits(element?: HTMLElement): boolean;
  resetOn: string | null;
}) {
  const pending = useRef<Press | null>(null);
  const touchPress = useRef(false);
  const admission = useRef({ active, admits });
  admission.current = { active, admits };
  const eligible = useCallback((element?: HTMLElement) => admission.current.active && admission.current.admits(element), []);
  const current = useCallback((press: Contact) =>
    press.element.isConnected && press.generation === getInteractionGeneration() && eligible(press.element), [eligible]);
  const clear = useCallback(() => {
    const press = pending.current;
    pending.current = null;
    if (press?.kind === "Hold") {
      stopHoldClock(press);
      press.track?.(press.element, "Ended");
    }
  }, []);
  const cancel = useCallback(() => {
    // A hold otherwise follows on its native click. Retire that release even if its control leaves.
    if (pending.current?.kind === "Hold" && pending.current.phase === "Waiting") {
      suppressPointerReleaseClick(pending.current.pointer);
    }
    clear();
  }, [clear]);
  useLayoutEffect(() => {
    if (!active) return;
    const lifetime = new AbortController();
    const options = { capture: true, signal: lifetime.signal };
    const fresh = (event: Event) => {
      cancel();
      touchPress.current = event instanceof globalThis.PointerEvent && event.pointerType === "touch";
    };
    const moved = (press: Contact, event: globalThis.PointerEvent) =>
      event.pointerId !== press.pointer || Math.hypot(event.clientX - press.x, event.clientY - press.y) > HOLD_SLOP_PX;
    window.addEventListener("pointerdown", fresh, options);
    window.addEventListener("keydown", fresh, options);
    window.addEventListener("pointermove", event => {
      const press = pending.current;
      if (press && moved(press, event)) cancel();
    }, options);
    window.addEventListener("pointerup", event => {
      const press = pending.current;
      if (!press) return;
      if (moved(press, event) || !current(press) ||
          !press.element.contains(document.elementFromPoint(event.clientX, event.clientY))) {
        cancel();
        return;
      }
      const held = event.timeStamp - press.began >= HOLD_MS;
      if (press.kind === "Hold" && held && press.frame !== null && press.phase !== "Opened") {
        // The release beat the completing frame to dispatch. There is no down pointer to hand off.
        if (press.phase === "Waiting") press.track?.(press.element, "Held");
        cancel();
        press.run({ by: "Tap", contact: press });
        return;
      }
      clear();
      if (press.kind === "Tap" && !held) press.run();
    }, options);
    window.addEventListener("pointercancel", cancel, options);
    window.addEventListener("selectstart", event => {
      const press = pending.current;
      if (press?.kind === "Hold" && press.track && event.target instanceof Node && press.element.contains(event.target))
        event.preventDefault();
    }, options);
    window.addEventListener("scroll", cancel, options);
    window.addEventListener("blur", cancel, { signal: lifetime.signal });
    return () => { cancel(); lifetime.abort(); };
  }, [active, cancel, clear, current]);
  useLayoutEffect(() => { cancel(); }, [active, resetOn, cancel]);

  function contact(event: PointerEvent<HTMLElement>): Contact | null {
    if (!event.isPrimary || event.button !== 0 || !eligible(event.currentTarget)) return null;
    return { pointer: event.pointerId, x: event.clientX, y: event.clientY, element: event.currentTarget,
      began: event.timeStamp, generation: getInteractionGeneration() };
  }

  const hold = (run: (opening: HoldOpening) => void, { mouse = false, releaseInPlace = false, track }: {
    mouse?: boolean; releaseInPlace?: boolean; track?: Track;
  } = {}) => ({
    onPointerDown(event: PointerEvent<HTMLElement>) {
      const start = contact(event);
      if (!start) return;
      const press: Extract<Press, { kind: "Hold" }> = {
        ...start, kind: "Hold", run, track, phase: "Waiting", frame: null, timer: null,
      };
      pending.current = press;
      press.track?.(press.element, "Waiting");
      if (event.pointerType !== "touch" && !(mouse && event.pointerType === "mouse")) return;

      const deadline = start.began + HOLD_MS;
      const finishHold = () => {
        if (pending.current !== press || press.phase !== "Waiting" || performance.now() < deadline) return;
        if (!current(press)) { cancel(); return; }
        stopHoldClock(press);
        press.track?.(press.element, "Held");
        if (releaseInPlace || press.track) {
          suppressPointerReleaseClick(press.pointer);
          press.phase = releaseInPlace ? "Armed" : "Opened";
        } else cancel();
        if (!releaseInPlace) run({ by: "Hold", pointer: press.pointer, contact: press });
      };
      // A timer can arrive before a stalled frame; a frame can beat the timer queue.
      const onFrame = () => {
        if (performance.now() >= deadline) finishHold();
        else press.frame = requestAnimationFrame(onFrame);
      };
      press.frame = requestAnimationFrame(onFrame);
      press.timer = window.setTimeout(finishHold, Math.ceil(deadline - performance.now()));
    },
    onContextMenu(event: MouseEvent<HTMLElement>) {
      event.preventDefault();
      event.stopPropagation();
      const press = pending.current;
      const fromTouch = touchPress.current || event.nativeEvent instanceof globalThis.PointerEvent && event.nativeEvent.pointerType === "touch";
      if (fromTouch && (releaseInPlace || track)) return;
      cancel();
      if (!eligible(event.currentTarget)) return;
      if (fromTouch) {
        if (press?.kind === "Hold" && press.element === event.currentTarget && current(press)) {
          press.run({ by: "Hold", pointer: press.pointer, contact: press });
        }
      } else run({ by: "Tap" });
    },
    onKeyDown(event: KeyboardEvent<HTMLElement>) {
      if (!isMenuKey(event)) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat && !event.nativeEvent.isComposing && eligible(event.currentTarget)) run({ by: "Tap" });
    },
  });
  const tap = (run: (element: HTMLElement, by: "Tap" | "Key") => void) => ({
    onPointerDown(event: PointerEvent<HTMLElement>) {
      const start = contact(event);
      if (!start) return;
      event.preventDefault(); // Keep the field and its candidate until the release is admitted.
      suppressPointerReleaseClick(start.pointer);
      pending.current = { ...start, kind: "Tap", run: () => run(start.element, "Tap") };
    },
    onClick(event: MouseEvent<HTMLElement>) { if (!isPointerClick(event.nativeEvent) && eligible(event.currentTarget)) run(event.currentTarget, "Key"); },
    onContextMenu(event: MouseEvent<HTMLElement>) { event.preventDefault(); },
    onKeyDown(event: KeyboardEvent<HTMLElement>) {
      if ((event.key === "Enter" || event.key === " ") && (event.repeat || event.nativeEvent.isComposing || event.keyCode === 229)) event.preventDefault();
    },
  });
  return { hold, tap };
}
