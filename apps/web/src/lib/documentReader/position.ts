// Reading mode: while reading, the viewport feeds the cursor; a deliberate
// jump enters exploring and holds the departure for return. Later jumps keep
// the first origin. A failed jump rolls back to its departure. Positioning
// itself fences progress. Failure occurrences stay live, outside stable
// navigation snapshots; only their exact object can be acknowledged. Inspection
// admits its departure before resolving, and only its current request may settle.
import type { Locator, Placement, ReaderTarget } from "./model";
import { assertNever } from "@/lib/assertNever";

export type NavFailure =
  | "CaptureUnavailable"
  | "TargetUnavailable"
  | "SourceChanged"
  | "PositioningFailed";
export type NavOutcome =
  | { readonly kind: "Arrived" | "Unchanged" | "Cancelled" }
  | { readonly kind: "Unavailable"; readonly reason: NavFailure };
export type NavigationFailure = {
  readonly operation: "Open" | "Restore" | "Return" | "Reflow" | "Continue";
  readonly reason: NavFailure;
};
export interface NavState {
  readonly mode: "Reading" | "Exploring";
  readonly origin:
    | { readonly kind: "placement"; readonly placement: Placement }
    | { readonly kind: "saved"; readonly locator: Locator }
    | null;
  readonly originUnavailable: boolean;
  readonly positioning: boolean;
  readonly failure: NavigationFailure | null;
}
export type NavSnapshot = Pick<NavState, "mode" | "origin" | "originUnavailable">;
export interface ReaderVisit {
  readonly identity: string;
  readonly revision: number | null;
  readonly placement: Placement;
  readonly navigation: NavSnapshot;
}

export function admitVisit(visit: ReaderVisit | null, identity: string, revision: number | null):
  { readonly visit: ReaderVisit; readonly hold: number | null } | null {
  if (visit?.identity !== identity) return null;
  if (visit.revision === null || revision === null || revision <= visit.revision) return { visit, hold: null };
  return visit.navigation.mode === "Exploring" ? { visit, hold: visit.revision } : null;
}

type To = ReaderTarget | Placement;
type PositionCommand = To | { readonly kind: "shift"; readonly by: number };
type PositionTarget = PositionCommand | ((signal: AbortSignal) => ReaderTarget | null | Promise<ReaderTarget | null>);
export interface Positioner {
  capture(): Placement | null;
  /** The current block scroll offset, compared only with an earlier reading from this port. */
  portTop(): number;
  /** Position cancellation ends with movement; inspection paint retains its host's lifetime. */
  position(to: PositionCommand, signal: AbortSignal, inspectionSignal: AbortSignal | null): Promise<NavOutcome>;
}
export const LINK_REPLACED = "ReaderLinkReplaced";
export interface Position {
  state(): NavState;
  inspect(input: {
    readonly target: ReaderTarget | ((signal: AbortSignal) => ReaderTarget | null | Promise<ReaderTarget | null>);
    readonly signal?: AbortSignal;
  }): Promise<NavOutcome>;
  /** A followed link keeps the admitted excursion origin or saved cursor. */
  enter(target: ReaderTarget, origin: NavState["origin"], from: "Bind" | "Bound", signal?: AbortSignal): Promise<NavOutcome>;
  restore(placement: Placement, state: NavSnapshot, signal?: AbortSignal): Promise<NavOutcome>;
  restoreSaved(locator: Locator, signal?: AbortSignal): Promise<NavOutcome>;
  seek(): { settle(moved: boolean): void; cancel(): void } | null;
  shift(by: number): Promise<NavOutcome>;
  returnToSpot(): Promise<NavOutcome>;
  /** The placement to adopt as the cursor, or null when there is none. */
  continueHere(): Placement | null;
  /** Adopt an explicitly supplied reading point; its caller owns the cursor. */
  readFrom(): void;
  /** Restore, remote, reset: fenced, ends Reading. */
  apply(to: To, purpose: "Open" | "Restore", signal?: AbortSignal): Promise<NavOutcome>;
  /** Preserve the current place through layout, using the claim's target while the port stands where the positioner left it. */
  reflow(input: {
    readonly placement: Placement | null;
    change(): void;
  }): Promise<NavOutcome>;
  cancel(): void;
  interrupt(early?: NavState["origin"]): void;
  dismissNavigationFailure(expected: NavigationFailure): void;
  showOpenFailure(reason: NavFailure): void;
  retireNavigationAttempt(): void;
  invalidateOrigin(identity: string): void;
}

