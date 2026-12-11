"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEventHandler,
  type MouseEventHandler,
  type PointerEventHandler,
  type ReactElement,
  type Ref,
  type RefCallback,
} from "react";
import { createPortal } from "react-dom";
import {
  useOverlay,
  useOverlayContainer,
} from "@/lib/ui/overlay";
import { useAnchoredPosition } from "@/lib/ui/useAnchoredPosition";
import styles from "./Tooltip.module.css";

const CLOSE_DELAY_MS = 150;
// One caption at a time: one that shows closes another still in its grace.
let shownClose: (() => void) | null = null;

type Trigger = HTMLButtonElement | HTMLAnchorElement | HTMLInputElement;

export interface TooltipTriggerProps {
  ref: RefCallback<Trigger>;
  "aria-describedby": string | undefined;
  onPointerEnter: PointerEventHandler<Trigger>;
  onPointerLeave: PointerEventHandler<Trigger>;
  onPointerDown: PointerEventHandler<Trigger>;
  onFocus: FocusEventHandler<Trigger>;
  onBlur: FocusEventHandler<Trigger>;
  onClickCapture: MouseEventHandler<Trigger>;
}

/**
 * Text help for a native button, link or input; its name, command and state remain
 * the caller's. Pointer hover opens it after `openDelayMs` (500 by default; the
 * collapsed rail's labels open at once), keyboard focus at once; it closes
 * 150 ms after the pointer leaves both trigger and caption, on press, blur,
 * Escape (the overlay kernel), while `disabled` and when another caption shows.
 * `triggerRef` receives the native root; a stable ref stays attached across help
 * changes. Callback cleanup runs once instead of an additional null callback.
 */
export default function Tooltip({
  text,
  renderTrigger,
  placement = "below",
  openDelayMs = 500,
  disabled = false,
  triggerRef,
}: {
  text: string;
  renderTrigger: (props: TooltipTriggerProps) => ReactElement;
  placement?: "below" | "right";
  openDelayMs?: number;
  disabled?: boolean;
  /** The actual native root, composed without discarding React callback cleanup. */
  triggerRef?: Ref<Trigger>;
}) {
  const id = useId();
  const local = useRef({
    trigger: { current: null as Trigger | null }, timer: null as number | null,
    pointerTarget: null as HTMLElement | null, keyboardFocus: false,
  }).current;
  const [state, setState] = useState<{ phase: "Pending" | "Visible" | null; visible: boolean }>({ phase: null, visible: false });
  const setTrigger = useCallback((node: Trigger | null) => {
    local.trigger.current = node;
    const cleanup = typeof triggerRef === "function" ? triggerRef(node) : undefined;
    if (triggerRef && typeof triggerRef !== "function") triggerRef.current = node;
    if (node === null) return;
    return () => {
      local.trigger.current = null;
      if (typeof cleanup === "function") cleanup();
      else if (typeof triggerRef === "function") triggerRef(null);
      else if (triggerRef) triggerRef.current = null;
    };
  }, [local, triggerRef]);
  const clearTimer = useCallback(() => {
    if (local.timer !== null) window.clearTimeout(local.timer);
    local.timer = null;
  }, [local]);
  const close = useCallback(() => {
    clearTimer();
    setState(current => current.phase === null && !current.visible ? current : { phase: null, visible: false });
  }, [clearTimer]);
  useLayoutEffect(() => { if (disabled) close(); }, [disabled, close]);
  useEffect(() => clearTimer, [clearTimer]);
  const leave = useCallback(() => {
    local.pointerTarget = null;
    clearTimer();
    setState(current => current.phase === "Pending" ? { phase: null, visible: false } : current);
    if (state.phase === "Visible" && !local.keyboardFocus) local.timer = window.setTimeout(close, CLOSE_DELAY_MS);
  }, [clearTimer, close, local, state.phase]);
  const trackHover = useCallback((caption: HTMLElement, hit: HTMLElement | null) => {
    if (hit) {
      local.pointerTarget = hit;
      clearTimer();
    } else if (local.pointerTarget === caption) leave();
  }, [clearTimer, leave, local]);
  return <>
    {renderTrigger({
      ref: setTrigger,
      "aria-describedby": state.visible ? id : undefined,
      onPointerEnter: event => {
        if (disabled || event.pointerType === "touch" || event.buttons !== 0) return;
        local.pointerTarget = event.currentTarget;
        clearTimer();
        if (state.phase === "Visible") return;
        setState({ phase: "Pending", visible: false });
        local.timer = window.setTimeout(() => {
          local.timer = null;
          setState({ phase: "Visible", visible: false });
        }, openDelayMs);
      },
      onPointerLeave: leave,
      onPointerDown: close,
      onFocus: event => {
        local.keyboardFocus = event.currentTarget.matches(":focus-visible");
        if (disabled || !local.keyboardFocus) return;
        clearTimer();
        setState({ phase: "Visible", visible: false });
      },
      onBlur: () => { local.keyboardFocus = false; if (!local.pointerTarget?.isConnected) close(); },
      onClickCapture: close,
    })}
    {state.phase !== null ? <TooltipSurface
      id={id} text={text} placement={placement} phase={state.phase} trigger={local.trigger} close={close} trackHover={trackHover}
      report={visible => setState(current => current.visible === visible ? current : { ...current, visible })}
    /> : null}
  </>;
}

