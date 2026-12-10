import { HOLD_SLOP_PX } from "@/lib/ui/hold";

export type Point = { readonly x: number; readonly y: number };
export type Target = { readonly kind: "Act" | "Turn" | "Blocked" | "Keep" | "Destroy"; readonly row: number };
export type ActivationTarget = Target & { readonly fork?: true };

type Opening = { readonly pointer: number; readonly point: Point; readonly until: number };
type Contact = {
  readonly pointer: number;
  readonly button: number;
  readonly aim: { readonly target: Target; readonly touchStart: Point | null } | null;
};
type Turned = { readonly kind: "Turned"; readonly row: number; readonly until: number };
export type Gesture = {
  readonly face: { readonly kind: "Verbs" } | Turned;
  readonly opening: Opening | null;
  readonly contact: Contact | null;
};

type Click = { readonly pointer: number; readonly button: number };
type Pointer = { readonly pointer: number; readonly point: Point };
type RowPointer = Pointer & {
  readonly now: number;
  readonly target: Target | null;
  readonly button: number;
  readonly touch: boolean;
};
export type Start = { readonly kind: "Open"; readonly by: "Key" | "Tap" }
  | (Pointer & Click & { readonly kind: "Open"; readonly by: "Mouse"; readonly now: number });
export type GestureEvent =
  | (Pointer & { readonly kind: "PointerMove" })
  | (RowPointer & { readonly kind: "PointerDown" })
  | (RowPointer & { readonly kind: "PointerUp"; readonly target: ActivationTarget | null })
  | { readonly kind: "Activate"; readonly target: ActivationTarget; readonly now: number }
  | { readonly kind: "CancelPointer"; readonly pointer: number };

type Selection = { readonly blink: number; readonly perform: number; readonly fork?: true };
type Progress = { readonly kind: "Continue" | "FocusRest"; readonly state: Gesture };
type Change = (
  | Progress
  | { readonly kind: "Turn"; readonly state: Gesture & { readonly face: Turned } }
  | { readonly kind: "Close"; readonly selected: Selection | null }
) & { readonly suppress?: Click };

const POINTER_GATE_MS = 250;
const OPEN_SLOP_PX = 4;

export function openGesture(input: Start): { state: Gesture; suppress?: Click } {
  const face = { kind: "Verbs" } as const;
  if (input.by !== "Mouse") return { state: { face, opening: null, contact: null } };
  const { pointer, button, point, now } = input;
  return { state: { face, opening: { pointer, point, until: now + POINTER_GATE_MS },
    contact: { pointer, button, aim: null } }, suppress: { pointer, button } };
}

const next = (state: Gesture, suppress?: Click): Progress & { readonly suppress?: Click } =>
  ({ kind: "Continue", state, suppress });
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

function choose(state: Gesture, target: ActivationTarget, now: number, suppress?: Click): Change {
  if (state.face.kind === "Turned") {
    if (target.kind === "Keep") return { kind: "Close", selected: null, suppress };
    if (target.kind === "Destroy") return { kind: "Close", selected: { blink: target.row, perform: state.face.row }, suppress };
    return next(state);
  }
  if (target.kind === "Turn") {
    return { kind: "Turn", state: { face: { kind: "Turned", row: target.row, until: now + POINTER_GATE_MS },
      opening: null, contact: null }, suppress };
  }
  if (target.kind !== "Act") return next(state, suppress);
  return { kind: "Close", selected: { blink: target.row, perform: target.row, fork: target.fork }, suppress };
}

function pointerDown(state: Gesture, event: RowPointer): Progress {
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

function retireContact(state: Gesture): Progress {
  return { kind: state.contact?.aim?.touchStart ? "FocusRest" : "Continue", state: { ...state, contact: null } };
}

function motion(state: Gesture, event: Pointer): Progress {
  const { opening, contact } = state;
  const start = contact?.pointer === event.pointer ? contact.aim?.touchStart : null;
  const tracked = opening?.pointer === event.pointer && distance(opening.point, event.point) >= OPEN_SLOP_PX
    ? { ...state, opening: null } : state;
  return start && distance(start, event.point) > HOLD_SLOP_PX ? retireContact(tracked) : next(tracked);
}

function pointerUp(state: Gesture, event: Extract<GestureEvent, { kind: "PointerUp" }>): Change {
  const { contact } = state;
  if (contact?.pointer !== event.pointer || contact.button !== event.button) return next(state);
  // A coalesced move can be visible only in the matching release's coordinates.
  const moved = motion(state, event);
  const tracked = moved.state;
  const at = { ...tracked, contact: null };
  const target = event.target;
  if (!target || !tracked.contact || (tracked.opening && event.now < tracked.opening.until)) return { ...moved, state: at };
  const aim = contact.aim;
  if (aim ? target.row !== aim.target.row || target.kind !== aim.target.kind : target.kind === "Destroy") return next(at);
  return choose(at, target, event.now, { pointer: event.pointer, button: event.button });
}

export function step(state: Gesture, event: GestureEvent): Change {
  switch (event.kind) {
    case "PointerDown": return pointerDown(state, event);
    case "PointerUp": return pointerUp(state, event);
    case "PointerMove": return motion(state, event);
    case "CancelPointer":
      return state.contact?.pointer === event.pointer ? retireContact(state) : next(state);
    case "Activate": return choose(state, event.target, event.now);
  }
}
