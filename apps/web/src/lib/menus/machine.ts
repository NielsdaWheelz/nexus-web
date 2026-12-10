import { HOLD_SLOP_PX } from "@/lib/ui/hold";

export type Point = { readonly x: number; readonly y: number };
export type Target = { readonly kind: "Act" | "Turn" | "Blocked" | "Keep" | "Destroy"; readonly row: number };

type Opening = { readonly pointer: number; readonly point: Point; readonly until: number };
type Contact = {
  readonly pointer: number;
  readonly button: number;
  readonly aim: { readonly target: Target; readonly touchStart: Point | null } | null;
};
type OpenMenu = {
  readonly kind: "Open";
  readonly id: number;
  readonly face: { readonly kind: "Verbs" } | { readonly kind: "Turned"; readonly row: number; readonly until: number };
  readonly lit: number | null;
  readonly opening: Opening | null;
  readonly contact: Contact | null;
};
export type HostState = { readonly kind: "Closed" } | OpenMenu;

type Pointer = { readonly id: number; readonly pointer: number; readonly point: Point };
type RowPointer = Pointer & {
  readonly now: number;
  readonly target: Target | null;
  readonly button: number;
  readonly touch: boolean;
};
export type HostEvent =
  | { readonly kind: "Open"; readonly id: number; readonly by: "Key" | "Tap"; readonly first: number | null }
  | (Pointer & { readonly kind: "Open"; readonly by: "Mouse"; readonly now: number; readonly button: number })
  | (Pointer & { readonly kind: "PointerMove" })
  | (RowPointer & { readonly kind: "PointerDown" })
  | (RowPointer & { readonly kind: "PointerUp" })
  | { readonly kind: "Activate"; readonly id: number; readonly target: Target; readonly now: number; readonly repeat: boolean }
  | { readonly kind: "Light"; readonly id: number; readonly row: number | null }
  | { readonly kind: "Cancel"; readonly id: number }
  | { readonly kind: "CancelPointer"; readonly id: number; readonly pointer: number };

type Selection = { readonly blink: number; readonly perform: number };
export type Effect =
  | { readonly kind: "Close"; readonly selected: Selection | null }
  | { readonly kind: "SuppressClick"; readonly pointer: number; readonly button: number };

type Transition = { readonly state: HostState; readonly effects: readonly Effect[] };
export const CLOSED = { kind: "Closed" } as const satisfies HostState;
const POINTER_GATE_MS = 250;
const OPEN_SLOP_PX = 4;

function next(state: HostState, ...effects: Effect[]): Transition {
  return { state, effects };
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function close(selected: Selection | null, ...effects: Effect[]): Transition {
  return next(CLOSED, ...effects, { kind: "Close", selected });
}

function choose(state: OpenMenu, target: Target, now: number, ...effects: Effect[]): Transition {
  if (state.face.kind === "Turned") {
    if (target.kind === "Keep") return close(null, ...effects);
    if (target.kind !== "Destroy") return next(state);
    return close({ blink: target.row, perform: state.face.row }, ...effects);
  }
  if (target.kind === "Turn") {
    return next({ ...state, face: { kind: "Turned", row: target.row, until: now + POINTER_GATE_MS },
      opening: null, contact: null, lit: 0 }, ...effects);
  }
  if (target.kind !== "Act") return next(state, ...effects);
  return close({ blink: target.row, perform: target.row }, ...effects);
}

function pointerDown(state: OpenMenu, event: RowPointer): Transition {
  const { pointer, button, point, target, touch, now } = event;
  if (button !== 0 || (state.face.kind === "Turned" && now < state.face.until)) return next({ ...state, contact: null });
  const contact = { pointer, button };
  return next({
    ...state,
    contact: touch || target?.kind === "Destroy"
      ? target && { ...contact, aim: { target, touchStart: touch ? point : null } }
      : { ...contact, aim: null },
  });
}

function retireContact(state: OpenMenu): OpenMenu {
  const rest = state.face.kind === "Turned" ? 0 : null;
  return { ...state, contact: null, lit: state.contact?.aim?.touchStart ? rest : state.lit };
}

function motion(state: OpenMenu, event: Pointer): OpenMenu {
  const { opening, contact } = state;
  const start = contact?.pointer === event.pointer ? contact.aim?.touchStart : null;
  const tracked = {
    ...state,
    opening: opening?.pointer === event.pointer && distance(opening.point, event.point) >= OPEN_SLOP_PX ? null : opening,
  };
  return start && distance(start, event.point) > HOLD_SLOP_PX ? retireContact(tracked) : tracked;
}

function pointerUp(state: OpenMenu, event: Extract<HostEvent, { kind: "PointerUp" }>): Transition {
  const { contact } = state;
  if (contact?.pointer !== event.pointer || contact.button !== event.button) return next(state);
  // A coalesced move can be visible only in the matching release's coordinates.
  const tracked = motion(state, event);
  const at = { ...tracked, contact: null };
  const target = event.target;
  if (!target || !tracked.contact || (tracked.opening && event.now < tracked.opening.until)) return next(at);
  const aim = contact.aim;
  if (aim ? target.row !== aim.target.row || target.kind !== aim.target.kind : target.kind === "Destroy") return next(at);
  return choose(at, target, event.now, { kind: "SuppressClick", pointer: event.pointer, button: event.button });
}

function openMenu(state: OpenMenu, event: HostEvent): Transition {
  switch (event.kind) {
    case "PointerDown": return pointerDown(state, event);
    case "PointerUp": return pointerUp(state, event);
    case "PointerMove": return next(motion(state, event));
    case "CancelPointer":
      return state.contact?.pointer === event.pointer ? next(retireContact(state)) : next(state);
    case "Activate": return event.repeat ? next(state) : choose(state, event.target, event.now);
    case "Light":
      return event.row === state.lit || (state.face.kind === "Turned" && event.row === null) ? next(state)
        : next({ ...state, lit: event.row });
    default: return next(state);
  }
}

export function step(state: HostState, event: HostEvent): Transition {
  if (state.kind === "Closed") {
    if (event.kind !== "Open") return next(state);
    const opened = { kind: "Open", id: event.id, face: { kind: "Verbs" } } as const;
    if (event.by !== "Mouse") return next({ ...opened, lit: event.first, opening: null, contact: null });
    const { pointer, button, point, now } = event;
    return next({ ...opened, lit: null, opening: { pointer, point, until: now + POINTER_GATE_MS },
      contact: { pointer, button, aim: null } }, { kind: "SuppressClick", pointer, button });
  }
  if (state.id !== event.id) return next(state);
  if (event.kind === "Cancel") return close(null);
  return openMenu(state, event);
}
