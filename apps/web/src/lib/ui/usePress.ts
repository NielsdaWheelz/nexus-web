import { useCallback, useLayoutEffect, useRef, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import { suppressPointerReleaseClick } from "./dragGesture";
import { getInteractionGeneration } from "./overlay";

const HOLD_MS = 300;
const HOLD_SLOP_PX = 8;

type HoldOpening = { by: "Hold"; pointer: number } | { by: "Tap" };
type Contact = {
  pointer: number;
  x: number;
  y: number;
  element: HTMLElement;
  began: number;
  generation: number;
};
type Press = Contact & (
  | { kind: "Hold"; timer: ReturnType<typeof setTimeout> | null; run(opening: HoldOpening): void }
  | { kind: "Tap"; run(): void }
);

/** Admit one press to its original control. A timed hold hands off the live pointer. */
export function usePress({ active, admits, resetOn }: {
  active: boolean;
  admits(): boolean;
  resetOn: string | null;
}) {
  const pending = useRef<Press | null>(null);
  const touchPress = useRef(false);
  const admission = useRef({ active, admits });
  admission.current = { active, admits };
  const eligible = useCallback(() => admission.current.active && admission.current.admits(), []);
  const current = useCallback((press: Contact) =>
    press.element.isConnected && press.generation === getInteractionGeneration() && eligible(), [eligible]);
  const clear = useCallback(() => {
    const press = pending.current;
    pending.current = null;
    if (press?.kind === "Hold" && press.timer !== null) clearTimeout(press.timer);
  }, []);
  const cancel = useCallback(() => {
    // A hold otherwise follows on its native click. Retire that release even if its control leaves.
    if (pending.current?.kind === "Hold") suppressPointerReleaseClick(pending.current.pointer);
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
      if (press.kind === "Hold" && held && press.timer !== null) {
        // The release beat the timer to dispatch. There is no down pointer to hand off.
        cancel();
        press.run({ by: "Tap" });
        return;
      }
      clear();
      if (press.kind === "Tap" && !held) press.run();
    }, options);
    window.addEventListener("pointercancel", cancel, options);
    window.addEventListener("scroll", cancel, options);
    window.addEventListener("blur", cancel, { signal: lifetime.signal });
    return () => { cancel(); lifetime.abort(); };
  }, [active, cancel, clear, current]);
  useLayoutEffect(() => { cancel(); }, [active, resetOn, cancel]);

  function contact(event: PointerEvent<HTMLElement>): Contact | null {
    if (!event.isPrimary || event.button !== 0 || !eligible()) return null;
    return { pointer: event.pointerId, x: event.clientX, y: event.clientY, element: event.currentTarget,
      began: event.timeStamp, generation: getInteractionGeneration() };
  }

  const hold = (run: (opening: HoldOpening) => void, { mouse = false }: { mouse?: boolean } = {}) => ({
    onPointerDown(event: PointerEvent<HTMLElement>) {
      const start = contact(event);
      if (!start) return;
      const timed = event.pointerType === "touch" || mouse && event.pointerType === "mouse";
      const press: Press = { ...start, kind: "Hold", run, timer: timed ? setTimeout(() => {
        if (pending.current !== press) return;
        cancel();
        if (current(press)) run({ by: "Hold", pointer: press.pointer });
      }, HOLD_MS) : null };
      pending.current = press;
    },
    onContextMenu(event: MouseEvent<HTMLElement>) {
      event.preventDefault();
      event.stopPropagation();
      const press = pending.current;
      cancel();
      if (!eligible()) return;
      if (touchPress.current || event.nativeEvent instanceof globalThis.PointerEvent && event.nativeEvent.pointerType === "touch") {
        if (press?.kind === "Hold" && press.element === event.currentTarget && current(press)) {
          press.run({ by: "Hold", pointer: press.pointer });
        }
      } else run({ by: "Tap" });
    },
    onKeyDown(event: KeyboardEvent<HTMLElement>) {
      if (event.key !== "ContextMenu" && !(event.key === "F10" && event.shiftKey)) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat && !event.nativeEvent.isComposing && eligible()) run({ by: "Tap" });
    },
  });
  const tap = (run: (element: HTMLElement) => void) => ({
    onPointerDown(event: PointerEvent<HTMLElement>) {
      const start = contact(event);
      if (!start) return;
      event.preventDefault(); // Keep the field and its candidate until the release is admitted.
      suppressPointerReleaseClick(start.pointer);
      pending.current = { ...start, kind: "Tap", run: () => run(start.element) };
    },
    onClick(event: MouseEvent<HTMLElement>) { if (event.detail === 0 && eligible()) run(event.currentTarget); },
    onContextMenu(event: MouseEvent<HTMLElement>) { event.preventDefault(); },
    onKeyDown(event: KeyboardEvent<HTMLElement>) {
      if ((event.key === "Enter" || event.key === " ") && (event.repeat || event.nativeEvent.isComposing || event.keyCode === 229)) event.preventDefault();
    },
  });
  return { hold, tap };
}