const READING: NavState = {
  mode: "Reading",
  origin: null,
  originUnavailable: false,
  positioning: false,
  failure: null,
};

interface Request {
  readonly kind: "inspect" | "entry" | "return" | "apply" | "reflow" | "shift";
  readonly controller: AbortController;
  readonly departure: Placement | null;
  readonly previous: NavSnapshot;
  readonly operation: NavigationFailure["operation"];
  readonly inputOrigin: NavState["origin"] | undefined;
  inspectionSignal: AbortSignal | null;
}

type PositionEvent =
  | { readonly kind: "Begin"; readonly command: Request["kind"]; readonly origin: NavState["origin"] | undefined; readonly departure: Placement | null }
  | { readonly kind: "Settle"; readonly command: Request["kind"]; readonly operation: NavigationFailure["operation"];
      readonly previous: NavSnapshot; readonly outcome: NavOutcome; readonly returned: boolean }
  | { readonly kind: "Input"; readonly origin: NavState["origin"] | undefined };

export function decide(state: NavState, event: PositionEvent): NavState {
  switch (event.kind) {
    case "Begin": {
      const { command, origin, departure } = event;
      const exploring = command === "inspect" || command === "entry";
      return {
        ...state,
        mode: exploring ? "Exploring" : state.mode,
        origin: command === "entry" ? origin ?? null
          : command === "inspect" && state.mode === "Reading" && departure !== null
            ? { kind: "placement", placement: departure } : state.origin,
        originUnavailable: command === "entry" ? false : state.originUnavailable,
        positioning: true,
        failure: command === "reflow" ? state.failure : null,
      };
    }
    case "Settle": {
      const { command, operation, previous, outcome, returned } = event;
      switch (outcome.kind) {
        case "Arrived":
        case "Unchanged":
          if (command === "return" || command === "apply") return READING;
          return {
            ...(outcome.kind === "Unchanged" && command !== "entry" && command !== "inspect" ? previous : state),
            positioning: false, failure: state.failure,
          };
        case "Cancelled": return { ...previous, positioning: false, failure: state.failure };
        case "Unavailable": return {
          ...(returned ? previous : state),
          positioning: false,
          failure: { operation, reason: outcome.reason },
          originUnavailable: state.originUnavailable || command === "return" && outcome.reason === "TargetUnavailable",
        };
        default: return assertNever(outcome);
      }
    }
    case "Input":
      return event.origin === undefined ? { ...state, positioning: false }
        : event.origin === null ? READING
          : { ...state, mode: "Exploring", origin: event.origin, originUnavailable: false, positioning: false };
    default: return assertNever(event);
  }
}