/** Only a pending/visible caption owns overlay subscriptions and positioning. */
function TooltipSurface({ id, text, placement, phase, trigger, close, trackHover, report }: {
  readonly id: string;
  readonly text: string;
  readonly placement: "below" | "right";
  readonly phase: "Pending" | "Visible";
  readonly trigger: { current: Trigger | null };
  readonly close: () => void;
  readonly trackHover: (caption: HTMLElement, hit: HTMLElement | null) => void;
  readonly report: (visible: boolean) => void;
}) {
  const eligible = () => phase === "Visible" && trigger.current?.getAttribute("aria-expanded") !== "true";
  const shown = eligible();
  const position = useAnchoredPosition<HTMLDivElement>(trigger, {
    enabled: shown, placement, align: placement === "right" ? "center" : "end", gap: 0, flip: placement === "below",
  });
  const { topmost } = useOverlay(true, {
    kind: "tooltip", trigger: () => trigger.current,
    eligible, inside: () => [trigger.current], onDismiss: close,
  });
  const container = useOverlayContainer();
  const visible = shown && topmost && container !== null;
  useLayoutEffect(() => { if (!topmost || (phase === "Visible" && !shown)) close(); }, [topmost, phase, shown, close]);
  useLayoutEffect(() => { report(visible); });
  useLayoutEffect(() => {
    if (!visible) return;
    shownClose?.(); shownClose = close;
    const caption = position.ref.current!;
    const lifetime = new AbortController();
    const options = { signal: lifetime.signal };
    // Track hover through the caption, including its padded gap. The browser keeps the actual hit.
    window.addEventListener("pointermove", event => {
      if (event.pointerType === "touch") return;
      const opener = trigger.current;
      if (event.target instanceof Node && opener?.contains(event.target)) {
        trackHover(caption, opener);
        return;
      }
      const { top, right, bottom, left } = caption.getBoundingClientRect();
      const { clientX, clientY } = event;
      trackHover(caption, clientX >= left && clientX < right && clientY >= top && clientY < bottom ? caption : null);
    }, { ...options, capture: true, passive: true });
    document.documentElement.addEventListener("pointerleave", event => {
      if (event.pointerType !== "touch") trackHover(caption, null);
    }, options);
    return () => {
      lifetime.abort();
      if (shownClose === close) shownClose = null;
    };
  }, [visible, close, position.ref, trackHover, trigger]);
  useEffect(() => {
    window.addEventListener("blur", close);
    return () => window.removeEventListener("blur", close);
  }, [close]);
  return visible && container ? createPortal(<div
    ref={position.ref} className={styles.surface} data-passive-tooltip="true" data-side={position.side} style={position.style}
  ><div id={id} role="tooltip" className={styles.caption}>{text}</div></div>, container) : null;
}
