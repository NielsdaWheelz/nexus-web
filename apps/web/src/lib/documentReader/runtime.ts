// One reader instance: it loads the publication and the cursor together,
// restores once a surface is attached, owns reading mode and the cursor sync,
// and keeps the viewport and placement from one surface measurement. A plain
// object; React reads it through subscribe/getState. Explicit navigation and
// reading announce intent before work; automatic restore and reflow remain local.
import type { PassageState } from "@nexus/authored/types";
import {
  clampZoom,
  locatorAt,
  structureOf,
  targetOfLocator,
  type CursorSnapshot,
  type Locator,
  type Placement,
  type ReaderDocument,
  type ReaderPoint,
  type ReaderTarget,
  type Structure,
  type Viewport,
} from "./model";
import {
  admitVisit,
  createPosition,
  type NavOutcome,
  type NavigationFailure,
  type NavState,
  type Positioner,
  type ReaderVisit,
} from "./position";
import type { FindSource } from "@/lib/find/find";
import type { Mark, Passage, PassageGeometry, SelectionEvent } from "./DocumentReader";
import type { ReaderHost, ReaderNavigationPort, ReaderProgressPort, ReaderSource } from "./ports";
import type { PdfFindDestination } from "./location";
import {
  createProgressSync,
  progressSnapshot,
  savedLocator,
  type ProgressState,
} from "./progress";

export interface ReaderEntry {
  readonly visit: ReaderVisit | null;
  link(doc: ReaderDocument): ReaderLink | null;
}
export type ReaderLink =
  | { readonly kind: "Workspace"; readonly target: ReaderTarget; readonly id: string; readonly signal: AbortSignal }
  | { readonly kind: "Share"; readonly target: ReaderTarget; spend(): void };
export type { ReaderVisit } from "./position";
type RestoreClaim =
  | { readonly kind: "Visit"; readonly visit: ReaderVisit }
  | { readonly kind: "Saved"; readonly locator: Locator }
  | { readonly kind: "Start" };