export function createPosition(
  surface: () => Positioner | null,
  hooks: {
    changed(): void;
    /** Leaving Reading: flush any unsaved reading movement first. */
    beforeExplore(): void;
    locate(locator: Locator): ReaderTarget | null;
  },
): Position {
  let state = READING;
  let request: Request | null = null;
  // The target carries a clamped landing's intent, an edge or a character missed by line-start capture.
  // Keep it until layout finds the port away from where the positioner left it.
  let reflowTarget: { readonly to: To; readonly top: number } | null = null;
  const publish = (next: NavState) => {
    state = next;
    hooks.changed();
  };
  const fail = (operation: NavigationFailure["operation"], reason: NavFailure): NavOutcome => {
    publish({ ...state, positioning: false, failure: { operation, reason } });
    return { kind: "Unavailable", reason };
  };

  function begin(
    kind: Request["kind"],
    operation: NavigationFailure["operation"],
    inputOrigin: NavState["origin"] | undefined = undefined,
    from?: "Bind" | "Bound",
  ): Request | null {
    if (kind !== "reflow") reflowTarget = null;
    // A superseded request keeps its departure: the viewport may be mid-move.
    const departure =
      kind === "inspect" || kind === "return" || kind === "entry" && from === "Bound"
        ? surface()?.capture() ?? request?.departure ?? null
        : null;
    const previous = request?.previous ?? {
      mode: state.mode, origin: state.origin, originUnavailable: state.originUnavailable,
    };
    request?.controller.abort();
    request = null;
    // Admission retires the older attempt even when departure capture fails.
    if (kind === "inspect" && departure === null) {
      fail(operation, "CaptureUnavailable");
      return null;
    }
    if ((kind === "inspect" || kind === "entry") && state.mode === "Reading" && !state.positioning) {
      hooks.beforeExplore();
    }
    const next: Request = {
      kind,
      controller: new AbortController(),
      departure,
      previous,
      operation,
      inputOrigin,
      inspectionSignal: null,
    };
    request = next;
    publish(decide(state, { kind: "Begin", command: kind, origin: inputOrigin, departure }));
    return next;
  }

  async function settle(
    req: Request,
    outcome: NavOutcome,
  ): Promise<NavOutcome> {
    if (request !== req) return { kind: "Cancelled" };
    let restored = false;
    const failure = outcome.kind === "Unavailable" ? outcome.reason : null;
    if (failure && req.departure && failure !== "SourceChanged") {
      const back = await surface()?.position(
        req.departure,
        req.controller.signal,
        null,
      );
      if (request !== req) return { kind: "Cancelled" };
      if (req.controller.signal.aborted) outcome = { kind: "Cancelled" };
      restored = back?.kind === "Arrived" || back?.kind === "Unchanged";
    }
    request = null;
    publish(decide(state, { kind: "Settle", command: req.kind, operation: req.operation,
      previous: req.previous, outcome, returned: restored }));
    return outcome;
  }

  async function run(req: Request | null, target: PositionTarget): Promise<NavOutcome> {
    if (req === null) return { kind: "Unavailable", reason: "CaptureUnavailable" };
    if (request !== req || req.controller.signal.aborted) return { kind: "Cancelled" };
    try {
      const to = typeof target === "function" ? await target(req.controller.signal) : target;
      if (request !== req || req.controller.signal.aborted) return { kind: "Cancelled" };
      const handle = surface();
      const outcome: NavOutcome = to === null
        ? { kind: "Unavailable", reason: "TargetUnavailable" }
        : handle
          ? await handle.position(to, req.controller.signal, req.inspectionSignal)
          : { kind: "Unavailable", reason: "PositioningFailed" };
      if (
        handle && to !== null && !("kind" in to && to.kind === "shift") && request === req && !req.controller.signal.aborted &&
        (outcome.kind === "Arrived" || outcome.kind === "Unchanged")
      ) {
        const top = handle.portTop();
        if (req.kind !== "reflow" || req.operation === "Restore") {
          // PDF commands may focus or depend on mutable viewer state; retain their placement.
          const kept = "kind" in to && (to.kind === "pdfMatch" || to.kind === "pdf" || to.kind === "pdf_find")
            ? handle.capture()
            : to;
          reflowTarget = kept === null ? null : { to: kept, top };
        } else if (reflowTarget !== null) {
          reflowTarget = { ...reflowTarget, top };
        }
      }
      return await settle(req, req.controller.signal.aborted ? { kind: "Cancelled" } : outcome);
    } catch (error) {
      if (req.controller.signal.aborted) return { kind: "Cancelled" };
      if (request === req) cancel();
      throw error;
    }
  }

  async function ownedRun(req: Request | null, target: PositionTarget, signal: AbortSignal | undefined): Promise<NavOutcome> {
    if (req === null || signal === undefined) return run(req, target);
    const abort = () => {
      req.controller.abort();
      if (request !== req) return;
      const departure = req.kind === "entry" && signal.reason === LINK_REPLACED ? req.departure : null;
      cancel();
      if (departure !== null) void run(begin("reflow", "Reflow"), departure);
    };
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) abort();
    try {
      return await run(req, target);
    } finally {
      signal.removeEventListener("abort", abort);
    }
  }

  return {
    state: () => state,
    async inspect({ target, signal }) {
      if (signal?.aborted) return { kind: "Cancelled" };
      const req = begin("inspect", "Open");
      if (req === null) return { kind: "Unavailable", reason: "CaptureUnavailable" };
      req.inspectionSignal = signal ?? null;
      return ownedRun(req, target, signal);
    },
    enter(target, origin, from, signal) {
      if (signal?.aborted) return Promise.resolve({ kind: "Cancelled" });
      const req = begin("entry", "Open", origin, from);
      if (req !== null) req.inspectionSignal = signal ?? null;
      return ownedRun(req, target, signal);
    },
    async restore(placement, previous, signal) {
      if (signal?.aborted) return { kind: "Cancelled" };
      cancel();
      publish({ mode: previous.mode, origin: previous.origin, originUnavailable: previous.originUnavailable, positioning: false, failure: null });
      const req = begin("reflow", "Restore", previous.mode === "Exploring" ? previous.origin : { kind: "placement", placement });
      return ownedRun(req, placement, signal);
    },
    restoreSaved(locator, signal) {
      if (signal?.aborted) return Promise.resolve({ kind: "Cancelled" });
      const target = hooks.locate(locator);
      if (target === null) return Promise.resolve({ kind: "Unavailable", reason: "TargetUnavailable" });
      return ownedRun(begin("apply", "Restore", { kind: "saved", locator }), target, signal);
    },
    apply(to, purpose, signal) {
      return signal?.aborted ? Promise.resolve({ kind: "Cancelled" }) : ownedRun(begin("apply", purpose), to, signal);
    },
    shift: (by) => run(begin("shift", "Open"), { kind: "shift", by }),
    reflow({ placement, change }) {
      if (!state.positioning && reflowTarget !== null) {
        const top = surface()?.portTop();
        if (top === undefined || Math.abs(top - reflowTarget.top) >= 1) reflowTarget = null;
      }
      const to = reflowTarget?.to ?? placement;
      if (state.positioning || to === null) {
        change();
        return Promise.resolve({ kind: "Unchanged" });
      }
      const req = begin("reflow", "Reflow");
      change();
      return run(req, to);
    },
    seek() {
      const req = begin("inspect", "Open");
      if (req === null) return null;
      return {
        settle: (moved) =>
          void settle(req, { kind: moved ? "Arrived" : "Unchanged" }),
        cancel() {
          req.controller.abort();
          void settle(req, { kind: "Cancelled" });
        },
      };
    },
    async returnToSpot() {
      retireNavigationAttempt();
      const { origin } = state;
      if (state.mode !== "Exploring" || origin === null)
        return { kind: "Unchanged" };
      const to =
        origin.kind === "placement"
          ? origin.placement
          : hooks.locate(origin.locator);
      if (state.originUnavailable || to === null) {
        publish({ ...state, originUnavailable: true });
        return fail("Return", "SourceChanged");
      }
      return run(begin("return", "Return"), to);
    },
    continueHere() {
      reflowTarget = null;
      request?.controller.abort();
      request = null;
      const placement = surface()?.capture() ?? null;
      if (placement === null) {
        fail("Continue", "CaptureUnavailable");
        return null;
      }
      publish(READING);
      return placement;
    },
    readFrom() {
      cancel();
      publish(READING);
    },
    cancel,
    interrupt(early) {
      reflowTarget = null;
      if (request === null && early === undefined) return;
      const next = decide(state, { kind: "Input", origin: request === null ? early : request.inputOrigin });
      request?.controller.abort();
      request = null;
      publish(next);
    },
    dismissNavigationFailure(expected) {
      if (state.failure === expected) publish({ ...state, failure: null });
    },
    showOpenFailure: reason => { fail("Open", reason); },
    retireNavigationAttempt,
    invalidateOrigin(identity) {
      const { origin } = state;
      if (
        origin?.kind === "placement" &&
        origin.placement.identity !== identity
      ) {
        publish({ ...state, originUnavailable: true });
      }
    },
  };

  function cancel() {
    reflowTarget = null;
    if (request === null) return;
    const previous = request.previous;
    request.controller.abort();
    request = null;
    publish({ ...previous, positioning: false, failure: state.failure });
  }

  function retireNavigationAttempt() {
    cancel();
    if (state.failure !== null) publish({ ...state, failure: null });
  }
}