export interface ReaderOptions {
  readonly source: ReaderSource;
  /** null: read-only, no status strip. */
  readonly progress: ReaderProgressPort | null;
  readonly entry: ReaderEntry;
  readonly host?: ReaderHost;
}
export interface PdfState {
  /** The page at the reading line, shared with viewport.primary. */
  readonly page: number;
  readonly pages: number;
  /** null: fitted to the width, wherever the pdf opens next. */
  readonly zoom: number | null;
  /** The rendered scale, fitted or chosen. */
  readonly scale: number;
}
export interface ReaderState {
  readonly document:
    | { readonly status: "loading" }
    | { readonly status: "failed"; readonly error: unknown; readonly retrying: boolean }
    | {
        readonly status: "ready";
        readonly doc: ReaderDocument;
        readonly structure: Structure;
        readonly refreshing: boolean;
        readonly refreshFailed: boolean;
      };
  readonly viewport: Viewport | null;
  /** The pixel placement from the same measurement as viewport; no geometry read. */
  readonly placement: Placement | null;
  readonly navigation: NavState;
  readonly progress: ProgressState | null;
  readonly pdf: PdfState | null;
  readonly restored: boolean;
  /** The exact visit snapshot attempted against this publication; readiness alone is insufficient. */
  readonly viewRestoration: {
    readonly snapshot: ReaderVisit | null;
    readonly sourceIdentity: string;
    readonly outcome: "Restored" | "Absent" | "Failed";
  } | null;
  readonly savedSpotUnavailable: boolean;
  /** The attached surface's find, keyed by the publication it searches. */
  readonly find: FindSource<unknown> | null;
}
export interface Reader {
  readonly navigation: ReaderNavigationPort | null;
  getState(): ReaderState;
  subscribe(listener: () => void): () => void;
  /** Current paired viewport/placement, delivered after the measuring commit and before paint. */
  subscribeGeometry(listener: () => void): () => void;
  measurePassage(passage: Passage): PassageGeometry | null;
  /** Marks hit in the mounted text publication; empty for other or unavailable surfaces. */
  textMarksAt(x: number, y: number, target: EventTarget | null): readonly Mark[];
  measureBounds(): DOMRect | null;
  /** Capture the current native range through the mounted publication's surface. */
  captureSelection(): SelectionEvent | null;
  /** Return focus to the source without moving its reading position. */
  focusSource(): void;
  captureView(): ReaderVisit | null;
  restoreView(snapshot: ReaderVisit, signal?: AbortSignal): Promise<NavOutcome>;
  /** Revalidate retained PDF inspection paint without replaying its movement. */
  restorePdfFind(target: PdfFindDestination, signal: AbortSignal): Promise<boolean>;
  /** Resolve a saved quote through the mounted pdf owner, without changing find. */
  locatePdfPassage(passage: PassageState, signal: AbortSignal): Promise<number | null>;
  inspect(input: {
    readonly target: ReaderTarget | ((signal: AbortSignal) => ReaderTarget | null | Promise<ReaderTarget | null>);
    readonly signal?: AbortSignal;
  }): Promise<NavOutcome>;
  /** Accept one turn if the mounted surface has text lines. */
  turn(direction: "forward" | "backward"): boolean;
  /** A workspace activation has its own one-shot result, even when placement preceded paint. */
  follow(activation: string, target: ReaderTarget, signal: AbortSignal): Promise<NavOutcome>;
  returnToSpot(): Promise<NavOutcome>;
  /** A measured relative movement has the same ownership and progress as a wheel. */
  shift(by: number): Promise<NavOutcome>;
  continueHere(): void;
  dismissNavigationFailure(expected: NavigationFailure): void;
  retireNavigationAttempt(): void;
  resolveHandoff(choice: "Canonical" | "Device"): Promise<void>;
  retrySave(): void;
  retryLoad(): void;
  /** Host: pane activation. */
  revalidate(): void;
  /** Host: publication and processing events, E_READER_CONTENT_CHANGED. */
  reload(generation?: number): void;
  prepareProgressFence(): Promise<void>;
  reconcileProgressFence(): Promise<void>;
  /** pdf; numeric zoom is clamped to PDF_ZOOM, null fits the pane width. */
  setZoom(zoom: number | null): void;
  /** The reader chose to read from a point (a transcript time): it becomes the cursor. */
  readFrom(point: ReaderPoint): void;
}
export interface SurfaceHandle extends Positioner {
  readonly identity: string;
  readonly find: FindSource<unknown>;
  measurePassage(passage: Passage): PassageGeometry | null;
  /** Text surfaces expose their activation hit test. */
  textMarksAt?(x: number, y: number, target: EventTarget | null): readonly Mark[];
  measureBounds(): DOMRect | null;
  captureSelection(): SelectionEvent | null;
  focusSource(): void;
  turn?(direction: "forward" | "backward"): void;
  /** A newer intent retires geometry queued before the navigator admitted work. */
  retireReflow(): void;
  setZoom?(zoom: number | null): void;
  restorePdfFind?(target: PdfFindDestination, signal: AbortSignal): Promise<boolean>;
  locatePdfPassage?(passage: PassageState, signal: AbortSignal): Promise<number | null>;
}
export interface ReaderRuntime extends Reader {
  readonly source: ReaderSource;
  readonly host: ReaderHost | undefined;
  /** Loads and runs until the returned unmount; may mount again. */
  mount(): () => void;
  attach(surface: SurfaceHandle): () => void;
  /** Replace navigation/find inputs without detaching body geometry. */
  updateFind(find: FindSource<unknown>): void;
  /** Publish both products of one surface measurement; observers never recapture it. */
  viewport(
    viewport: Omit<Viewport, "identity" | "intent">,
    placement: Omit<Placement, "identity">,
    cause: "Observation" | "Geometry",
    pdf: PdfState | null,
  ): void;
  /** Genuine user input only. */
  input(direction: "forward" | "backward" | "none"): void;
  /** Geometry only: keeps reading mode and origin and never records progress. */
  reflow(input: {
    readonly placement: Placement | null;
    change(): void;
  }): Promise<NavOutcome>;
  seek(): { settle(moved: boolean): void; cancel(): void } | null;
  /** A hidden reader can follow the next authoritative cursor. */
  away(): void;
}

/** Genuine input this recent makes a viewport the reader's own. */
const READER_INTENT_MS = 1_000;

/** Structural equality over plain data; functions compare by reference. A Map, Set or Date has no own keys and is not plain data. */
function sameJson(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null || Array.isArray(a) !== Array.isArray(b))
    return false;
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length &&
    keys.every(key => Object.hasOwn(right, key) && sameJson(left[key], right[key]));
}

export function createReaderRuntime(options: ReaderOptions): ReaderRuntime {
  let state: ReaderState = {
    document: { status: "loading" },
    viewport: null,
    placement: null,
    navigation: {
      mode: "Reading",
      origin: null,
      originUnavailable: false,
      positioning: false,
      failure: null,
    },
    progress: options.progress && { kind: "Loading" },
    pdf: null,
    restored: false,
    viewRestoration: null,
    savedSpotUnavailable: false,
    find: null,
  };
  const listeners = new Set<() => void>();
  const geometryListeners = new Set<() => void>();
  let geometryQueued = false;
  const publishGeometry = () => {
    if (geometryQueued || geometryListeners.size === 0) return;
    geometryQueued = true;
    // Surfaces also measure during layout effects. End that commit before a consumer
    // places its rows, without adding another animation frame behind the source.
    queueMicrotask(() => {
      geometryQueued = false;
      for (const listener of geometryListeners) listener();
    });
  };
  let surface: SurfaceHandle | null = null;
  let followed: { readonly activation: string; readonly identity: string; readonly result: Promise<NavOutcome> } | null = null;
  let loading: AbortController | null = null;
  let binding: {
    claim: RestoreClaim;
    entry: ReaderEntry | null;
    remembered: ReaderVisit | null;
    saved: Locator | null;
    inputCount: number;
  } | null = null;
  let expectedGeneration: number | null = null;
  let input = {
    at: -Infinity,
    direction: "none" as "forward" | "backward" | "none",
  };
  // A load ignores earlier input; a title reread cannot erase a pending restore's veto.
  let inputCount = 0;
  let isAway = false;

  const navigate = (signal: AbortSignal | null = null) => {
    inputCount += 1;
    surface?.retireReflow();
    options.host?.onIntent?.({ kind: "Navigate", signal });
  };

  const set = (patch: Partial<ReaderState>) => {
    state = { ...state, ...patch };
    for (const listener of listeners) listener();
  };
  const ready = () =>
    state.document.status === "ready" ? state.document : null;
  const revision = () => state.progress?.kind === "Ready" ? progressSnapshot(state.progress.view).revision : null;
  function visitFor(remembered: ReaderVisit | null, identity: string): ReaderVisit | null {
    const admitted = admitVisit(remembered, identity, revision());
    if (!admitted) return null;
    if (admitted.hold !== null) sync?.holdAfterVisit(admitted.hold);
    return admitted.visit;
  }
  const locator = (placement: Placement, terminal = false): Locator | null => {
    const doc = ready();
    return (
      doc &&
      locatorAt(doc.doc, doc.structure, placement.point, {
        terminal,
        zoom: placement.zoom,
      })
    );
  };

  const position = createPosition(() => {
    return surface?.identity === ready()?.doc.identity ? surface : null;
  }, {
    changed: () => set({ navigation: position.state() }),
    beforeExplore: () => void sync?.flush(false),
    locate: (saved) => {
      const doc = ready();
      return doc && targetOfLocator(doc.doc, saved);
    },
  });
  const sync =
    options.progress &&
    createProgressSync(options.progress, {
      changed: () => set({ progress: sync!.state() }),
      generation: () => { const identity = ready()?.doc.identity; return identity?.startsWith("g") ? Number(identity.slice(1).split(":", 1)[0]) : null; },
      remote(snapshot, move) {
        input = { at: -Infinity, direction: "none" };
        if (move) void applySnapshot(snapshot);
      },
      dormant: () =>
        isAway &&
        state.navigation.mode === "Reading" &&
        !state.navigation.positioning,
      reading() {
        const { origin } = state.navigation;
        if (origin?.kind === "saved") return origin.locator;
        const placement = origin?.placement ?? surface?.capture() ?? null;
        return placement && locator(placement);
      },
    });

  function retireNavigationAttempt() {
    surface?.retireReflow();
    position.retireNavigationAttempt();
  }

  function takeInput(direction: "forward" | "backward" | "none") {
    surface?.retireReflow();
    input = { at: performance.now(), direction };
    inputCount += 1;
    isAway = false;
    const waiting = binding?.claim;
    const doc = ready();
    const link = doc && binding?.entry?.link(doc.doc);
    const early = link ? openingOrigin(waiting, binding?.saved ?? null)
      : waiting?.kind === "Visit" ?
      waiting.visit.navigation.mode === "Exploring" ? waiting.visit.navigation.origin
        : { kind: "placement" as const, placement: waiting.visit.placement }
      : waiting?.kind === "Saved" ? { kind: "saved" as const, locator: waiting.locator }
        : waiting === undefined ? undefined : null;
    position.interrupt(early);
    if (link?.kind === "Share") link.spend();
    options.host?.onIntent?.({ kind: "Read" });
  }

  function openingOrigin(claim: RestoreClaim | undefined, saved: Locator | null): NavState["origin"] {
    return claim?.kind === "Visit" && claim.visit.navigation.mode === "Exploring" ? claim.visit.navigation.origin
      : saved && { kind: "saved", locator: saved };
  }

  async function applySnapshot(snapshot: CursorSnapshot) {
    input = { at: -Infinity, direction: "none" };
    const doc = ready();
    if (!doc || snapshot.state === "Unresolved") return;
    const target: ReaderTarget | null =
      snapshot.state === "Positioned"
        ? targetOfLocator(doc.doc, snapshot.locator)
        : { kind: "edge", edge: "start" };
    if (target) await position.apply(target, "Restore");
  }

  async function load({ recoverPosition }: { recoverPosition: boolean }) {
    loading?.abort();
    const controller = new AbortController();
    loading = controller;
    const inputAtLoad = inputCount;
    const previous = ready()?.doc ?? null;
    if (state.document.status === "ready") {
      set({ document: { ...state.document, refreshing: true } });
    } else {
      set({ document: state.document.status === "failed"
        ? { ...state.document, retrying: true }
        : { status: "loading" } });
    }
    try {
      const publication = options.source.load(controller.signal);
      options.progress?.bindDocument?.(publication);
      const [doc, initialView] = await Promise.all([
        publication,
        previous ? null : sync?.start(controller.signal) ?? null,
      ]);
      if (controller.signal.aborted) return;
      if (expectedGeneration !== null && Number(doc.identity.slice(1).split(":", 1)[0]) < expectedGeneration) {
        throw new Error("reader response predates the observed publication");
      }
      const current = ready();
      const displayed = current?.doc.identity === doc.identity
        ? current.doc.kind === "text" && doc.kind === "text"
          ? {
              ...current.doc, units: doc.units, title: doc.title, embeds: doc.embeds,
              citationOccurrences: doc.citationOccurrences, xArticleContent: doc.xArticleContent,
              transcriptNavigation: doc.transcriptNavigation, transcriptCoverage: doc.transcriptCoverage,
              sections: doc.sections, toc: doc.toc, sourceIssues: doc.sourceIssues, navigationKey: doc.navigationKey,
            }
          : { ...current.doc, title: doc.title }
        : doc;
      if (current?.doc.identity === doc.identity && (!recoverPosition || sync?.state().kind !== "LoadFailed")) {
        // Body identity fixes text coordinates; chapter navigation is replaceable.
        // Keep measured coordinates, held origin and unsaved progress intact.
        if (sameJson(displayed, current.doc)) {
          set({ document: { ...current, refreshFailed: false } });
          return;
        }
        set({ document: { ...current, doc: displayed, structure: displayed.kind === "text" ? structureOf(displayed, null) : current.structure, refreshFailed: false } });
        return;
      }
      const view = previous
        ? await sync?.start(controller.signal) ?? null
        : initialView;
      if (controller.signal.aborted) return;
      if (previous) {
        if (previous.identity !== doc.identity) {
          retireNavigationAttempt();
          position.invalidateOrigin(doc.identity);
        }
        input = { at: -Infinity, direction: "none" };
      }
      const entry = previous === null ? options.entry : null;
      const saved = view && savedLocator(view);
      const remembered = entry?.visit ?? null;
      const visit = visitFor(remembered, doc.identity);
      const claim: RestoreClaim = visit !== null ? { kind: "Visit", visit }
        : saved !== null ? { kind: "Saved", locator: saved } : { kind: "Start" };
      binding = { claim, entry, saved, remembered, inputCount: inputAtLoad };
      set({
        document: current?.doc.identity === doc.identity
          ? { ...current, doc: displayed, structure: displayed.kind === "text" ? structureOf(displayed, null) : current.structure, refreshFailed: false }
          : {
              status: "ready",
              doc,
              structure: structureOf(doc, doc.kind === "pdf" ? doc.pages : null),
              refreshing: true,
              refreshFailed: false,
            },
        viewport: null,
        placement: null,
        restored: false,
        viewRestoration: null,
        savedSpotUnavailable: false,
      });
      void bindPosition();
    } catch (error) {
      if (!controller.signal.aborted) set({ document: state.document.status === "ready"
        ? { ...state.document, refreshFailed: true }
        : { status: "failed", error, retrying: false } });
    } finally {
      if (loading === controller) {
        loading = null;
        if (state.document.status === "ready")
          set({ document: { ...state.document, refreshing: false } });
      }
    }
  }

  async function bindPosition() {
    const doc = ready();
    const pending = binding;
    if (!doc || !pending || surface?.identity !== doc.doc.identity) return;
    binding = null;
    const { claim, entry, saved, remembered } = pending;
    let outcome: "Restored" | "Absent" | "Failed" = "Absent";
    if (inputCount === pending.inputCount) {
      if (saved?.kind === "pdf")
        surface.setZoom?.(saved.zoom === null ? null : clampZoom(saved.zoom));
      const link = entry?.link(doc.doc) ?? null;
      let linked = false;
      let linkFailure: Extract<NavOutcome, { kind: "Unavailable" }> | null = null;
      if (link && (link.kind === "Share" || !link.signal.aborted)) {
        const result = position.enter(link.target, openingOrigin(claim, saved), "Bind", link.kind === "Workspace" ? link.signal : undefined);
        if (link.kind === "Workspace") followed = { activation: link.id, identity: doc.doc.identity, result };
        const placed = await result;
        if (link.kind === "Share") link.spend();
        linked = placed.kind === "Arrived" || placed.kind === "Unchanged";
        if (placed.kind === "Unavailable") linkFailure = placed;
      }
      if (linkFailure && inputCount === pending.inputCount && ready()?.doc.identity === doc.doc.identity &&
          (link?.kind !== "Workspace" || !link.signal.aborted)) position.showOpenFailure(linkFailure.reason);
      if (!linked && inputCount === pending.inputCount && ready()?.doc.identity === doc.doc.identity) {
        const placed = claim.kind === "Visit" ? await position.restore(claim.visit.placement, claim.visit.navigation)
          : claim.kind === "Saved" ? await position.restoreSaved(claim.locator)
            : await position.apply({ kind: "edge", edge: "start" }, "Restore");
        if (claim.kind === "Visit")
          outcome = placed.kind === "Arrived" || placed.kind === "Unchanged" ? "Restored" : "Failed";
        if (inputCount === pending.inputCount && placed.kind === "Unavailable" && claim.kind !== "Start") {
          const fallback = saved && (claim.kind === "Saved" ? placed : await position.restoreSaved(saved));
          if (inputCount === pending.inputCount && (fallback === null || fallback.kind === "Unavailable")) {
            if (saved) set({ savedSpotUnavailable: true });
            await position.apply({ kind: "edge", edge: "start" }, "Restore");
          }
        }
      }
    }
    // A title reread keeps this restoration; a different publication retires it.
    if (ready()?.doc.identity === doc.doc.identity) set({ restored: true, viewRestoration: { snapshot: remembered, sourceIdentity: doc.doc.identity, outcome } });
  }

  return {
    navigation: options.host?.navigation ?? null,
    source: options.source,
    host: options.host,
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    subscribeGeometry(listener) {
      geometryListeners.add(listener);
      return () => geometryListeners.delete(listener);
    },
    turn(direction) {
      if (!surface?.turn || surface.identity !== ready()?.doc.identity) return false;
      surface.turn(direction);
      return true;
    },
    measurePassage(passage) {
      return passage.identity === ready()?.doc.identity &&
        surface?.identity === passage.identity
        ? surface.measurePassage(passage)
        : null;
    },
    textMarksAt(x, y, target) {
      return surface?.identity === ready()?.doc.identity ? surface?.textMarksAt?.(x, y, target) ?? [] : [];
    },
    measureBounds() {
      return surface && surface.identity === ready()?.doc.identity
        ? surface.measureBounds()
        : null;
    },
    captureSelection() {
      return surface && surface.identity === ready()?.doc.identity
        ? surface.captureSelection()
        : null;
    },
    focusSource() {
      if (surface && surface.identity === ready()?.doc.identity)
        surface.focusSource();
    },
    captureView() {
      const placement = state.placement;
      const identity = ready()?.doc.identity;
      const { mode, origin, originUnavailable } = position.state();
      return state.restored && !state.navigation.positioning && placement && identity && placement.identity === identity
        ? { identity, revision: revision(), placement, navigation: { mode, origin, originUnavailable } }
        : null;
    },
    async restoreView(snapshot, signal) {
      if (signal?.aborted) return { kind: "Cancelled" };
      input = { at: -Infinity, direction: "none" };
      const identity = ready()?.doc.identity;
      if (identity === undefined || identity !== snapshot.identity) return { kind: "Unavailable", reason: "SourceChanged" };
      const visit = visitFor(snapshot, identity);
      set({ viewRestoration: null });
      const saved = state.progress?.kind === "Ready" ? savedLocator(state.progress.view) : null;
      const outcome = visit !== null ? await position.restore(visit.placement, visit.navigation, signal)
        : saved ? await position.restoreSaved(saved, signal) : await position.apply({ kind: "edge", edge: "start" }, "Restore", signal);
      if (ready()?.doc.identity === identity && !signal?.aborted)
        set({ viewRestoration: { snapshot, sourceIdentity: identity, outcome: visit === null ? "Absent"
          : outcome.kind === "Arrived" || outcome.kind === "Unchanged" ? "Restored" : "Failed" } });
      return outcome;
    },
    restorePdfFind(target, signal) {
      if (signal.aborted || !surface || surface.identity !== ready()?.doc.identity || !surface.restorePdfFind) return Promise.resolve(false);
      return surface.restorePdfFind(target, signal);
    },
    locatePdfPassage(passage, signal) {
      if (signal.aborted || !surface || surface.identity !== ready()?.doc.identity || !surface.locatePdfPassage) return Promise.resolve(null);
      return surface.locatePdfPassage(passage, signal);
    },
    mount() {
      void load({ recoverPosition: false });
      return () => {
        loading?.abort();
        position.cancel();
        void sync?.flush(true);
        sync?.stop();
      };
    },
    attach(handle) {
      surface = handle;
      set({ find: handle.find });
      void bindPosition();
      return () => {
        if (surface !== handle) return;
        surface = null;
        set({ find: null, placement: null });
      };
    },
    updateFind(find) {
      if (find.key === surface?.identity && state.find !== find) set({ find });
    },
    viewport(measured, placement, cause, pdf) {
      const doc = ready();
      if (!doc || surface?.identity !== doc.doc.identity) return;
      const { positioning, mode } = state.navigation;
      const reading =
        cause === "Observation" && performance.now() - input.at < READER_INTENT_MS && !positioning;
      const viewport: Viewport = {
        ...measured,
        identity: doc.doc.identity,
        intent: reading ? "reader" : "programmatic",
      };
      // A pdf without a recorded page count learns it when it opens.
      const structure =
        pdf && pdf.pages !== doc.structure.length
          ? structureOf(doc.doc, pdf.pages)
          : null;
      set({
        viewport,
        placement: { ...placement, identity: doc.doc.identity },
        ...(pdf ? { pdf } : {}),
        ...(structure ? { document: { ...doc, structure } } : {}),
      });
      publishGeometry();
      if (!reading || mode !== "Reading" || !state.restored || !sync || doc.refreshing) return;
      // Reading on makes a new spot; the lost one is no longer news.
      if (state.savedSpotUnavailable) set({ savedSpotUnavailable: false });
      const terminal = measured.atEnd && input.direction === "forward";
      sync.report(
        locatorAt(doc.doc, doc.structure, measured.primary, {
          terminal,
          zoom: pdf?.zoom ?? null,
        }),
      );
    },
    input: takeInput,
    shift(by) {
      if (!Number.isFinite(by) || by === 0) return Promise.resolve({ kind: "Unchanged" });
      takeInput(by > 0 ? "forward" : "backward");
      return position.shift(by);
    },
    async reflow(change) {
      if (state.navigation.positioning) return position.reflow(change);
      const previous = input;
      const quiet: typeof input = { at: -Infinity, direction: "none" };
      input = quiet;
      const outcome = await position.reflow(change);
      // A no-op resize must not retire genuine inertia. Newer input or
      // authority wins; an uncaptured passage keeps the geometry fence.
      if (change.placement !== null && outcome.kind === "Unchanged" && input === quiet)
        input = previous;
      return outcome;
    },
    seek() {
      navigate();
      return position.seek();
    },
    away() {
      isAway = true;
      void sync?.flush(true);
    },
    inspect(input) {
      if (input.signal?.aborted) return Promise.resolve({ kind: "Cancelled" });
      navigate(input.signal ?? null);
      return position.inspect(input);
    },
    follow(activation, target, signal) {
      if (signal.aborted) return Promise.resolve({ kind: "Cancelled" });
      const identity = ready()?.doc.identity;
      if (identity === undefined) return Promise.resolve({ kind: "Cancelled" });
      if (followed?.activation === activation && followed.identity === identity) return followed.result;
      navigate(signal);
      const saved = state.progress?.kind === "Ready" ? savedLocator(state.progress.view) : null;
      const current = position.state();
      const origin = current.mode === "Exploring" ? current.origin : saved && { kind: "saved" as const, locator: saved };
      const result = position.enter(target, origin, "Bound", signal);
      followed = { activation, identity, result };
      return result;
    },
    returnToSpot() {
      navigate();
      return position.returnToSpot();
    },
    continueHere() {
      navigate();
      const placement = position.continueHere();
      const adopted = placement && locator(placement);
      if (adopted && !ready()?.refreshing) sync?.report(adopted, { adoptUnresolved: true });
    },
    dismissNavigationFailure: (expected) => position.dismissNavigationFailure(expected),
    retireNavigationAttempt,
    async resolveHandoff(choice) {
      if (choice === "Canonical" && state.progress?.kind === "Ready" && state.progress.handoff !== null) navigate();
      await sync?.resolve(choice);
    },
    retrySave: () => sync?.retry(),
    retryLoad: () => { if (loading === null) void load({ recoverPosition: true }); },
    revalidate() {
      void sync?.revalidate().finally(() => {
        isAway = false;
      });
    },
    reload(generation) {
      if (generation !== undefined) {
        const failed = state.document.status === "failed" || state.document.status === "ready" && state.document.refreshFailed;
        if (expectedGeneration !== null && (generation < expectedGeneration || generation === expectedGeneration && (!failed || loading !== null))) return;
        expectedGeneration = generation;
      }
      void load({ recoverPosition: false });
    },
    async prepareProgressFence() {
      input = { at: -Infinity, direction: "none" };
      await sync?.prepareFence();
    },
    reconcileProgressFence: async () => sync?.reconcileFence(),
    setZoom(zoom) {
      surface?.retireReflow();
      options.host?.onIntent?.({ kind: "Read" });
      inputCount += 1;
      position.cancel();
      surface?.setZoom?.(zoom === null ? null : clampZoom(zoom));
    },
    readFrom(point) {
      navigate();
      const doc = ready();
      if (!doc) return;
      // Not genuine input: the viewport, wherever it is, must not overwrite this point.
      input = { at: -Infinity, direction: "none" };
      position.readFrom();
      sync?.report(
        locatorAt(doc.doc, doc.structure, point, {
          terminal: false,
          zoom: null,
        }),
      );
    },
  };
}
